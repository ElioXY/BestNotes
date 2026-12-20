import SwiftUI

/// Actions that can be placed in the notebook top bar.
enum TopBarShortcut: String, CaseIterable, Identifiable {
    case rename
    case addPage
    case share
    case canvasToggle
    case search
    case ai
    case study
    case pages
    case image
    case camera
    case sticker
    case record
    case browser
    case youtube

    var id: String { rawValue }

    var title: String {
        switch self {
        case .rename: return "Renombrar cuaderno"
        case .addPage: return "Añadir página"
        case .share: return "Compartir"
        case .canvasToggle: return "Lienzo infinito"
        case .search: return "Buscar"
        case .ai: return "IA"
        case .study: return "Estudio"
        case .pages: return "Páginas"
        case .image: return "Imagen"
        case .camera: return "Cámara"
        case .sticker: return "Sticker"
        case .record: return "Grabar"
        case .browser: return "Navegador"
        case .youtube: return "YouTube"
        }
    }

    func icon(infiniteCanvas: Bool, recording: Bool) -> String {
        switch self {
        case .rename: return "pencil"
        case .addPage: return "plus"
        case .share: return "square.and.arrow.up"
        case .canvasToggle: return infiniteCanvas ? "doc.on.doc" : "arrow.up.left.and.arrow.down.right"
        case .search: return "magnifyingglass"
        case .ai: return "sparkles"
        case .study: return "timer"
        case .pages: return "doc.on.doc"
        case .image: return "photo"
        case .camera: return "camera"
        case .sticker: return "face.smiling"
        case .record: return recording ? "stop.fill" : "mic.fill"
        case .browser: return "globe"
        case .youtube: return "play.rectangle"
        }
    }

    static let maxCount = 5
    static let defaultRaw = "rename,addPage,share,canvasToggle"

    static func decode(_ raw: String) -> [TopBarShortcut] {
        raw.split(separator: ",").compactMap { TopBarShortcut(rawValue: String($0)) }
    }

    static func encode(_ list: [TopBarShortcut]) -> String {
        list.map { $0.rawValue }.joined(separator: ",")
    }
}

/// Editor for the top-bar shortcuts: pick up to five and reorder them.
struct TopBarShortcutsSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Binding var selection: [TopBarShortcut]

    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack {
                        Spacer(minLength: 0)
                        HStack(spacing: 16) {
                            if selection.isEmpty {
                                Text(L("Sin accesos"))
                                    .font(.system(size: 12, weight: .semibold))
                                    .foregroundColor(.white.opacity(0.75))
                            } else {
                                ForEach(selection) { item in
                                    Image(systemName: item.icon(infiniteCanvas: false, recording: false))
                                        .font(.system(size: 15, weight: .semibold))
                                        .foregroundColor(.white)
                                }
                            }
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 10)
                        .frame(minWidth: 120)
                        .background(Color(hex: "#274F91"))
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                        Spacer(minLength: 0)
                    }
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
                }

                Section {
                    if selection.isEmpty {
                        Text(L("La barra de arriba no tiene accesos. Añade alguno abajo."))
                            .font(.footnote)
                            .foregroundColor(.secondary)
                    } else {
                        ForEach(Array(selection.enumerated()), id: \.element.id) { index, item in
                            HStack(spacing: 6) {
                                Image(systemName: item.icon(infiniteCanvas: false, recording: false))
                                    .font(.system(size: 15, weight: .semibold))
                                    .foregroundColor(Color(hex: "#274F91"))
                                    .frame(width: 24)
                                Text(L(item.title))
                                    .font(.system(size: 14, weight: .medium))
                                Spacer(minLength: 4)
                                Button {
                                    move(index, by: -1)
                                } label: {
                                    Image(systemName: "chevron.up")
                                        .font(.system(size: 12, weight: .bold))
                                        .frame(width: 30, height: 30)
                                }
                                .buttonStyle(.borderless)
                                .disabled(index == 0)
                                .accessibilityLabel(Text(L("Subir")))
                                Button {
                                    move(index, by: 1)
                                } label: {
                                    Image(systemName: "chevron.down")
                                        .font(.system(size: 12, weight: .bold))
                                        .frame(width: 30, height: 30)
                                }
                                .buttonStyle(.borderless)
                                .disabled(index == selection.count - 1)
                                .accessibilityLabel(Text(L("Bajar")))
                                Button {
                                    selection.removeAll { $0 == item }
                                } label: {
                                    Image(systemName: "minus.circle.fill")
                                        .foregroundColor(Color(hex: "#D92D20"))
                                        .frame(width: 30, height: 30)
                                }
                                .buttonStyle(.borderless)
                                .accessibilityLabel(Text(L("Quitar") + " " + L(item.title)))
                            }
                        }
                    }
                } header: {
                    Text(L("En la barra de arriba"))
                } footer: {
                    Text(L("Elige hasta 5 accesos para la barra de arriba. Usa las flechas para ordenar."))
                }

                Section(L("Añadir a la barra")) {
                    let available = TopBarShortcut.allCases.filter { !selection.contains($0) }
                    if available.isEmpty {
                        Text(L("Máximo 5 accesos."))
                            .font(.footnote)
                            .foregroundColor(.secondary)
                    } else {
                        ForEach(available) { item in
                            Button {
                                guard selection.count < TopBarShortcut.maxCount else { return }
                                selection.append(item)
                            } label: {
                                HStack(spacing: 10) {
                                    Image(systemName: item.icon(infiniteCanvas: false, recording: false))
                                        .font(.system(size: 15, weight: .semibold))
                                        .foregroundColor(Color(hex: "#274F91"))
                                        .frame(width: 24)
                                    Text(L(item.title))
                                        .font(.system(size: 14, weight: .medium))
                                        .foregroundColor(Color(hex: "#241C14"))
                                    Spacer()
                                    Image(systemName: "plus.circle.fill")
                                        .foregroundColor(selection.count < TopBarShortcut.maxCount ? Color(hex: "#2F6FED") : Color.gray.opacity(0.45))
                                }
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .disabled(selection.count >= TopBarShortcut.maxCount)
                        }
                    }
                }
            }
            .navigationTitle(L("Personalizar barra superior"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button(L("Listo")) { dismiss() }
                }
            }
        }
    }

    private func move(_ index: Int, by delta: Int) {
        let target = index + delta
        guard selection.indices.contains(index), selection.indices.contains(target) else { return }
        selection.swapAt(index, target)
    }
}
