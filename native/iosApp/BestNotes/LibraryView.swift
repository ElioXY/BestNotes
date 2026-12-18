import SwiftUI

struct RootView: View {
    @StateObject private var store = LibraryStore()
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            LibraryView(store: store, path: $path)
                .navigationDestination(for: String.self) { notebookId in
                    NotebookView(store: store, notebookId: notebookId)
                }
        }
    }
}

struct LibraryView: View {
    @ObservedObject var store: LibraryStore
    @Binding var path: NavigationPath

    private let columns = [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)]

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            Color(hex: "#EFE8DA").ignoresSafeArea()
            VStack(spacing: 0) {
                header
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        Text("Empieza con una plantilla")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundStyle(Color(hex: "#241C14"))
                            .padding(.horizontal, 18)
                            .padding(.top, 16)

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
                                                .foregroundStyle(Color(hex: "#241C14"))
                                                .lineLimit(1)
                                            Text(template.tagline)
                                                .font(.system(size: 11))
                                                .foregroundStyle(Color(hex: "#6F6253"))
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
                            .foregroundStyle(Color(hex: "#241C14"))
                            .padding(.horizontal, 18)

                        let notebooks = store.sortedNotebooks()
                        if notebooks.isEmpty {
                            VStack(spacing: 8) {
                                Image(systemName: "book.closed")
                                    .font(.system(size: 40))
                                    .foregroundStyle(.secondary)
                                Text("Aún no hay cuadernos")
                                    .font(.headline)
                                Text("Toca una plantilla o el botón + para crear el primero.")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                                    .multilineTextAlignment(.center)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(36)
                        } else {
                            LazyVGrid(columns: columns, spacing: 16) {
                                ForEach(notebooks) { nb in
                                    Button {
                                        store.openNotebook(nb.id)
                                        path.append(nb.id)
                                    } label: {
                                        notebookCard(nb)
                                    }
                                    .buttonStyle(.plain)
                                    .contextMenu {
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
                    .foregroundStyle(.white)
                    .frame(width: 56, height: 56)
                    .background(Color(hex: "#2F6FED"))
                    .clipShape(Circle())
                    .shadow(color: .black.opacity(0.22), radius: 8, y: 4)
            }
            .accessibilityLabel("Nuevo cuaderno")
            .padding(20)
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private var header: some View {
        HStack(spacing: 10) {
            Image(systemName: "book")
                .font(.system(size: 22, weight: .semibold))
            VStack(alignment: .leading, spacing: 1) {
                Text("BestNotes")
                    .font(.system(size: 21, weight: .bold))
                Text("\(store.library.notebooks.count) \(store.library.notebooks.count == 1 ? "cuaderno" : "cuadernos")")
                    .font(.system(size: 12))
                    .opacity(0.78)
            }
            Spacer()
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 18)
        .padding(.vertical, 12)
        .background(Color(hex: "#274F91").ignoresSafeArea(edges: .top))
    }

    private func notebookCard(_ nb: NotebookData) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            ZStack(alignment: .bottomLeading) {
                RoundedRectangle(cornerRadius: 14)
                    .fill(LinearGradient(colors: nb.cover.gradientColors, startPoint: .topLeading, endPoint: .bottomTrailing))
                    .aspectRatio(0.78, contentMode: .fit)
                Text(nb.title)
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(.white)
                    .lineLimit(2)
                    .padding(12)
            }
            .shadow(color: .black.opacity(0.16), radius: 5, y: 3)
            Text(nb.title)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(Color(hex: "#241C14"))
                .lineLimit(1)
            Text("\(nb.pageIds.count) \(nb.pageIds.count == 1 ? "página" : "páginas")")
                .font(.system(size: 11))
                .foregroundStyle(Color(hex: "#6F6253"))
        }
    }
}
