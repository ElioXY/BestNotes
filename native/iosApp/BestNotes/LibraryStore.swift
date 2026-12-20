import Foundation
import SwiftUI
import UIKit
import Shared

/// Native library store with the same JSON shape as the shared Kotlin module.
/// Uses the linked KMP framework for IDs and last-writer-wins merge with tombstones.
final class LibraryStore: ObservableObject {
    @Published var library = LibraryData()
    /// True when the last SQLite write failed (for example a full disk); the old copy is kept.
    @Published var saveFailed = false
    private let fileURL: URL
    private let db: SQLiteDocumentStore
    private var pendingSave: DispatchWorkItem?
    private var resignObserver: NSObjectProtocol?

    init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = base.appendingPathComponent("BestNotes", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        fileURL = dir.appendingPathComponent("library.json")
        db = SQLiteDocumentStore(url: dir.appendingPathComponent("bestnotes.sqlite"))
        load()
        // Flush the 500 ms debounce when the user leaves the app or the screen locks.
        resignObserver = NotificationCenter.default.addObserver(
            forName: UIApplication.willResignActiveNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.flushPendingSave()
        }
    }

    deinit {
        if let resignObserver {
            NotificationCenter.default.removeObserver(resignObserver)
        }
        pendingSave?.cancel()
        if pendingSave != nil {
            save()
        }
    }

    private func now() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000)
    }

    private func sharedId() -> String {
        SharedBridge.shared.generateId()
    }

    private func load() {
        if let json = db.read("library"),
           let data = json.data(using: .utf8),
           let decoded = try? JSONDecoder().decode(LibraryData.self, from: data) {
            library = decoded
            return
        }
        // One-time migration from the old JSON file into SQLite.
        guard let data = try? Data(contentsOf: fileURL),
              let decoded = try? JSONDecoder().decode(LibraryData.self, from: data) else { return }
        library = decoded
        if let json = String(data: data, encoding: .utf8), db.write("library", json) {
            try? FileManager.default.removeItem(at: fileURL)
        }
    }

    private func save() {
        pendingSave?.cancel()
        pendingSave = nil
        guard let data = try? JSONEncoder().encode(library) else { return }
        let json = String(decoding: data, as: UTF8.self)
        let ok = db.write("library", json)
        if saveFailed == ok {
            saveFailed = !ok
        }
    }

    /// Coalesces the many page updates written while a PencilKit stroke is in progress.
    private func scheduleSave() {
        pendingSave?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.save() }
        pendingSave = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: work)
    }

    func flushPendingSave() {
        guard pendingSave != nil else { return }
        save()
    }

    func sortedNotebooks() -> [NotebookData] {
        library.notebooks.values.sorted {
            if $0.favorite != $1.favorite { return $0.favorite && !$1.favorite }
            if $0.lastOpenedAt != $1.lastOpenedAt { return $0.lastOpenedAt > $1.lastOpenedAt }
            return $0.updatedAt > $1.updatedAt
        }
    }

    @discardableResult
    func createNotebook(templateId: String = "blank", title: String? = nil, folderId: String? = nil) -> NotebookData {
        let template = Templates.get(templateId)
        let stamp = now()
        let page = PageData(
            id: sharedId(),
            paper: template.paper,
            background: template.background,
            orientation: template.orientation,
            texts: Templates.firstPageTexts(template.id),
            createdAt: stamp,
            updatedAt: stamp
        )
        let notebook = NotebookData(
            id: sharedId(),
            title: (title ?? "").nonEmpty ?? template.title,
            cover: template.cover,
            folderId: folderId.flatMap { library.folders[$0] != nil ? $0 : nil },
            createdAt: stamp,
            updatedAt: stamp,
            lastOpenedAt: stamp,
            pageIds: [page.id],
            infiniteCanvas: template.id == "whiteboard"
        )
        library.pages[page.id] = page
        library.notebooks[notebook.id] = notebook
        save()
        return notebook
    }

    /// Creates a text document: a single page of kind `text` whose body lives in `typed`.
    @discardableResult
    func createTextDocument(title: String? = nil, text: String = "", folderId: String? = nil) -> NotebookData {
        let stamp = now()
        let page = PageData(
            id: sharedId(),
            kind: "text",
            paper: "blank",
            background: "white",
            typed: text,
            createdAt: stamp,
            updatedAt: stamp
        )
        let clean = (title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let notebook = NotebookData(
            id: sharedId(),
            title: clean.isEmpty ? L("Documento de texto") : clean,
            cover: CoverSpec(type: "gradient", from: "#2F6FED", to: "#274F91"),
            folderId: folderId.flatMap { library.folders[$0] != nil ? $0 : nil },
            createdAt: stamp,
            updatedAt: stamp,
            lastOpenedAt: stamp,
            pageIds: [page.id]
        )
        library.pages[page.id] = page
        library.notebooks[notebook.id] = notebook
        save()
        return notebook
    }

    /// True when the notebook is a text document (its first page has kind `text`).
    func isTextNotebook(_ notebook: NotebookData) -> Bool {
        guard let first = notebook.pageIds.first, let page = library.pages[first] else { return false }
        return page.kind == "text"
    }

    /// Creates a notebook with one page per imported PDF page.
    @discardableResult
    func importPdfNotebook(pdfId: String, name: String, size: Int64, pageCount: Int, folderId: String? = nil) -> NotebookData {
        let stamp = now()
        let count = max(1, pageCount)
        var pages: [PageData] = []
        for i in 0..<count {
            let page = PageData(
                id: sharedId(),
                kind: "pdf",
                paper: "blank",
                background: "white",
                orientation: "portrait",
                pdfId: pdfId,
                pdfPage: i,
                createdAt: stamp + Int64(i),
                updatedAt: stamp + Int64(i)
            )
            library.pages[page.id] = page
            pages.append(page)
        }
        let clean = name.replacingOccurrences(of: ".pdf", with: "", options: .caseInsensitive).trimmingCharacters(in: .whitespacesAndNewlines)
        let notebook = NotebookData(
            id: sharedId(),
            title: clean.nonEmpty ?? "Documento",
            cover: CoverSpec(type: "solid", color: "#3B6FB6"),
            folderId: folderId.flatMap { library.folders[$0] != nil ? $0 : nil },
            createdAt: stamp,
            updatedAt: stamp,
            lastOpenedAt: stamp,
            pageIds: pages.map { $0.id }
        )
        library.notebooks[notebook.id] = notebook
        library.pdfs[pdfId] = PdfFileData(id: pdfId, name: name, size: size, pageCount: count, updatedAt: stamp)
        save()
        return notebook
    }

    /// Switches a notebook between fixed pages and the free infinite canvas.
    func setInfiniteCanvas(_ id: String, _ enabled: Bool) {
        guard var nb = library.notebooks[id] else { return }
        nb.infiniteCanvas = enabled
        nb.updatedAt = now()
        library.notebooks[id] = nb
        save()
    }

    func openNotebook(_ id: String) {
        guard var nb = library.notebooks[id] else { return }
        nb.lastOpenedAt = now()
        library.notebooks[id] = nb
        save()
    }

    func renameNotebook(_ id: String, title: String) {
        let clean = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty, var nb = library.notebooks[id] else { return }
        nb.title = clean
        nb.updatedAt = now()
        library.notebooks[id] = nb
        save()
    }

    func toggleFavorite(_ id: String) {
        guard var nb = library.notebooks[id] else { return }
        nb.favorite.toggle()
        nb.updatedAt = now()
        library.notebooks[id] = nb
        save()
    }

    func deleteNotebook(_ id: String) {
        guard let nb = library.notebooks.removeValue(forKey: id) else { return }
        let stamp = now()
        for pageId in nb.pageIds {
            library.pages.removeValue(forKey: pageId)
            library.deleted.pages[pageId] = stamp
        }
        library.deleted.notebooks[id] = stamp
        save()
    }

    @discardableResult
    func duplicateNotebook(_ id: String) -> NotebookData? {
        guard let nb = library.notebooks[id] else { return nil }
        let stamp = now()
        let copies = nb.pageIds.compactMap { library.pages[$0] }.map { page -> PageData in
            var copy = page
            copy.id = sharedId()
            copy.createdAt = stamp
            copy.updatedAt = stamp
            return copy
        }
        var copy = nb
        copy.id = sharedId()
        copy.title = nb.title + " " + L("copia")
        copy.createdAt = stamp
        copy.updatedAt = stamp
        copy.lastOpenedAt = stamp
        copy.pageIds = copies.map { $0.id }
        for page in copies { library.pages[page.id] = page }
        library.notebooks[copy.id] = copy
        save()
        return copy
    }

    @discardableResult
    func addPage(to notebookId: String) -> PageData? {
        guard var nb = library.notebooks[notebookId] else { return nil }
        let stamp = now()
        let last = nb.pageIds.last.flatMap { library.pages[$0] }
        let page = PageData(
            id: sharedId(),
            paper: last?.paper ?? "ruled",
            background: last?.background ?? "white",
            orientation: last?.orientation ?? "portrait",
            createdAt: stamp,
            updatedAt: stamp
        )
        library.pages[page.id] = page
        nb.pageIds.append(page.id)
        nb.updatedAt = stamp
        library.notebooks[notebookId] = nb
        save()
        return page
    }

    func deletePage(notebookId: String, pageId: String) {
        guard var nb = library.notebooks[notebookId], let index = nb.pageIds.firstIndex(of: pageId) else { return }
        let stamp = now()
        nb.pageIds.remove(at: index)
        library.pages.removeValue(forKey: pageId)
        library.deleted.pages[pageId] = stamp
        if nb.pageIds.isEmpty {
            let fresh = PageData(id: sharedId(), createdAt: stamp, updatedAt: stamp)
            library.pages[fresh.id] = fresh
            nb.pageIds.append(fresh.id)
        }
        nb.updatedAt = stamp
        library.notebooks[notebookId] = nb
        save()
    }

    @discardableResult
    func duplicatePage(notebookId: String, pageId: String) -> PageData? {
        guard var nb = library.notebooks[notebookId], let page = library.pages[pageId], let index = nb.pageIds.firstIndex(of: pageId) else { return nil }
        let stamp = now()
        var copy = page
        copy.id = sharedId()
        copy.createdAt = stamp
        copy.updatedAt = stamp
        library.pages[copy.id] = copy
        nb.pageIds.insert(copy.id, at: index + 1)
        nb.updatedAt = stamp
        library.notebooks[notebookId] = nb
        save()
        return copy
    }

    func updatePage(_ page: PageData) {
        guard library.pages[page.id] != nil else { return }
        var clean = page
        clean.updatedAt = now()
        library.pages[page.id] = clean
        if var owner = library.notebooks.values.first(where: { $0.pageIds.contains(page.id) }) {
            owner.updatedAt = clean.updatedAt
            library.notebooks[owner.id] = owner
        }
        scheduleSave()
    }

    // MARK: - Folders

    @discardableResult
    func createFolder(_ name: String) -> FolderData? {
        let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return nil }
        let stamp = now()
        let folder = FolderData(id: sharedId(), name: String(clean.prefix(60)), parentId: nil, createdAt: stamp, updatedAt: stamp)
        library.folders[folder.id] = folder
        save()
        return folder
    }

    func renameFolder(_ id: String, name: String) {
        let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty, var folder = library.folders[id] else { return }
        folder.name = String(clean.prefix(60))
        folder.updatedAt = now()
        library.folders[id] = folder
        save()
    }

    func deleteFolder(_ id: String) {
        guard library.folders[id] != nil else { return }
        let stamp = now()
        library.folders.removeValue(forKey: id)
        for (nbId, var nb) in library.notebooks where nb.folderId == id {
            nb.folderId = nil
            nb.updatedAt = stamp
            library.notebooks[nbId] = nb
        }
        library.deleted.folders[id] = stamp
        save()
    }

    func moveNotebook(_ notebookId: String, to folderId: String?) {
        guard var nb = library.notebooks[notebookId] else { return }
        nb.folderId = folderId.flatMap { library.folders[$0] != nil ? $0 : nil }
        nb.updatedAt = now()
        library.notebooks[notebookId] = nb
        save()
    }

    /// Merge remote rows (sync pull or backup restore) through the linked KMP framework.
    @discardableResult
    func applyRemote(_ remote: LibraryData) -> Int {
        let encoder = JSONEncoder()
        if let localData = try? encoder.encode(library),
           let localJson = String(data: localData, encoding: .utf8),
           let remoteData = try? encoder.encode(remote),
           let remoteJson = String(data: remoteData, encoding: .utf8) {
            let outcome = SharedBridge.shared.mergeLibraries(localJson: localJson, remoteJson: remoteJson)
            if let mergedData = outcome.json.data(using: .utf8),
               let merged = try? JSONDecoder().decode(LibraryData.self, from: mergedData) {
                library = merged
                save()
                return Int(outcome.pulled)
            }
        }
        return legacyApplyRemote(remote)
    }

    /// Swift fallback if the shared bridge cannot decode the payload.
    private func legacyApplyRemote(_ remote: LibraryData) -> Int {
        var pulled = 0
        let deleted = mergeDeleted(library.deleted, remote.deleted)
        let tomb = deleted

        func merge<T>(_ local: [String: T], _ incoming: [String: T], _ tombstones: [String: Int64], _ updated: (T) -> Int64) -> [String: T] {
            var out = local
            for (id, ts) in tombstones {
                if let row = out[id], ts >= updated(row) {
                    out.removeValue(forKey: id)
                    pulled += 1
                }
            }
            for (id, row) in incoming {
                let ts = updated(row)
                if let death = tombstones[id], death >= ts { continue }
                if let existing = out[id], updated(existing) >= ts { continue }
                out[id] = row
                pulled += 1
            }
            return out
        }

        library.notebooks = merge(library.notebooks, remote.notebooks, tomb.notebooks) { $0.updatedAt }
        library.pages = merge(library.pages, remote.pages, tomb.pages) { $0.updatedAt }
        library.folders = merge(library.folders, remote.folders, tomb.folders) { $0.updatedAt }
        library.pdfs = merge(library.pdfs, remote.pdfs, tomb.pdfs) { $0.updatedAt }
        library.deleted = deleted
        save()
        return pulled
    }

    private func mergeDeleted(_ a: TombstonesData, _ b: TombstonesData) -> TombstonesData {
        func mergeMaps(_ x: [String: Int64], _ y: [String: Int64]) -> [String: Int64] {
            var out = x
            for (id, ts) in y {
                if let old = out[id], old >= ts { continue }
                out[id] = ts
            }
            return out
        }
        return TombstonesData(
            notebooks: mergeMaps(a.notebooks, b.notebooks),
            pages: mergeMaps(a.pages, b.pages),
            folders: mergeMaps(a.folders, b.folders),
            pdfs: mergeMaps(a.pdfs, b.pdfs)
        )
    }

    func replaceLibrary(_ next: LibraryData) {
        library = next
        save()
    }
}

struct BackupPayload: Codable {
    var version: Int = 1
    var exportedAt: Int64 = 0
    var library: LibraryData
    var blobs: [String: String] = [:]
}

extension LibraryStore {
    func exportBackupData() -> Data? {
        var blobs: [String: String] = [:]
        for id in library.pdfs.keys {
            if let data = PDFStore.shared.data(for: id) {
                blobs[id] = data.base64EncodedString()
            }
        }
        let payload = BackupPayload(exportedAt: Int64(Date().timeIntervalSince1970 * 1000), library: library, blobs: blobs)
        return try? JSONEncoder().encode(payload)
    }

    @discardableResult
    func importBackupData(_ data: Data) throws -> Int {
        let payload = try JSONDecoder().decode(BackupPayload.self, from: data)
        for (id, b64) in payload.blobs {
            if let bytes = Data(base64Encoded: b64) {
                _ = PDFStore.shared.save(data: bytes, id: id)
            }
        }
        return applyRemote(payload.library)
    }
}

extension String {
    var nonEmpty: String? {
        let clean = trimmingCharacters(in: .whitespacesAndNewlines)
        return clean.isEmpty ? nil : clean
    }
}

extension Color {
    init(hex: String) {
        let raw = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var value: UInt64 = 0
        Scanner(string: raw).scanHexInt64(&value)
        let r = Double((value & 0xFF0000) >> 16) / 255.0
        let g = Double((value & 0x00FF00) >> 8) / 255.0
        let b = Double(value & 0x0000FF) / 255.0
        self.init(red: r, green: g, blue: b)
    }
}

extension CoverSpec {
    var gradientColors: [Color] {
        switch type {
        case "gradient":
            return [Color(hex: from ?? "#2D9CDB"), Color(hex: to ?? "#274F91")]
        case "pattern":
            let base = Color(hex: color ?? "#EB5757")
            return [base.opacity(0.82), base]
        default:
            return [Color(hex: color ?? "#F2C94C"), Color(hex: color ?? "#F2C94C").opacity(0.78)]
        }
    }
}
