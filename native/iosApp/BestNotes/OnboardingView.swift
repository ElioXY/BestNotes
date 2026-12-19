import SwiftUI

/// Short first-run tutorial (three cards). No form, no account. Follows the system language (ES/EN).
struct OnboardingView: View {
    let onDone: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var step = 0

    private var english: Bool { Locale.current.language.languageCode?.identifier == "en" }

    private var slides: [(title: String, body: String)] {
        if english {
            return [
                ("Finger or pencil", "Write with your finger from day one. If you have a pencil, you get more precision, pressure and tilt."),
                ("Notebooks, PDF and infinite canvas", "Create notebooks from templates, annotate PDFs or switch to the infinite canvas to place ideas anywhere."),
                ("Saved by itself", "Your strokes live on the device. The cloud is optional and no account is needed to start."),
            ]
        }
        return [
            ("Dedo o lápiz", "Escribe con el dedo desde el primer día. Si tienes lápiz, tendrás más precisión, presión e inclinación."),
            ("Cuadernos, PDF y lienzo infinito", "Crea cuadernos con plantillas, anota PDF o cambia a lienzo infinito para colocar ideas en cualquier sitio."),
            ("Se guarda solo", "Tus trazos viven en el dispositivo. La nube es opcional y no hace falta cuenta para empezar."),
        ]
    }

    var body: some View {
        ZStack {
            Color(hex: "#EFE8DA").ignoresSafeArea()
            VStack(alignment: .leading, spacing: 16) {
                Text(english ? "Write your way" : "Escribe como quieras")
                    .font(.title2.bold())
                    .foregroundColor(Color(hex: "#241C14"))
                HStack(spacing: 6) {
                    ForEach(slides.indices, id: \.self) { index in
                        Circle()
                            .fill(index == step ? Color(hex: "#2F6FED") : Color.black.opacity(0.18))
                            .frame(width: 8, height: 8)
                    }
                }
                .accessibilityHidden(true)
                Text(slides[step].title)
                    .font(.headline)
                    .foregroundColor(Color(hex: "#241C14"))
                Text(slides[step].body)
                    .font(.body)
                    .foregroundColor(Color(hex: "#5B5045"))
                Spacer()
                HStack {
                    Button(english ? "Skip" : "Saltar") { onDone() }
                        .foregroundColor(Color(hex: "#274F91"))
                    Spacer()
                    Button {
                        if step < slides.count - 1 {
                            if reduceMotion {
                                step += 1
                            } else {
                                withAnimation { step += 1 }
                            }
                        } else {
                            onDone()
                        }
                    } label: {
                        Text(
                            step < slides.count - 1
                                ? (english ? "Next" : "Siguiente")
                                : (english ? "Start writing" : "Empezar a escribir")
                        )
                        .fontWeight(.semibold)
                        .padding(.horizontal, 18)
                        .padding(.vertical, 10)
                        .background(Color(hex: "#2F6FED"))
                        .foregroundColor(.white)
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                }
            }
            .padding(28)
            .frame(maxWidth: 560)
        }
        .accessibilityElement(children: .contain)
    }
}
