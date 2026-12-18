import Foundation
import SwiftUI

/// Native library store. Keeps the same JSON shape as the shared Kotlin module.
final class LibraryStore: ObservableObject {
    @Published var library = LibraryData()
    private let fileURL: URL

    init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = base.appendingPathComponent("BestNotes", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        fileURL = dir.appendingPathComponent("library.json")
        load()
    }

    private func now() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000)
    }

    private func load() {
        guard let data = try? Data(contentsOf: fileURL),
              let decoded = try? JSONDecoder().decode(LibraryData.self, from: data) else { return }
        library = decoded
    }

    private func save() {
        guard let data = try? JSONEncoder().encode(library) else { return }
        try? data.write(to: fileURL, options: .atomic)
    }

    func sortedNotebooks() -> [NotebookData] {
        library.notebooks.values.sorted {
            if $0.lastOpenedAt != $1.lastOpenedAt { return $0.lastOpenedAt > $1.lastOpenedAt }
            return $0.updatedAt > $1.updatedAt
        }
    }

    @discardableResult
    func createNotebook(templateId: String = "blank") -> NotebookData {
        let template = Templates.get(templateId)
        let stamp = now()
        let page = PageData(
            id: UUID().uuidString.lowercased(),
            paper: template.paper,
            background: template.background,
            orientation: template.orientation,
            texts: Templates.firstPageTexts(template.id),
            createdAt: stamp,
            updatedAt: stamp
        )
        let notebook = NotebookData(
            id: UUID().uuidString.lowercased(),
            title: template.title,
            cover: template.cover,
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

    func deleteNotebook(_ id: String) {
        guard let nb = library.notebooks.removeValue(forKey: id) else { return }
        for pageId in nb.pageIds { library.pages.removeValue(forKey: pageId) }
        save()
    }

    @discardableResult
    func addPage(to notebookId: String) -> PageData? {
        guard var nb = library.notebooks[notebookId] else { return nil }
        let stamp = now()
        let last = nb.pageIds.last.flatMap { library.pages[$0] }
        let page = PageData(
            id: UUID().uuidString.lowercased(),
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

    func updatePage(_ page: PageData) {
        guard library.pages[page.id] != nil else { return }
        var clean = page
        clean.updatedAt = now()
        library.pages[page.id] = clean
        if var owner = library.notebooks.values.first(where: { $0.pageIds.contains(page.id) }) {
            owner.updatedAt = clean.updatedAt
            library.notebooks[owner.id] = owner
        }
        save()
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
