import SwiftUI
import Shared
import PencilKit
import PhotosUI
import UIKit

struct NotebookView: View {
    @ObservedObject var store: LibraryStore
    let notebookId: String
    var compact: Bool = false
    var onCloseSplit: (() -> Void)? = nil
    var onOpenSplit: ((String) -> Void)? = nil
    @EnvironmentObject var appSettings: AppSettings
    @StateObject private var audio = AudioManager()

    @State private var showSplit = false
    @State private var splitRightId: String? = nil
    @State private var floating: FloatingTarget? = nil
    @StateObject private var pomodoro = PomodoroController()
    @StateObject private var ai = AIAssistantController()
    @AppStorage("bestnotes.topbar.shortcuts.v1") private var topBarShortcutsRaw = TopBarShortcut.defaultRaw
    @State private var showTopBarEditor = false

    @State private var pageIndex = 0
    @State private var showRename = false
    @State private var titleDraft = ""
    @State private var showAi = false
    @State private var showStudy = false
    @State private var showSearch = false
    @State private var showPages = false
    @State private var showShare = false
    @State private var showSticker = false
    @State private var showCamera = false
    @State private var showPhotoPicker = false
    @State private var photoItem: PhotosPickerItem? = nil
    @State private var pdfCache: [String: UIImage] = [:]
    @State private var notice: String? = nil
    // Fixed writing toolbar state for the paged canvas.
    @State private var pencilTool: PencilToolKind = .pen
    @State private var penColorHex = "#241C14"
    @State private var highlighterColorHex = "#FFE45C"
    @State private var rulerActive = false

    private let penPalette = ["#241C14", "#007AFF", "#34C759", "#FF3B30", "#FF9500", "#FFCC00", "#AF52DE", "#8E8E93"]
    private let highlighterPalette = ["#FFE45C", "#A8F0A0", "#9EE6FF", "#FFB3D1", "#FFC58A", "#D3B8FF"]

    private var notebook: NotebookData? { store.library.notebooks[notebookId] }
    /// Free infinite canvas mode for this notebook (shared flag with Android).
    private var infiniteCanvas: Bool { notebook?.infiniteCanvas ?? false }
    private var pages: [PageData] {
        (notebook?.pageIds ?? []).compactMap { store.library.pages[$0] }
    }
    private var page: PageData? {
        pages.indices.contains(pageIndex) ? pages[pageIndex] : nil
    }

    var body: some View {
        ZStack {
            Color(hex: "#EFE8DA").ignoresSafeArea()
            VStack(spacing: 0) {
                if compact { compactHeader }
                if let page {
                    if page.kind == "text" {
                        textDocumentEditor(page)
                    } else {
                        if infiniteCanvas {
                            InfiniteCanvasView(store: store, notebookId: notebookId, page: page)
                                .frame(maxWidth: .infinity, maxHeight: .infinity)
                        } else {
                            pageNavBar(page)
                            pencilToolbar()
                            pageCanvas(page)
                        }
                        recordingsBar(page)
                        dock(page)
                    }
                } else {
                    Text("Esta página no está disponible.")
                        .foregroundColor(Color(hex: "#241C14"))
                }
            }
            if let floating {
                FloatingWebWindow(target: floating, onClose: { self.floating = nil })
            }
            if pomodoro.visible {
                FloatingPomodoroView(controller: pomodoro)
            }
            if ai.floating {
                AIFloatingView(
                    ai: ai,
                    pageText: pageText(page),
                    onInsert: { insertAiText($0) },
                    onClose: { ai.floating = false }
                )
            }
        }
        .navigationTitle(compact ? "" : (notebook?.title ?? L("Cuaderno")))
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(compact)
        .toolbar(compact ? .hidden : .visible, for: .navigationBar)
        .toolbarBackground(Color(hex: "#274F91"), for: .navigationBar)
        .toolbarBackground(.visible, for: .navigationBar)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .toolbar {
            ToolbarItemGroup(placement: .navigationBarTrailing) {
                ForEach(toolbarShortcuts) { shortcut in
                    topBarButton(shortcut)
                }
            }
        }
        .onAppear {
            clampPageIndex()
        }
        .onChange(of: pages.count) { newCount in
            if pageIndex >= newCount { pageIndex = max(0, newCount - 1) }
        }
        .task(id: pdfTaskKey) {
            guard let page, page.kind == "pdf", let pdfId = page.pdfId else { return }
            let key = pdfKey(page)
            if pdfCache[key] == nil, let image = PDFStore.shared.render(pdfId, page: page.pdfPage ?? 0, maxWidth: 1400) {
                pdfCache[key] = image
            }
        }
        .alert("Renombrar cuaderno", isPresented: $showRename) {
            TextField("Título", text: $titleDraft)
            Button("Cancelar", role: .cancel) {}
            Button("Guardar") {
                store.renameNotebook(notebookId, title: titleDraft)
            }
        }
        .alert("BestNotes", isPresented: Binding(
            get: { notice != nil || audio.errorMessage != nil },
            set: { visible in
                if !visible {
                    notice = nil
                    audio.errorMessage = nil
                }
            }
        )) {
            Button("Aceptar", role: .cancel) {
                notice = nil
                audio.errorMessage = nil
            }
        } message: {
            Text(notice.map { L($0) } ?? L(audio.errorMessage ?? ""))
        }
        .sheet(isPresented: $showAi) {
            AIAssistantSheet(
                ai: ai,
                pageText: pageText(page),
                onInsert: { insertAiText($0) },
                onOpenFloating: {
                    showAi = false
                    ai.floating = true
                }
            )
            .environmentObject(appSettings)
        }
        .sheet(isPresented: $showSticker) {
            StickerSheet { addSticker($0) }
        }
        .sheet(isPresented: $showStudy) {
            let others = store.library.notebooks.values
                .filter { $0.id != notebookId }
                .sorted { $0.lastOpenedAt > $1.lastOpenedAt }
            StudyToolsSheet(
                pomodoro: pomodoro,
                otherNotebooks: Array(others),
                onOpenSplit: { id in
                    if let external = onOpenSplit {
                        external(id)
                    } else {
                        splitRightId = id
                        showSplit = true
                    }
                },
                onCreateAndSplit: {
                    let nb = store.createNotebook(templateId: "blank")
                    if let external = onOpenSplit {
                        external(nb.id)
                    } else {
                        splitRightId = nb.id
                        showSplit = true
                    }
                },
                onOpen: { url, title in
                    floating = FloatingTarget(url: url, title: title)
                }
            )
        }
        .sheet(isPresented: $showSearch) {
            NotebookSearchSheet(pages: pages) { index in
                pageIndex = min(max(0, index), max(0, pages.count - 1))
            }
        }
        .sheet(isPresented: $showPages) {
            PagesSheet(store: store, notebookId: notebookId, pageIndex: $pageIndex)
        }
        .sheet(isPresented: $showShare) {
            NotebookShareSheet(title: notebook?.title ?? L("Cuaderno"), pages: pages, pageIndex: pageIndex)
        }
        .sheet(isPresented: $showTopBarEditor) {
            TopBarShortcutsSheet(selection: topBarShortcutsBinding)
        }
        .fullScreenCover(isPresented: $showSplit) {
            if let rightId = splitRightId {
                SplitNotebookScreen(store: store, leftId: notebookId, rightId: rightId)
                    .environmentObject(appSettings)
            }
        }
        .sheet(isPresented: $showCamera) {
            CameraPicker { image in
                addImage(image)
            }
        }
        .photosPicker(isPresented: $showPhotoPicker, selection: $photoItem, matching: .images)
        .onChange(of: photoItem) { item in
            guard let item else { return }
            Task {
                let data = try? await item.loadTransferable(type: Data.self)
                DispatchQueue.main.async {
                    if let data, let image = UIImage(data: data) {
                        addImage(image)
                    } else {
                        notice = "No se pudo abrir la imagen."
                    }
                    photoItem = nil
                }
            }
        }
    }

    // MARK: - Page chrome

    private var compactHeader: some View {
        HStack(spacing: 6) {
            Button {
                onCloseSplit?()
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 13, weight: .bold))
                    .frame(width: 30, height: 30)
            }
            .accessibilityLabel(Text("Cerrar vista dividida"))
            Text(notebook?.title ?? L("Cuaderno"))
                .font(.system(size: 13, weight: .bold))
                .lineLimit(1)
            Spacer(minLength: 4)
            ForEach(toolbarShortcuts) { shortcut in
                compactTopBarButton(shortcut)
            }
        }
        .foregroundColor(.white)
        .padding(.horizontal, 8)
        .padding(.vertical, 3)
        .background(Color(hex: "#274F91"))
    }

    private func pageNavBar(_ page: PageData) -> some View {
        HStack(spacing: compact ? 4 : 10) {
            Button {
                pageIndex = max(0, pageIndex - 1)
            } label: {
                Image(systemName: "chevron.left")
                    .font(.system(size: 17, weight: .semibold))
                    .frame(width: 38, height: 34)
            }
            .disabled(pageIndex <= 0)
            .foregroundColor(pageIndex <= 0 ? .secondary : Color(hex: "#274F91"))

            Text(compact ? "\(pageIndex + 1)/\(pages.count)" : Lf("Página %lld de %lld", pageIndex + 1, pages.count))
                .font(.system(size: compact ? 11 : 13, weight: .semibold))
                .foregroundColor(Color(hex: "#241C14"))

            Button {
                pageIndex = min(max(0, pages.count - 1), pageIndex + 1)
            } label: {
                Image(systemName: "chevron.right")
                    .font(.system(size: 17, weight: .semibold))
                    .frame(width: 38, height: 34)
            }
            .disabled(pageIndex >= pages.count - 1)
            .foregroundColor(pageIndex >= pages.count - 1 ? .secondary : Color(hex: "#274F91"))

            Spacer()

            if !compact {
                Button {
                    showPages = true
                } label: {
                    Label("Papel", systemImage: "doc.on.doc")
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundColor(Color(hex: "#274F91"))
                }
                .accessibilityLabel(Text("Páginas y papel"))
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 4)
        .background(Color(hex: "#EFE8DA"))
    }

    /// Text alternative for VoiceOver: counts and text content of the page (shared with Android).
    private func accessibilitySummary(_ page: PageData) -> String {
        let language = Locale.current.language.languageCode?.identifier ?? "es"
        let fallback = language == "en" ? "Page" : "Página"
        guard let data = try? JSONEncoder().encode(page), let json = String(data: data, encoding: .utf8) else {
            return fallback
        }
        let summary = SharedBridge.shared.pageAccessibilitySummary(pageJson: json, language: language)
        return summary.isEmpty ? fallback : summary
    }

    private var isTextDocument: Bool {
        page?.kind == "text"
    }

    /// Text documents keep Rename and Share in the bar; the rest of the shortcuts are for pages.
    private var toolbarShortcuts: [TopBarShortcut] {
        isTextDocument ? [.rename, .share] : topBarShortcuts
    }

    private func textDocumentEditor(_ page: PageData) -> some View {
        let text = Binding<String>(
            get: { store.library.pages[page.id]?.typed ?? "" },
            set: { value in
                updatePage(page.id) { $0.typed = value }
            }
        )
        let words = text.wrappedValue.split(whereSeparator: { $0.isWhitespace }).count
        return VStack(spacing: 0) {
            GeometryReader { geo in
                ZStack {
                    Color(hex: "#EFE8DA")
                    ZStack(alignment: .topLeading) {
                        Color(hex: "#FFFDF9")
                        if text.wrappedValue.isEmpty {
                            Text(L("Empieza a escribir…"))
                                .font(.system(size: 17))
                                .foregroundColor(Color(hex: "#9A8F80"))
                                .padding(.horizontal, 19)
                                .padding(.vertical, 18)
                                .allowsHitTesting(false)
                        }
                        TextEditor(text: text)
                            .font(.system(size: 17))
                            .lineSpacing(6)
                            .foregroundColor(Color(hex: "#241C14"))
                            .scrollContentBackground(.hidden)
                            .background(Color.clear)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .shadow(color: .black.opacity(0.10), radius: 8, y: 3)
                    .frame(maxWidth: min(820, geo.size.width - 24))
                    .padding(.horizontal, 12)
                    .padding(.vertical, 12)
                }
            }
            HStack(spacing: 8) {
                Text(words == 1 ? L("1 palabra") : Lf("%lld palabras", words))
                Spacer()
                Text(L("Guardado automático"))
            }
            .font(.system(size: 11.5, weight: .medium))
            .foregroundColor(Color(hex: "#6F6253"))
            .padding(.horizontal, 16)
            .padding(.vertical, 7)
            .background(Color(hex: "#FFFDF9"))
            .overlay(Divider(), alignment: .top)
        }
    }

    private func pageCanvas(_ page: PageData) -> some View {
        GeometryReader { geo in
            ZStack {
                Color(hex: "#EFE8DA")
                ZoomablePageSurface(
                    page: page,
                    pdfImage: pdfCache[pdfKey(page)],
                    paperLabel: accessibilitySummary(page),
                    shapeRecognition: appSettings.settings.shapeRecognition,
                    tool: pencilTool,
                    colorHex: pencilTool == .highlighter ? highlighterColorHex : penColorHex,
                    width: pencilTool == .highlighter ? 18.0 : 3.0,
                    rulerActive: rulerActive,
                    onChange: { encoded, size in
                        updatePage(page.id) { current in
                            current.pencilData = encoded
                            current.pencilWidth = Double(size.width)
                            current.pencilHeight = Double(size.height)
                            if let data = Data(base64Encoded: encoded), let drawing = try? PKDrawing(data: data) {
                                let landscape = current.orientation == "landscape"
                                let pw: Double = landscape ? 1754 : 1240
                                let ph: Double = landscape ? 1240 : 1754
                                let converted = PencilInkConverter.strokes(from: drawing, canvasSize: size, pageWidth: pw, pageHeight: ph)
                                current.strokes = current.strokes.filter { $0.source != "ios" } + converted
                            }
                        }
                    }
                )
                .id(page.id)
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
    }

    private func recordingsBar(_ page: PageData) -> some View {
        let recs = page.recordings ?? []
        return Group {
            if audio.isRecording || !recs.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        if audio.isRecording {
                            Text(L("● Grabando ") + String(format: "%02d:%02d", audio.elapsed / 60, audio.elapsed % 60))
                                .font(.system(size: 12, weight: .bold))
                                .foregroundColor(.red)
                                .padding(.horizontal, 6)
                        }
                        ForEach(recs) { rec in
                            HStack(spacing: 4) {
                                Button {
                                    audio.togglePlayback(rec)
                                } label: {
                                    Image(systemName: audio.playingId == rec.id ? "stop.fill" : "play.fill")
                                        .font(.system(size: 11, weight: .bold))
                                        .frame(width: 28, height: 28)
                                }
                                Text("\(rec.title) · " + String(format: "%d:%02d", Int(rec.duration) / 60, Int(rec.duration) % 60))
                                    .font(.system(size: 11.5, weight: .medium))
                                    .foregroundColor(Color(hex: "#241C14"))
                                Button {
                                    if audio.playingId == rec.id { audio.stopPlayback() }
                                    updatePage(page.id) { current in
                                        current.recordings = (current.recordings ?? []).filter { $0.id != rec.id }
                                    }
                                } label: {
                                    Image(systemName: "xmark")
                                        .font(.system(size: 10, weight: .bold))
                                        .frame(width: 24, height: 28)
                                }
                            }
                            .padding(.horizontal, 4)
                            .background(Color(hex: "#FFFDF9"))
                            .clipShape(RoundedRectangle(cornerRadius: 14))
                            .shadow(color: .black.opacity(0.08), radius: 2, y: 1)
                        }
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                }
                .background(Color(hex: "#E5DBC8"))
            }
        }
    }

    /// Fixed toolbar above the page: writing tools, ruler and colours. It is part of the
    /// layout (never floating), so the header and the page are always visible.
    private func pencilToolbar() -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                PencilToolChip(icon: "pencil.tip", label: L("Bolígrafo"), selected: pencilTool == .pen) {
                    pencilTool = .pen
                }
                PencilToolChip(icon: "highlighter", label: L("Marcador"), selected: pencilTool == .highlighter) {
                    pencilTool = .highlighter
                }
                PencilToolChip(icon: "eraser", label: L("Borrador"), selected: pencilTool == .eraser) {
                    pencilTool = .eraser
                }
                PencilToolChip(icon: "lasso", label: L("Lazo"), selected: pencilTool == .lasso) {
                    pencilTool = .lasso
                }
                PencilToolChip(icon: "ruler", label: L("Regla"), selected: rulerActive) {
                    rulerActive.toggle()
                }
                if pencilTool == .pen || pencilTool == .highlighter {
                    Divider()
                        .frame(height: 24)
                        .padding(.horizontal, 2)
                    ForEach(pencilTool == .highlighter ? highlighterPalette : penPalette, id: \.self) { hex in
                        let active = hex == (pencilTool == .highlighter ? highlighterColorHex : penColorHex)
                        Button {
                            if pencilTool == .highlighter {
                                highlighterColorHex = hex
                            } else {
                                penColorHex = hex
                            }
                        } label: {
                            Circle()
                                .fill(Color(hex: hex))
                                .frame(width: 24, height: 24)
                                .overlay(
                                    Circle().stroke(
                                        active ? Color(hex: "#2F6FED") : Color(hex: "#241C14").opacity(0.25),
                                        lineWidth: active ? 3 : 1
                                    )
                                )
                        }
                        .buttonStyle(.plain)
                        .padding(2)
                        .accessibilityLabel(Text("Color " + hex))
                        .accessibilityAddTraits(active ? .isSelected : [])
                    }
                }
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
        }
        .background(Color(hex: "#FFFDF9"))
        .overlay(Divider(), alignment: .bottom)
    }

    /// Fixed, centred bottom dock with the page actions.
    private func dock(_ page: PageData) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 0) {
                Spacer(minLength: 0)
                dockRow(page)
                Spacer(minLength: 0)
            }
            ScrollView(.horizontal, showsIndicators: false) {
                dockRow(page).padding(.horizontal, 6)
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .background(Color(hex: "#F3ECDD"))
        .overlay(Divider(), alignment: .top)
    }

    private func dockRow(_ page: PageData) -> some View {
        HStack(spacing: 2) {
            DockButton(icon: "sparkles", label: L("IA")) { showAi = true }
            DockButton(icon: "timer", label: L("Estudio")) { showStudy = true }
            DockButton(icon: "magnifyingglass", label: L("Buscar")) { showSearch = true }
            DockButton(icon: "doc.on.doc", label: L("Páginas")) { showPages = true }
            DockButton(icon: "photo", label: L("Imagen")) { showPhotoPicker = true }
            DockButton(icon: "camera", label: L("Cámara")) { showCamera = true }
            DockButton(icon: "face.smiling", label: L("Sticker")) { showSticker = true }
            DockButton(
                icon: audio.isRecording ? "stop.fill" : "mic.fill",
                label: audio.isRecording ? L("Detener") : L("Grabar"),
                active: audio.isRecording,
                tint: Color(hex: "#D92D20")
            ) {
                toggleRecording(page)
            }
            Menu {
                Button { showTopBarEditor = true } label: { Label(L("Personalizar barra"), systemImage: "slider.horizontal.3") }
                Divider()
                Button { openFloatingBrowser("https://www.google.com", L("Navegador")) } label: { Label(L("Navegador"), systemImage: "globe") }
                Button { openFloatingBrowser("https://www.youtube.com", "YouTube") } label: { Label("YouTube", systemImage: "play.rectangle") }
            } label: {
                DockLabel(icon: "ellipsis.circle", label: L("Más"), active: false, tint: Color(hex: "#2F6FED"))
            }
            .accessibilityLabel(Text(L("Más herramientas")))
        }
        .padding(6)
        .background(
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(Color(hex: "#FFFDF9"))
                .shadow(color: .black.opacity(0.12), radius: 7, y: 2)
        )
        .overlay(
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .stroke(Color(hex: "#274F91").opacity(0.10), lineWidth: 1)
        )
    }

    private var topBarShortcuts: [TopBarShortcut] {
        TopBarShortcut.decode(topBarShortcutsRaw)
    }

    private func compactTopBarButton(_ shortcut: TopBarShortcut) -> some View {
        Button {
            runTopBarShortcut(shortcut)
        } label: {
            Image(systemName: shortcut.icon(infiniteCanvas: infiniteCanvas, recording: audio.isRecording))
                .font(.system(size: 13, weight: .bold))
                .frame(width: 27, height: 30)
        }
        .accessibilityLabel(Text(L(shortcutAccessibilityLabel(shortcut))))
    }

    private var topBarShortcutsBinding: Binding<[TopBarShortcut]> {
        Binding(
            get: { topBarShortcuts },
            set: { topBarShortcutsRaw = TopBarShortcut.encode($0) }
        )
    }

    @ViewBuilder
    private func topBarButton(_ shortcut: TopBarShortcut) -> some View {
        Button {
            runTopBarShortcut(shortcut)
        } label: {
            Image(systemName: shortcut.icon(infiniteCanvas: infiniteCanvas, recording: audio.isRecording))
        }
        .accessibilityLabel(Text(L(shortcutAccessibilityLabel(shortcut))))
    }

    private func shortcutAccessibilityLabel(_ shortcut: TopBarShortcut) -> String {
        switch shortcut {
        case .canvasToggle: return infiniteCanvas ? "Modo páginas" : "Lienzo infinito"
        case .record: return audio.isRecording ? "Detener" : "Grabar"
        default: return shortcut.title
        }
    }

    private func runTopBarShortcut(_ shortcut: TopBarShortcut) {
        switch shortcut {
        case .rename:
            titleDraft = notebook?.title ?? ""
            showRename = true
        case .addPage:
            guard !isTextDocument else { return }
            if store.addPage(to: notebookId) != nil {
                pageIndex = max(0, (store.library.notebooks[notebookId]?.pageIds.count ?? 1) - 1)
            }
        case .share:
            showShare = true
        case .canvasToggle:
            guard !isTextDocument else { return }
            store.setInfiniteCanvas(notebookId, !infiniteCanvas)
        case .search:
            showSearch = true
        case .ai:
            showAi = true
        case .study:
            showStudy = true
        case .pages:
            showPages = true
        case .image:
            showPhotoPicker = true
        case .camera:
            showCamera = true
        case .sticker:
            showSticker = true
        case .record:
            if let page { toggleRecording(page) }
        case .browser:
            openFloatingBrowser("https://www.google.com", L("Navegador"))
        case .youtube:
            openFloatingBrowser("https://www.youtube.com", "YouTube")
        }
    }

    private func openFloatingBrowser(_ urlString: String, _ title: String) {
        guard let url = URL(string: urlString) else { return }
        floating = FloatingTarget(url: url, title: title)
    }

    private func toggleRecording(_ page: PageData) {
        let number = (page.recordings?.count ?? 0) + 1
        audio.toggleRecording(title: Lf("Grabación %lld", number)) { rec in
            updatePage(page.id) { current in
                current.recordings = (current.recordings ?? []) + [rec]
            }
        }
    }

    // MARK: - Page helpers

    private func pdfKey(_ page: PageData) -> String {
        "\(page.pdfId ?? "")-\(page.pdfPage ?? 0)"
    }

    private var pdfTaskKey: String {
        guard let page else { return "none" }
        return "\(page.id)-\(page.kind)-\(page.pdfId ?? "")-\(page.pdfPage ?? 0)"
    }

    private func updatePage(_ id: String, _ change: (inout PageData) -> Void) {
        guard var current = store.library.pages[id] else { return }
        change(&current)
        store.updatePage(current)
    }

    private func clampPageIndex() {
        if pageIndex < 0 { pageIndex = 0 }
        if pageIndex >= pages.count { pageIndex = max(0, pages.count - 1) }
    }

    private func pageText(_ target: PageData?) -> String {
        guard let target else { return "" }
        var parts = target.texts.map { $0.text }.filter { !$0.isEmpty }
        if let typed = target.typed, !typed.isEmpty { parts.append(typed) }
        return parts.joined(separator: "\n\n")
    }

    private func insertAiText(_ text: String) {
        guard let page else { return }
        let landscape = page.orientation == "landscape"
        let pageWidth: Double = landscape ? 1754 : 1240
        let item = TextItemData(
            id: UUID().uuidString.lowercased(),
            x: 136,
            y: 220,
            width: max(220, min(960, pageWidth - 220)),
            text: text.trimmingCharacters(in: .whitespacesAndNewlines),
            fontSize: 30,
            color: "#241C14",
            font: "hand"
        )
        updatePage(page.id) { $0.texts.append(item) }
    }

    private func addImage(_ image: UIImage) {
        guard let page else { return }
        guard let dataUrl = MediaUtils.compressImage(image, maxSide: 1600) else {
            notice = "No se pudo procesar la imagen."
            return
        }
        let landscape = page.orientation == "landscape"
        let pageW: Double = landscape ? 1754 : 1240
        let pageH: Double = landscape ? 1240 : 1754
        let bw = max(1, Double(image.size.width))
        let bh = max(1, Double(image.size.height))
        let fraction = 0.62
        let scale = min(pageW * fraction / bw, pageH * fraction / bh)
        let w = max(60, bw * scale)
        let h = max(60, bh * scale)
        let item = ImageItemData(
            id: UUID().uuidString.lowercased(),
            x: (pageW - w) / 2,
            y: (pageH - h) / 2,
            width: w,
            height: h,
            src: dataUrl
        )
        updatePage(page.id) { $0.images.append(item) }
    }

    private func addSticker(_ emoji: String) {
        guard let page else { return }
        let landscape = page.orientation == "landscape"
        let pageW: Double = landscape ? 1754 : 1240
        let pageH: Double = landscape ? 1240 : 1754
        let item = StickerItemData(
            id: UUID().uuidString.lowercased(),
            x: pageW / 2 - 55,
            y: pageH / 2 - 55,
            emoji: emoji,
            size: 110
        )
        updatePage(page.id) { $0.stickers.append(item) }
    }
}

/// Two notebooks side by side, each with its own compact header, paper and dock.
struct SplitNotebookScreen: View {
    @ObservedObject var store: LibraryStore
    let leftId: String
    @State var rightId: String
    @EnvironmentObject var appSettings: AppSettings
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            HStack(spacing: 0) {
                NotebookView(
                    store: store,
                    notebookId: leftId,
                    compact: true,
                    onCloseSplit: { dismiss() },
                    onOpenSplit: { rightId = $0 }
                )
                Divider()
                NotebookView(
                    store: store,
                    notebookId: rightId,
                    compact: true,
                    onCloseSplit: { dismiss() },
                    onOpenSplit: { rightId = $0 }
                )
            }
            .toolbar(.hidden, for: .navigationBar)
            .background(Color(hex: "#EFE8DA").ignoresSafeArea())
            .navigationBarBackButtonHidden(true)
        }
        .environmentObject(appSettings)
    }
}

/// Paged writing surface with native pinch zoom. PencilKit zooms the ink and reports its
/// zoom scale and offset; the paper layer applies the same transform so paper and ink stay aligned.
private struct ZoomablePageSurface: View {
    let page: PageData
    let pdfImage: UIImage?
    let paperLabel: String
    let shapeRecognition: Bool
    let tool: PencilToolKind
    let colorHex: String
    let width: Double
    let rulerActive: Bool
    let onChange: (String, CGSize) -> Void

    @State private var zoom: CGFloat = 1
    @State private var zoomOffset: CGPoint = .zero

    private var ratio: CGFloat {
        page.orientation == "landscape" ? 1754.0 / 1240.0 : 1240.0 / 1754.0
    }

    var body: some View {
        ZStack(alignment: .topLeading) {
            Color.white
            PaperView(page: page, pdfImage: pdfImage)
                .scaleEffect(zoom, anchor: .topLeading)
                .offset(x: -zoomOffset.x, y: -zoomOffset.y)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text(paperLabel))
            PencilCanvasView(
                pageId: page.id,
                pencilData: page.pencilData,
                shapeRecognition: shapeRecognition,
                tool: tool,
                colorHex: colorHex,
                width: width,
                rulerActive: rulerActive,
                zoomScale: $zoom,
                zoomOffset: $zoomOffset,
                onChange: onChange
            )
        }
        .aspectRatio(ratio, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: 2))
        .overlay(alignment: .bottomTrailing) {
            zoomControls
                .padding(8)
        }
        .shadow(color: .black.opacity(0.18), radius: 8, y: 4)
        .padding(10)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var zoomControls: some View {
        HStack(spacing: 2) {
            Button {
                setZoom(zoom - 0.25)
            } label: {
                Image(systemName: "minus")
                    .font(.system(size: 12, weight: .bold))
                    .frame(width: 30, height: 28)
            }
            .disabled(zoom <= 0.751)
            .accessibilityLabel(Text(L("Alejar")))
            Button {
                setZoom(1.0)
            } label: {
                Text("\(Int((zoom * 100).rounded()))%")
                    .font(.system(size: 11.5, weight: .bold))
                    .frame(minWidth: 44, minHeight: 28)
            }
            .accessibilityLabel(Text(L("Restablecer zoom")))
            Button {
                setZoom(zoom + 0.25)
            } label: {
                Image(systemName: "plus")
                    .font(.system(size: 12, weight: .bold))
                    .frame(width: 30, height: 28)
            }
            .disabled(zoom >= 2.999)
            .accessibilityLabel(Text(L("Acercar")))
        }
        .foregroundColor(Color(hex: "#274F91"))
        .padding(.horizontal, 6)
        .padding(.vertical, 4)
        .background(Color(hex: "#FFFDF9").opacity(0.94))
        .clipShape(Capsule(style: .continuous))
        .shadow(color: .black.opacity(0.16), radius: 4, y: 1)
        .buttonStyle(.plain)
    }

    private func setZoom(_ value: CGFloat) {
        zoom = min(3.0, max(0.75, value))
    }
}

private struct DockLabel: View {
    let icon: String
    let label: String
    let active: Bool
    let tint: Color

    var body: some View {
        VStack(spacing: 4) {
            Image(systemName: icon)
                .font(.system(size: 17, weight: .semibold))
                .frame(width: 36, height: 30)
                .background(active ? Color.white.opacity(0.2) : tint.opacity(0.12))
                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            Text(label)
                .font(.system(size: 10, weight: .semibold))
                .lineLimit(1)
        }
        .foregroundColor(active ? .white : Color(hex: "#274F91"))
        .frame(width: 56, height: 54)
        .background(active ? tint : Color.clear)
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

private struct DockButton: View {
    let icon: String
    let label: String
    var active: Bool = false
    var tint: Color = Color(hex: "#2F6FED")
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            DockLabel(icon: icon, label: label, active: active, tint: tint)
        }
        .buttonStyle(PressScaleButtonStyle())
        .accessibilityLabel(Text(label))
        .accessibilityAddTraits(active ? .isSelected : [])
    }
}

private struct PressScaleButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.93 : 1)
            .opacity(configuration.isPressed ? 0.8 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

private struct PencilToolChip: View {
    let icon: String
    let label: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Image(systemName: icon)
                    .font(.system(size: 14, weight: .semibold))
                Text(label)
                    .font(.system(size: 12, weight: .semibold))
                    .lineLimit(1)
            }
            .foregroundColor(selected ? .white : Color(hex: "#274F91"))
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(
                Capsule(style: .continuous)
                    .fill(selected ? Color(hex: "#2F6FED") : Color(hex: "#EAF1FB"))
            )
            .overlay(
                Capsule(style: .continuous)
                    .stroke(selected ? Color.clear : Color(hex: "#274F91").opacity(0.12), lineWidth: 1)
            )
            .shadow(color: selected ? Color(hex: "#2F6FED").opacity(0.30) : .clear, radius: 4, y: 2)
        }
        .buttonStyle(PressScaleButtonStyle())
        .accessibilityLabel(Text(label))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}
