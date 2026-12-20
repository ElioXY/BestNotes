import SwiftUI
import UIKit
import Combine

// MARK: - AI assistant

struct AIAssistantSheet: View {
    @EnvironmentObject var appSettings: AppSettings
    @Environment(\.dismiss) private var dismiss
    let pageText: String
    let onInsert: (String) -> Void

    @State private var prompt = ""
    @State private var answer = ""
    @State private var busy = false
    @State private var error: String? = nil

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("\(AIClient.label(appSettings.settings.ai.provider)) · \(appSettings.settings.ai.model)" + (appSettings.settings.ai.apiKey.isEmpty && appSettings.settings.ai.provider != "custom" ? " · " + L("falta API key (Ajustes → IA)") : ""))
                        .font(.footnote)
                        .foregroundColor(.secondary)

                    TextField("Pregunta o instrucción", text: $prompt, axis: .vertical)
                        .lineLimit(2...5)
                        .textFieldStyle(.roundedBorder)

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            quickButton("Resumir") {
                                run { try await AIClient.summarize(ai: appSettings.settings.ai, text: pageText) }
                            }
                            quickButton("Corregir") {
                                run { try await AIClient.edit(ai: appSettings.settings.ai, text: pageText) }
                            }
                            quickButton("Traducir a inglés") {
                                run { try await AIClient.translate(ai: appSettings.settings.ai, text: pageText, language: "inglés") }
                            }
                            quickButton("Preguntar") {
                                if prompt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                                    error = "Escribe una pregunta"
                                } else {
                                    let question = prompt
                                    run { try await AIClient.ask(ai: appSettings.settings.ai, question: question, context: pageText) }
                                }
                            }
                        }
                    }

                    if pageText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        Text("Esta página no tiene texto; la IA puede responder preguntas generales igualmente.")
                            .font(.footnote)
                            .foregroundColor(.secondary)
                    }

                    if busy {
                        ProgressView("Pensando…")
                    }

                    if let error {
                        Text(L(error))
                            .font(.footnote)
                            .foregroundColor(.red)
                    }

                    if !answer.isEmpty {
                        ScrollView {
                            Text(answer)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(12)
                                .background(Color(hex: "#F1E9DA"))
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                                .textSelection(.enabled)
                        }
                        .frame(maxHeight: 260)

                        HStack {
                            Spacer()
                            Button("Cerrar") { dismiss() }
                            Button("Insertar en la página") {
                                onInsert(answer)
                                dismiss()
                            }
                            .buttonStyle(.borderedProminent)
                        }
                    }
                }
                .padding(18)
            }
            .navigationTitle("Asistente IA")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cerrar") { dismiss() }
                }
            }
        }
    }

    private func quickButton(_ label: String, action: @escaping () -> Void) -> some View {
        Button(label, action: action)
            .font(.system(size: 13, weight: .semibold))
            .buttonStyle(.bordered)
            .disabled(busy)
    }

    private func run(_ work: @escaping () async throws -> String) {
        guard !busy else { return }
        busy = true
        error = nil
        Task { @MainActor in
            do {
                let reply = try await work()
                answer = reply.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "(Sin respuesta)" : reply.trimmingCharacters(in: .whitespacesAndNewlines)
            } catch {
                self.error = error.localizedDescription
            }
            busy = false
        }
    }
}

// MARK: - Stickers

struct StickerSheet: View {
    @Environment(\.dismiss) private var dismiss
    let onPick: (String) -> Void

    private let emojis = [
        "⭐", "📌", "✅", "❗", "❓", "💡", "📚", "✏️", "🔥", "🎯", "📝", "🧠",
        "🔖", "⚠️", "❤️", "👍", "📎", "🗂️", "📅", "🕒", "🔍", "🧪", "🌍", "🎓",
    ]
    private let columns = Array(repeating: GridItem(.flexible(), spacing: 8), count: 6)

    var body: some View {
        NavigationStack {
            LazyVGrid(columns: columns, spacing: 10) {
                ForEach(emojis, id: \.self) { emoji in
                    Button {
                        onPick(emoji)
                        dismiss()
                    } label: {
                        Text(emoji)
                            .font(.system(size: 30))
                            .frame(width: 48, height: 48)
                            .background(Color(hex: "#F1E9DA"))
                            .clipShape(Circle())
                    }
                }
            }
            .padding(18)
            .navigationTitle("Añadir sticker")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cerrar") { dismiss() }
                }
            }
            .presentationDetents([.medium, .large])
        }
    }
}

// MARK: - Search inside a notebook

struct NotebookSearchSheet: View {
    @Environment(\.dismiss) private var dismiss
    let pages: [PageData]
    let onSelect: (Int) -> Void

    @State private var query = ""

    private struct Hit: Identifiable {
        let id = UUID()
        let index: Int
        let count: Int
        let snippet: String
    }

    private var hits: [Hit] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return [] }
        return pages.enumerated().compactMap { index, page in
            let matches = page.texts.filter { $0.text.localizedCaseInsensitiveContains(q) }
            var count = matches.count
            if let typed = page.typed, typed.localizedCaseInsensitiveContains(q) { count += 1 }
            guard count > 0 else { return nil }
            let snippet = (matches.first?.text ?? page.typed ?? "").replacingOccurrences(of: "\n", with: " ")
            return Hit(index: index, count: count, snippet: String(snippet.prefix(120)))
        }
    }

    var body: some View {
        NavigationStack {
            List {
                if query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    Text("Escribe para buscar en los textos de todas las páginas.")
                        .font(.footnote)
                        .foregroundColor(.secondary)
                } else if hits.isEmpty {
                    Text("Sin resultados.")
                        .font(.footnote)
                        .foregroundColor(.secondary)
                } else {
                    ForEach(hits) { hit in
                        Button {
                            onSelect(hit.index)
                            dismiss()
                        } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(hit.count == 1 ? Lf("Página %lld · %lld coincidencia", hit.index + 1, hit.count) : Lf("Página %lld · %lld coincidencias", hit.index + 1, hit.count))
                                    .font(.system(size: 14, weight: .semibold))
                                Text(hit.snippet)
                                    .font(.system(size: 12))
                                    .foregroundColor(.secondary)
                                    .lineLimit(2)
                            }
                        }
                    }
                }
            }
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Palabra o frase")
            .navigationTitle("Buscar en el cuaderno")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cerrar") { dismiss() }
                }
            }
        }
    }
}

// MARK: - Share and export

struct NotebookShareSheet: View {
    @Environment(\.dismiss) private var dismiss
    let title: String
    let pages: [PageData]
    var pageIndex: Int = 0

    @State private var exported: ExportedFile? = nil
    @State private var status: String? = nil

    var body: some View {
        NavigationStack {
            List {
                Section("Exportar") {
                    Button {
                        if let url = PDFStore.shared.exportPdf(title: title, pages: pages) {
                            exported = ExportedFile(url: url)
                            status = "PDF exportado"
                        } else {
                            status = "No se pudo exportar el PDF"
                        }
                    } label: {
                        Label("Exportar a PDF", systemImage: "doc.richtext")
                    }
                    Button {
                        if let page = pages.indices.contains(pageIndex) ? pages[pageIndex] : pages.first,
                           let url = PDFStore.shared.exportPagePng(title: title, page: page, pageIndex: pageIndex) {
                            exported = ExportedFile(url: url)
                            status = L("PNG exportado")
                        } else {
                            status = L("No se pudo exportar")
                        }
                    } label: {
                        Label("Exportar página a PNG", systemImage: "photo")
                    }
                    Button {
                        exportMarkdown()
                    } label: {
                        Label("Exportar texto (Markdown)", systemImage: "doc.text")
                    }
                    Button {
                        UIPasteboard.general.string = "BestNotes · \(title)"
                        status = "Copiado al portapapeles"
                    } label: {
                        Label("Copiar referencia", systemImage: "doc.on.doc")
                    }
                }
                if let status {
                    Section {
                        Text(L(status))
                            .font(.footnote)
                            .foregroundColor(.secondary)
                    }
                }
            }
            .navigationTitle("Compartir y exportar")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cerrar") { dismiss() }
                }
            }
            .sheet(item: $exported) { file in
                ShareSheet(items: [file.url])
            }
        }
    }

    private func exportMarkdown() {
        var md = "# \(title)\n\n"
        for (index, page) in pages.enumerated() {
            md += "\n---\n\n## Página \(index + 1)\n\n"
            if page.kind == "pdf" {
                md += "_Documento PDF · página \((page.pdfPage ?? 0) + 1)_\n\n"
            }
            for text in page.texts {
                md += "\(text.text)\n\n"
            }
            if let typed = page.typed, !typed.isEmpty {
                md += "\(typed)\n\n"
            }
            if let recs = page.recordings, !recs.isEmpty {
                md += "> 🎙 \(recs.count) grabaciones adjuntas\n\n"
            }
        }
        let safe = title.components(separatedBy: CharacterSet(charactersIn: "\\/:*?\"<>|")).joined(separator: "-").trimmingCharacters(in: .whitespacesAndNewlines)
        let name = (safe.isEmpty ? "Cuaderno" : String(safe.prefix(80))) + ".md"
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("BestNotesExports", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = dir.appendingPathComponent(name)
        do {
            try md.write(to: url, atomically: true, encoding: .utf8)
            exported = ExportedFile(url: url)
            status = "Markdown exportado"
        } catch {
            status = "No se pudo exportar el texto"
        }
    }
}

// MARK: - Pages and paper

struct PagesSheet: View {
    @ObservedObject var store: LibraryStore
    let notebookId: String
    @Binding var pageIndex: Int
    @Environment(\.dismiss) private var dismiss

    private var notebook: NotebookData? { store.library.notebooks[notebookId] }
    private var pages: [PageData] {
        (notebook?.pageIds ?? []).compactMap { store.library.pages[$0] }
    }
    private var current: PageData? {
        pages.indices.contains(pageIndex) ? pages[pageIndex] : nil
    }

    private let papers: [(String, String)] = [
        ("blank", "Liso"), ("ruled", "Rayas"), ("narrow", "Estrecho"), ("grid", "Cuadrícula"),
        ("dots", "Puntos"), ("graph", "Milimétrico"), ("music", "Música"), ("cornell", "Cornell"),
    ]

    var body: some View {
        NavigationStack {
            Form {
                if let page = current {
                    Section("Papel de esta página") {
                        Picker("Papel", selection: Binding(
                            get: { store.library.pages[page.id]?.paper ?? page.paper },
                            set: { value in updatePage(page.id) { $0.paper = value } }
                        )) {
                            ForEach(papers, id: \.0) { item in
                                Text(item.1).tag(item.0)
                            }
                        }
                        Picker("Color", selection: Binding(
                            get: { store.library.pages[page.id]?.background ?? page.background },
                            set: { value in updatePage(page.id) { $0.background = value } }
                        )) {
                            Text("Blanco").tag("white")
                            Text("Marfil").tag("ivory")
                            Text("Amarillo").tag("yellow")
                            Text("Verde").tag("green")
                            Text("Oscuro").tag("dark")
                        }
                        Picker("Orientación", selection: Binding(
                            get: { store.library.pages[page.id]?.orientation ?? page.orientation },
                            set: { value in updatePage(page.id) { $0.orientation = value } }
                        )) {
                            Text("Vertical").tag("portrait")
                            Text("Horizontal").tag("landscape")
                        }
                        .pickerStyle(.segmented)
                    }
                }

                Section("Páginas (\(pages.count))") {
                    ForEach(Array(pages.enumerated()), id: \.element.id) { index, item in
                        HStack(spacing: 8) {
                            Button {
                                pageIndex = index
                                dismiss()
                            } label: {
                                HStack {
                                    Text(Lf("Página %lld", index + 1))
                                        .fontWeight(index == pageIndex ? .bold : .regular)
                                    if item.kind == "pdf" {
                                        Text("PDF")
                                            .font(.caption2)
                                            .foregroundColor(.secondary)
                                    }
                                }
                                Spacer()
                            }
                            .buttonStyle(.plain)
                            Button {
                                if store.duplicatePage(notebookId: notebookId, pageId: item.id) != nil {
                                    pageIndex = index + 1
                                }
                            } label: {
                                Image(systemName: "doc.on.doc")
                            }
                            .buttonStyle(.borderless)
                            Button(role: .destructive) {
                                store.deletePage(notebookId: notebookId, pageId: item.id)
                                let newCount = max(1, pages.count - 1)
                                pageIndex = min(pageIndex, newCount - 1)
                            } label: {
                                Image(systemName: "trash")
                            }
                            .buttonStyle(.borderless)
                        }
                    }
                    Button {
                        if store.addPage(to: notebookId) != nil {
                            pageIndex = max(0, pages.count - 1)
                        }
                    } label: {
                        Label("Añadir página", systemImage: "plus")
                    }
                }
            }
            .navigationTitle("Páginas y papel")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cerrar") { dismiss() }
                }
            }
        }
    }

    private func updatePage(_ id: String, _ change: (inout PageData) -> Void) {
        guard var page = store.library.pages[id] else { return }
        change(&page)
        store.updatePage(page)
    }
}

// MARK: - Study tools

struct StudyTaskItem: Codable, Identifiable {
    var id: String
    var title: String
    var done: Bool
    var createdAt: Int64
}

struct StudyToolsSheet: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var pomodoro: PomodoroController
    var otherNotebooks: [NotebookData] = []
    var onOpenSplit: (String) -> Void = { _ in }
    var onCreateAndSplit: () -> Void = {}
    var onOpen: (URL, String) -> Void = { _, _ in }

    @State private var tasks: [StudyTaskItem] = []
    @State private var newTask = ""
    @State private var urlDraft = ""
    @State private var note: String? = nil

    private let tasksKey = "bestnotes.tasks.v2"

    var body: some View {
        NavigationStack {
            Form {
                Section("Dos notas a la vez") {
                    if otherNotebooks.isEmpty {
                        Text("Crea un cuaderno nuevo para estudiar dos notas en paralelo.")
                            .font(.footnote)
                            .foregroundColor(.secondary)
                    } else {
                        ForEach(otherNotebooks) { nb in
                            Button {
                                onOpenSplit(nb.id)
                                dismiss()
                            } label: {
                                HStack {
                                    Text(nb.title).lineLimit(1)
                                    Spacer()
                                    Image(systemName: "rectangle.split.2x1")
                                }
                            }
                        }
                    }
                    Button {
                        onCreateAndSplit()
                        dismiss()
                    } label: {
                        Label("Cuaderno nuevo y dividir", systemImage: "plus.rectangle.on.rectangle")
                    }
                }

                Section(L("Pomodoro")) {
                    HStack {
                        Text(pomodoro.clock)
                            .font(.system(size: 38, weight: .bold, design: .rounded))
                            .monospacedDigit()
                        Spacer()
                        Button(pomodoro.running ? L("Pausar") : L("Iniciar")) {
                            let starting = !pomodoro.running
                            pomodoro.toggle()
                            if starting { dismiss() }
                        }
                        .buttonStyle(.borderedProminent)
                        Button(L("Reiniciar")) {
                            pomodoro.reset()
                        }
                        .buttonStyle(.bordered)
                    }
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(PomodoroController.presets, id: \.self) { value in
                                Button((pomodoro.minutes == value ? "✓ " : "") + "\(value) min") {
                                    pomodoro.setMinutes(value)
                                }
                                .buttonStyle(.bordered)
                            }
                        }
                    }
                    Stepper(
                        value: Binding(get: { pomodoro.minutes }, set: { pomodoro.setMinutes($0) }),
                        in: PomodoroController.minMinutes...PomodoroController.maxMinutes,
                        step: PomodoroController.stepMinutes
                    ) {
                        Text(L("Personalizar tiempo") + ": \(pomodoro.minutes) min")
                    }
                    Text(L("El temporizador sigue en una ventana flotante mientras escribes."))
                        .font(.footnote)
                        .foregroundColor(.secondary)
                }

                Section("Tareas") {
                    HStack {
                        TextField("Nueva tarea", text: $newTask)
                        Button("Añadir") {
                            addTask()
                        }
                        .disabled(newTask.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                    if tasks.isEmpty {
                        Text("No hay tareas. Añade una para tu próxima sesión de estudio.")
                            .font(.footnote)
                            .foregroundColor(.secondary)
                    } else {
                        ForEach(tasks) { task in
                            HStack(spacing: 10) {
                                Button {
                                    toggleTask(task.id)
                                } label: {
                                    Image(systemName: task.done ? "checkmark.circle.fill" : "circle")
                                        .foregroundColor(task.done ? Color(hex: "#2F6FED") : .secondary)
                                }
                                .buttonStyle(.plain)
                                Text(task.title)
                                    .strikethrough(task.done)
                                    .foregroundColor(task.done ? .secondary : .primary)
                                Spacer()
                                Button(role: .destructive) {
                                    removeTask(task.id)
                                } label: {
                                    Image(systemName: "trash")
                                }
                                .buttonStyle(.borderless)
                            }
                        }
                    }
                }

                Section("Navegador y YouTube") {
                    TextField("example.com o enlace de YouTube", text: $urlDraft)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.URL)
                    HStack(spacing: 10) {
                        Button("Ventana web") { openWeb() }
                            .buttonStyle(.bordered)
                        Button("Ventana YouTube") { openYouTube() }
                            .buttonStyle(.bordered)
                    }
                    Text("Se abren en una ventana flotante dentro de BestNotes. Puedes moverla y cambiar su tamaño.")
                        .font(.footnote)
                        .foregroundColor(.secondary)
                    if let note {
                        Text(L(note))
                            .font(.footnote)
                            .foregroundColor(Color(hex: "#274F91"))
                    }
                }
            }
            .navigationTitle("Herramientas de estudio")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cerrar") { dismiss() }
                }
            }
            .onAppear { loadTasks() }
        }
    }

    private func loadTasks() {
        if let data = UserDefaults.standard.data(forKey: tasksKey),
           let decoded = try? JSONDecoder().decode([StudyTaskItem].self, from: data) {
            tasks = decoded
        }
    }

    private func saveTasks() {
        if let data = try? JSONEncoder().encode(tasks) {
            UserDefaults.standard.set(data, forKey: tasksKey)
        }
    }

    private func addTask() {
        let clean = newTask.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        let task = StudyTaskItem(id: UUID().uuidString.lowercased(), title: String(clean.prefix(140)), done: false, createdAt: Int64(Date().timeIntervalSince1970 * 1000))
        tasks.insert(task, at: 0)
        saveTasks()
        newTask = ""
    }

    private func toggleTask(_ id: String) {
        guard let index = tasks.firstIndex(where: { $0.id == id }) else { return }
        tasks[index].done.toggle()
        saveTasks()
    }

    private func removeTask(_ id: String) {
        tasks.removeAll { $0.id == id }
        saveTasks()
    }

    private func openWeb() {
        let raw = urlDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty else {
            note = "Escribe una dirección web válida, por ejemplo example.com"
            return
        }
        let hasScheme = raw.lowercased().hasPrefix("http://") || raw.lowercased().hasPrefix("https://")
        let looksLikeDomain = raw.range(of: "^[\\w-]+(\\.[\\w-]+)+(:\\d+)?([/?#].*)?$", options: .regularExpression) != nil
        let urlString = hasScheme ? raw : (looksLikeDomain ? "https://\(raw)" : nil)
        guard let urlString, let url = URL(string: urlString) else {
            note = "Escribe una dirección web válida, por ejemplo example.com"
            return
        }
        onOpen(url, url.host ?? "Navegador")
        dismiss()
    }

    private func openYouTube() {
        let raw = urlDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        var videoId: String? = nil
        if let regex = try? NSRegularExpression(pattern: "(?:youtu\\.be/|v=|/embed/|/shorts/|/live/)([A-Za-z0-9_-]{11})") {
            let range = NSRange(raw.startIndex..<raw.endIndex, in: raw)
            if let match = regex.firstMatch(in: raw, range: range), match.numberOfRanges > 1, let r = Range(match.range(at: 1), in: raw) {
                videoId = String(raw[r])
            }
        }
        if videoId == nil, raw.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil {
            videoId = raw
        }
        guard let videoId, let url = URL(string: "https://www.youtube.com/embed/\(videoId)?playsinline=1&rel=0") else {
            note = "Pega un enlace de YouTube o un ID de 11 caracteres"
            return
        }
        onOpen(url, "YouTube")
        dismiss()
    }
}
