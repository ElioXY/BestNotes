import SwiftUI
import UniformTypeIdentifiers

struct RootView: View {
    @StateObject private var store = LibraryStore()
    @StateObject private var appSettings = AppSettings()
    @State private var path = NavigationPath()
    @AppStorage("bestnotes.onboarding.seen.v1") private var onboardingSeen = false

    var body: some View {
        NavigationStack(path: $path) {
            LibraryView(store: store, path: $path)
                .navigationDestination(for: String.self) { notebookId in
                    NotebookView(store: store, notebookId: notebookId)
                }
        }
        .environmentObject(appSettings)
        .preferredColorScheme(appSettings.preferredScheme)
        .fullScreenCover(isPresented: Binding(get: { !onboardingSeen }, set: { onboardingSeen = !$0 })) {
            OnboardingView { onboardingSeen = true }
        }
        .alert("Almacenamiento lleno", isPresented: $store.saveFailed) {
            Button("Aceptar", role: .cancel) {}
        } message: {
            Text("No se pudo guardar. Guarda una copia y libera espacio; tus trazos siguen en la app.")
        }
    }
}

struct LibraryView: View {
    @ObservedObject var store: LibraryStore
    @Binding var path: NavigationPath
    @EnvironmentObject var appSettings: AppSettings
    @State private var query = ""
    @State private var showSettings = false
    @State private var showPdfImporter = false
    @State private var message: String? = nil
    @State private var folderFilter = "all"
    @State private var showNewFolder = false
    @State private var folderDraft = ""

    private let columns = [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)]

    private var folders: [FolderData] {
        store.library.folders.values.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
    }

    private var effectiveFolderFilter: String {
        if folderFilter == "all" || folderFilter == "none" || store.library.folders[folderFilter] != nil {
            return folderFilter
        }
        return "all"
    }

    private var notebooks: [NotebookData] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        let filter = effectiveFolderFilter
        return store.sortedNotebooks().filter { nb in
            let inFolder: Bool
            switch filter {
            case "all": inFolder = true
            case "none": inFolder = nb.folderId == nil
            default: inFolder = nb.folderId == filter
            }
            return inFolder && (q.isEmpty || nb.title.localizedCaseInsensitiveContains(q))
        }
    }

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            Color(hex: "#EFE8DA").ignoresSafeArea()
            VStack(spacing: 0) {
                header
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        HStack(spacing: 8) {
                            Image(systemName: "magnifyingglass")
                                .foregroundColor(Color(hex: "#6F6253"))
                            TextField("Buscar cuadernos", text: $query)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                            if !query.isEmpty {
                                Button {
                                    query = ""
                                } label: {
                                    Image(systemName: "xmark.circle.fill")
                                        .foregroundColor(Color(hex: "#6F6253"))
                                }
                            }
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 10)
                        .background(Color(hex: "#FFFDF9"))
                        .clipShape(RoundedRectangle(cornerRadius: 14))
                        .padding(.horizontal, 14)
                        .padding(.top, 12)

                        folderBar

                        Text("Empieza con una plantilla")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundColor(Color(hex: "#241C14"))
                            .padding(.horizontal, 18)

                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 10) {
                                ForEach(Templates.all.filter { $0.quickStart }) { template in
                                    Button {
                                        let nb = store.createNotebook(templateId: template.id)
                                        path.append(nb.id)
                                    } label: {
                                        VStack(alignment: .leading, spacing: 6) {
                                            RoundedRectangle(cornerRadius: 11)
                                                .fill(LinearGradient(colors: template.cover.gradientColors, startPoint: .topLeading, endPoint: .bottomTrailing))
                                                .frame(height: 56)
                                            Text(template.name)
                                                .font(.system(size: 14, weight: .bold))
                                                .foregroundColor(Color(hex: "#241C14"))
                                                .lineLimit(1)
                                            Text(template.tagline)
                                                .font(.system(size: 11))
                                                .foregroundColor(Color(hex: "#6F6253"))
                                                .lineLimit(2, reservesSpace: true)
                                        }
                                        .padding(12)
                                        .frame(width: 164, alignment: .leading)
                                        .background(Color(hex: "#FFFDF9"))
                                        .clipShape(RoundedRectangle(cornerRadius: 16))
                                        .shadow(color: .black.opacity(0.08), radius: 5, y: 2)
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                            .padding(.horizontal, 14)
                        }

                        Text("Mis cuadernos")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundColor(Color(hex: "#241C14"))
                            .padding(.horizontal, 18)

                        let list = notebooks
                        if list.isEmpty {
                            VStack(spacing: 8) {
                                Image(systemName: "book.closed")
                                    .font(.system(size: 40))
                                    .foregroundColor(.secondary)
                                Text(query.isEmpty ? "Aún no hay cuadernos" : "Sin resultados")
                                    .font(.headline)
                                Text(query.isEmpty ? "Toca una plantilla, el botón + o importa un PDF." : "Prueba con otro título.")
                                    .font(.subheadline)
                                    .foregroundColor(.secondary)
                                    .multilineTextAlignment(.center)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(36)
                        } else {
                            LazyVGrid(columns: columns, spacing: 16) {
                                ForEach(list) { nb in
                                    Button {
                                        store.openNotebook(nb.id)
                                        path.append(nb.id)
                                    } label: {
                                        notebookCard(nb)
                                    }
                                    .buttonStyle(.plain)
                                    .contextMenu {
                                        Button {
                                            store.toggleFavorite(nb.id)
                                        } label: {
                                            Label(nb.favorite ? "Quitar de favoritos" : "Añadir a favoritos", systemImage: nb.favorite ? "star.slash" : "star")
                                        }
                                        Button {
                                            if let copy = store.duplicateNotebook(nb.id) {
                                                path.append(copy.id)
                                            }
                                        } label: {
                                            Label("Duplicar", systemImage: "doc.on.doc")
                                        }
                                        Menu {
                                            Button {
                                                store.moveNotebook(nb.id, to: nil)
                                            } label: {
                                                Label(nb.folderId == nil ? "✓ Sin carpeta" : "Sin carpeta", systemImage: "folder")
                                            }
                                            ForEach(folders) { folder in
                                                Button {
                                                    store.moveNotebook(nb.id, to: folder.id)
                                                } label: {
                                                    Label(nb.folderId == folder.id ? "✓ \(folder.name)" : folder.name, systemImage: "folder")
                                                }
                                            }
                                        } label: {
                                            Label("Mover a carpeta", systemImage: "folder.badge.plus")
                                        }
                                        Button(role: .destructive) {
                                            store.deleteNotebook(nb.id)
                                        } label: {
                                            Label("Eliminar", systemImage: "trash")
                                        }
                                    }
                                }
                            }
                            .padding(.horizontal, 14)
                            .padding(.bottom, 90)
                        }
                    }
                }
            }

            Button {
                let nb = store.createNotebook(templateId: "blank")
                path.append(nb.id)
            } label: {
                Image(systemName: "plus")
                    .font(.system(size: 22, weight: .semibold))
                    .foregroundColor(.white)
                    .frame(width: 56, height: 56)
                    .background(Color(hex: "#2F6FED"))
                    .clipShape(Circle())
                    .shadow(color: .black.opacity(0.22), radius: 8, y: 4)
            }
            .accessibilityLabel(Text("Nuevo cuaderno"))
            .padding(20)
        }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(isPresented: $showSettings) {
            SettingsView(store: store)
                .environmentObject(appSettings)
        }
        .fileImporter(isPresented: $showPdfImporter, allowedContentTypes: [.pdf]) { result in
            handlePdfImport(result)
        }
        .alert("BestNotes", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) {
            Button("Aceptar", role: .cancel) { message = nil }
        } message: {
            Text(L(message ?? ""))
        }
    }

    private var folderBar: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                folderChip("Todos", id: "all")
                folderChip("Sin carpeta", id: "none")
                ForEach(folders) { folder in
                    folderChip(folder.name, id: folder.id)
                }
                Button {
                    folderDraft = ""
                    showNewFolder = true
                } label: {
                    Label("Carpeta", systemImage: "folder.badge.plus")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(Color(hex: "#6F6253"))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 7)
                        .background(Color(hex: "#FFFDF9"))
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                }
                if store.library.folders[effectiveFolderFilter] != nil {
                    Button(role: .destructive) {
                        store.deleteFolder(effectiveFolderFilter)
                        folderFilter = "all"
                    } label: {
                        Image(systemName: "trash")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(.red)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 7)
                            .background(Color(hex: "#FFFDF9"))
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                    }
                    .accessibilityLabel(Text("Eliminar carpeta"))
                }
            }
            .padding(.horizontal, 14)
        }
        .alert("Nueva carpeta", isPresented: $showNewFolder) {
            TextField("Nombre", text: $folderDraft)
            Button("Cancelar", role: .cancel) { folderDraft = "" }
            Button("Crear") {
                if let folder = store.createFolder(folderDraft) {
                    folderFilter = folder.id
                }
                folderDraft = ""
            }
        }
    }

    private func folderChip(_ title: String, id: String) -> some View {
        let selected = effectiveFolderFilter == id
        return Button {
            folderFilter = id
        } label: {
            HStack(spacing: 5) {
                Image(systemName: id == "all" ? "folder" : (id == "none" ? "tray" : "folder.fill"))
                    .font(.system(size: 11, weight: .semibold))
                Text(title)
                    .font(.system(size: 12, weight: .semibold))
                    .lineLimit(1)
            }
            .foregroundColor(selected ? .white : Color(hex: "#6F6253"))
            .padding(.horizontal, 10)
            .padding(.vertical, 7)
            .background(selected ? Color(hex: "#2F6FED") : Color(hex: "#FFFDF9"))
            .clipShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
    }

    private var header: some View {
        HStack(spacing: 10) {
            Image(systemName: "book")
                .font(.system(size: 22, weight: .semibold))
            VStack(alignment: .leading, spacing: 1) {
                Text("BestNotes")
                    .font(.system(size: 21, weight: .bold))
                Text(store.library.notebooks.count == 1 ? L("1 cuaderno") : Lf("%lld cuadernos", store.library.notebooks.count))
                    .font(.system(size: 12))
                    .opacity(0.78)
            }
            Spacer()
            Button {
                showPdfImporter = true
            } label: {
                Image(systemName: "doc.badge.plus")
                    .font(.system(size: 19, weight: .semibold))
                    .foregroundColor(.white)
                    .frame(width: 38, height: 38)
            }
            .accessibilityLabel(Text("Importar PDF"))
            Button {
                showSettings = true
            } label: {
                Image(systemName: "gearshape")
                    .font(.system(size: 19, weight: .semibold))
                    .foregroundColor(.white)
                    .frame(width: 38, height: 38)
            }
            .accessibilityLabel(Text("Ajustes"))
        }
        .foregroundColor(.white)
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(Color(hex: "#274F91").ignoresSafeArea(edges: .top))
    }

    private func notebookCard(_ nb: NotebookData) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            ZStack(alignment: .bottomLeading) {
                RoundedRectangle(cornerRadius: 14)
                    .fill(LinearGradient(colors: nb.cover.gradientColors, startPoint: .topLeading, endPoint: .bottomTrailing))
                    .aspectRatio(0.78, contentMode: .fit)
                VStack {
                    HStack {
                        Image(systemName: nb.favorite ? "star.fill" : "star")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundColor(nb.favorite ? Color(hex: "#FFD54F") : Color.white.opacity(0.85))
                            .padding(10)
                        Spacer()
                    }
                    Spacer()
                }
                Text(nb.title)
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(.white)
                    .lineLimit(2)
                    .padding(12)
            }
            .shadow(color: .black.opacity(0.16), radius: 5, y: 3)
            Text(nb.title)
                .font(.system(size: 13, weight: .semibold))
                .foregroundColor(Color(hex: "#241C14"))
                .lineLimit(1)
            Text((nb.pageIds.count == 1 ? L("1 página") : Lf("%lld páginas", nb.pageIds.count)) + (nb.folderId.flatMap { store.library.folders[$0]?.name }.map { " · \($0)" } ?? ""))
                .font(.system(size: 11))
                .foregroundColor(Color(hex: "#6F6253"))
                .lineLimit(1)
        }
    }

    private func handlePdfImport(_ result: Result<URL, Error>) {
        switch result {
        case .failure:
            message = "No se pudo abrir el archivo PDF."
        case .success(let url):
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            guard let data = try? Data(contentsOf: url) else {
                message = "No se pudo leer el PDF."
                return
            }
            let name = url.lastPathComponent
            guard let info = PDFStore.shared.importPDF(data: data, name: name) else {
                message = "El PDF no es válido o está cifrado."
                return
            }
            let nb = store.importPdfNotebook(pdfId: info.id, name: info.name, size: info.size, pageCount: info.pageCount)
            store.openNotebook(nb.id)
            path.append(nb.id)
        }
    }
}
