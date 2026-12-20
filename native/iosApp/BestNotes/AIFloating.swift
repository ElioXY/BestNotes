import SwiftUI
import Combine

/// Keeps the AI conversation alive while the student moves between the sheet and the floating window.
final class AIAssistantController: ObservableObject {
    @Published var prompt = ""
    @Published var answer = ""
    @Published var busy = false
    @Published var error: String? = nil
    @Published var floating = false

    func run(_ work: @escaping () async throws -> String) {
        guard !busy else { return }
        busy = true
        error = nil
        Task { @MainActor in
            do {
                let reply = try await work()
                let clean = reply.trimmingCharacters(in: .whitespacesAndNewlines)
                answer = clean.isEmpty ? "(Sin respuesta)" : clean
            } catch {
                self.error = error.localizedDescription
            }
            busy = false
        }
    }

    func clear() {
        prompt = ""
        answer = ""
        error = nil
    }
}

/// Shared AI controls used by the sheet and by the floating window.
struct AIInteractionView: View {
    @EnvironmentObject var appSettings: AppSettings
    @ObservedObject var ai: AIAssistantController
    let pageText: String
    let onInsert: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("\(AIClient.label(appSettings.settings.ai.provider)) · \(appSettings.settings.ai.model)" + (appSettings.settings.ai.apiKey.isEmpty && appSettings.settings.ai.provider != "custom" ? " · " + L("falta API key (Ajustes → IA)") : ""))
                .font(.footnote)
                .foregroundColor(.secondary)

            TextField("Pregunta o instrucción", text: $ai.prompt, axis: .vertical)
                .lineLimit(2...4)
                .textFieldStyle(.roundedBorder)

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    quickButton("Resumir") {
                        ai.run { try await AIClient.summarize(ai: appSettings.settings.ai, text: pageText) }
                    }
                    quickButton("Corregir") {
                        ai.run { try await AIClient.edit(ai: appSettings.settings.ai, text: pageText) }
                    }
                    quickButton("Traducir a inglés") {
                        ai.run { try await AIClient.translate(ai: appSettings.settings.ai, text: pageText, language: "inglés") }
                    }
                    quickButton("Preguntar") {
                        let question = ai.prompt.trimmingCharacters(in: .whitespacesAndNewlines)
                        if question.isEmpty {
                            ai.error = "Escribe una pregunta"
                        } else {
                            ai.run { try await AIClient.ask(ai: appSettings.settings.ai, question: question, context: pageText) }
                        }
                    }
                }
            }

            if pageText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                Text("Esta página no tiene texto; la IA puede responder preguntas generales igualmente.")
                    .font(.footnote)
                    .foregroundColor(.secondary)
            }

            if ai.busy {
                ProgressView("Pensando…")
            }

            if let error = ai.error {
                Text(L(error))
                    .font(.footnote)
                    .foregroundColor(.red)
            }

            if !ai.answer.isEmpty {
                ScrollView {
                    Text(ai.answer)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .background(Color(hex: "#F1E9DA"))
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .textSelection(.enabled)
                }
                .frame(maxHeight: 260)

                HStack {
                    Button(L("Limpiar")) { ai.clear() }
                        .buttonStyle(.bordered)
                    Spacer()
                    Button(L("Insertar en la página")) {
                        onInsert(ai.answer)
                    }
                    .buttonStyle(.borderedProminent)
                }
            }
        }
    }

    private func quickButton(_ label: String, action: @escaping () -> Void) -> some View {
        Button(L(label), action: action)
            .font(.system(size: 13, weight: .semibold))
            .buttonStyle(.bordered)
            .disabled(ai.busy)
    }
}

struct AIAssistantSheet: View {
    @EnvironmentObject var appSettings: AppSettings
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var ai: AIAssistantController
    let pageText: String
    let onInsert: (String) -> Void
    let onOpenFloating: () -> Void

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Button {
                        onOpenFloating()
                    } label: {
                        Label(L("Abrir en flotante"), systemImage: "pip")
                            .font(.system(size: 13, weight: .semibold))
                    }
                    .buttonStyle(.bordered)
                    Text(L("La ventana flotante sigue abierta mientras escribes."))
                        .font(.footnote)
                        .foregroundColor(.secondary)
                    AIInteractionView(
                        ai: ai,
                        pageText: pageText,
                        onInsert: { text in
                            onInsert(text)
                            dismiss()
                        }
                    )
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
}

/// Draggable floating AI assistant that stays over the page while the student writes.
struct AIFloatingView: View {
    @ObservedObject var ai: AIAssistantController
    let pageText: String
    let onInsert: (String) -> Void
    let onClose: () -> Void

    @State private var offset: CGSize = .zero
    @State private var dragStart: CGSize? = nil

    var body: some View {
        GeometryReader { geo in
            let width = min(340, max(260, geo.size.width - 16))
            let height = min(460, max(260, geo.size.height - 60))
            let baseX = geo.size.width - width / 2 - 8
            let baseY: CGFloat = 86 + height / 2
            let minOffsetX = -(geo.size.width - width - 16)
            let maxOffsetY = max(0, geo.size.height - height - 84)
            let minOffsetY: CGFloat = -30
            let x = min(geo.size.width - width / 2 - 6, max(width / 2 + 6, baseX + offset.width))
            let y = min(geo.size.height - height / 2 - 6, max(height / 2 + 6, baseY + offset.height))
            VStack(spacing: 0) {
                HStack(spacing: 6) {
                    Image(systemName: "line.3.horizontal")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(.white.opacity(0.8))
                    Image(systemName: "sparkles")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(.white)
                    Text(L("Asistente IA"))
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundColor(.white)
                        .lineLimit(1)
                    Spacer()
                    Button(action: onClose) {
                        Image(systemName: "xmark")
                            .font(.system(size: 12, weight: .bold))
                            .foregroundColor(.white)
                            .frame(width: 30, height: 30)
                    }
                    .accessibilityLabel(Text(L("Cerrar")))
                }
                .padding(.leading, 10)
                .padding(.trailing, 4)
                .padding(.vertical, 4)
                .background(Color(hex: "#274F91"))
                .contentShape(Rectangle())
                .gesture(
                    DragGesture(minimumDistance: 1)
                        .onChanged { value in
                            let start = dragStart ?? offset
                            if dragStart == nil { dragStart = start }
                            offset = CGSize(
                                width: min(0, max(minOffsetX, start.width + value.translation.width)),
                                height: min(maxOffsetY, max(minOffsetY, start.height + value.translation.height))
                            )
                        }
                        .onEnded { _ in dragStart = nil }
                )
                ScrollView {
                    AIInteractionView(ai: ai, pageText: pageText, onInsert: onInsert)
                        .padding(12)
                }
                .background(Color(hex: "#FFFDF9"))
            }
            .frame(width: width, height: height)
            .background(Color.white)
            .clipShape(RoundedRectangle(cornerRadius: 16))
            .shadow(color: .black.opacity(0.28), radius: 12, y: 5)
            .position(x: x, y: y)
        }
        .ignoresSafeArea(.keyboard)
    }
}
