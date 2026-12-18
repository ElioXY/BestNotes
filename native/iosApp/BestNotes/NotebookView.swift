import SwiftUI
import PencilKit

struct NotebookView: View {
    @ObservedObject var store: LibraryStore
    let notebookId: String
    @State private var pageIndex = 0
    @State private var showRename = false
    @State private var titleDraft = ""
    @State private var showPicker = false

    private var notebook: NotebookData? { store.library.notebooks[notebookId] }

    private var pages: [PageData] {
        (notebook?.pageIds ?? []).compactMap { store.library.pages[$0] }
    }

    var body: some View {
        ZStack {
            Color(hex: "#EFE8DA").ignoresSafeArea()
            VStack(spacing: 0) {
                if let page = pages.indices.contains(pageIndex) ? pages[pageIndex] : nil {
                    pageView(page)
                } else {
                    Text("Esta página no está disponible.")
                }
            }
        }
        .navigationTitle(notebook?.title ?? "Cuaderno")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.visible, for: .navigationBar)
        .toolbarBackground(Color(hex: "#274F91"), for: .navigationBar)
        .toolbarBackground(.visible, for: .navigationBar)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .toolbar {
            ToolbarItemGroup(placement: .navigationBarTrailing) {
                Button {
                    titleDraft = notebook?.title ?? ""
                    showRename = true
                } label: {
                    Image(systemName: "pencil")
                }
                Button {
                    if store.addPage(to: notebookId) != nil {
                        pageIndex = max(0, store.library.notebooks[notebookId]?.pageIds.count ?? 1) - 1
                    }
                } label: {
                    Image(systemName: "plus")
                }
                .accessibilityLabel("Añadir página")
            }
        }
        .alert("Renombrar cuaderno", isPresented: $showRename) {
            TextField("Título", text: $titleDraft)
            Button("Cancelar", role: .cancel) {}
            Button("Guardar") {
                store.renameNotebook(notebookId, title: titleDraft)
            }
        }
    }

    @ViewBuilder
    private func pageView(_ page: PageData) -> some View {
        let landscape = page.orientation == "landscape"
        let ratio: CGFloat = landscape ? 1754.0 / 1240.0 : 1240.0 / 1754.0

        HStack(spacing: 8) {
            Button {
                pageIndex = max(0, pageIndex - 1)
            } label: {
                Image(systemName: "chevron.left")
            }
            .disabled(pageIndex <= 0)
            Text("Página \(pageIndex + 1) de \(pages.count)")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(Color(hex: "#241C14"))
            Button {
                pageIndex = min(max(0, pages.count - 1), pageIndex + 1)
            } label: {
                Image(systemName: "chevron.right")
            }
            .disabled(pageIndex >= pages.count - 1)
        }
        .padding(.vertical, 8)

        ZStack {
            Color.white
            PaperView(page: page)
            PencilCanvasView(
                pageId: page.id,
                pencilData: page.pencilData,
                onChange: { encoded in
                    guard var current = store.library.pages[page.id] else { return }
                    current.pencilData = encoded
                    store.updatePage(current)
                }
            )
            .id(page.id)
        }
        .aspectRatio(ratio, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: 2))
        .shadow(color: .black.opacity(0.18), radius: 8, y: 4)
        .padding(10)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
