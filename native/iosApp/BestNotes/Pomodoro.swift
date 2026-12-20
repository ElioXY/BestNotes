import SwiftUI
import UIKit

/// Pomodoro timer shared by the study sheet and the floating mini timer. The state lives
/// in the notebook so the countdown keeps running while the student writes.
final class PomodoroController: ObservableObject {
    static let presets = [5, 15, 25, 45, 60]
    static let minMinutes = 5
    static let maxMinutes = 180
    static let stepMinutes = 5
    private static let defaultsKey = "bestnotes.pomodoro.minutes"

    @Published var minutes: Int
    @Published var secondsLeft: Int
    @Published var running = false
    @Published var visible = false
    @Published var finished = false

    private var timer: Timer?
    private var endDate: Date?

    init() {
        let stored = UserDefaults.standard.integer(forKey: Self.defaultsKey)
        let initial = stored == 0 ? 25 : stored
        let clamped = min(max(initial, Self.minMinutes), Self.maxMinutes)
        minutes = clamped
        secondsLeft = clamped * 60
    }

    deinit {
        timer?.invalidate()
    }

    var clock: String {
        String(format: "%02d:%02d", secondsLeft / 60, secondsLeft % 60)
    }

    var progress: Double {
        let total = Double(minutes * 60)
        guard total > 0 else { return 0 }
        return min(1, max(0, Double(secondsLeft) / total))
    }

    /// Changes the focus duration; the countdown resets when the timer is not running.
    func setMinutes(_ value: Int) {
        let clamped = min(max(value, Self.minMinutes), Self.maxMinutes)
        minutes = clamped
        UserDefaults.standard.set(clamped, forKey: Self.defaultsKey)
        if !running {
            secondsLeft = clamped * 60
            finished = false
        }
    }

    func toggle() {
        if running { pause() } else { start() }
    }

    func start() {
        if secondsLeft <= 0 { secondsLeft = minutes * 60 }
        finished = false
        running = true
        visible = true
        endDate = Date().addingTimeInterval(TimeInterval(secondsLeft))
        timer?.invalidate()
        let t = Timer(timeInterval: 0.25, repeats: true) { [weak self] _ in self?.tick() }
        RunLoop.main.add(t, forMode: .common)
        timer = t
    }

    func pause() {
        running = false
        timer?.invalidate()
        timer = nil
        endDate = nil
    }

    func reset() {
        pause()
        secondsLeft = minutes * 60
        finished = false
    }

    /// Closing the floating timer pauses the countdown and keeps the remaining time.
    func closeFloating() {
        if running { pause() }
        visible = false
    }

    private func tick() {
        guard running, let endDate else { return }
        let remaining = max(0, Int(ceil(endDate.timeIntervalSinceNow)))
        if remaining != secondsLeft { secondsLeft = remaining }
        if remaining <= 0 {
            running = false
            finished = true
            timer?.invalidate()
            timer = nil
            self.endDate = nil
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
    }
}

/// Small draggable timer that stays over the page while the student writes.
struct FloatingPomodoroView: View {
    @ObservedObject var controller: PomodoroController
    @State private var offset: CGSize = .zero
    @State private var dragStart: CGSize? = nil

    var body: some View {
        GeometryReader { geo in
            let width: CGFloat = 212
            let height: CGFloat = 82
            let baseX = geo.size.width - width / 2 - 10
            let baseTop: CGFloat = 108
            let baseY = baseTop + height / 2
            let minOffsetX = -(geo.size.width - width - 20)
            let maxOffsetY = max(0, geo.size.height - height - 16 - baseTop)
            let minOffsetY: CGFloat = -44
            let x = min(geo.size.width - width / 2 - 6, max(width / 2 + 6, baseX + offset.width))
            let y = min(geo.size.height - height / 2 - 6, max(height / 2 + 6, baseY + offset.height))
            VStack(spacing: 4) {
                HStack(spacing: 5) {
                    Image(systemName: "timer")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(controller.finished ? Color(hex: "#D92D20") : Color(hex: "#274F91"))
                    Text(L(controller.finished ? "¡Tiempo!" : "Pomodoro"))
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(controller.finished ? Color(hex: "#D92D20") : Color(hex: "#274F91"))
                        .lineLimit(1)
                    Spacer(minLength: 0)
                    Button {
                        controller.closeFloating()
                    } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(Color(hex: "#6F6253"))
                            .frame(width: 24, height: 24)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text(L("Cerrar Pomodoro")))
                }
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
                HStack(spacing: 8) {
                    Text(controller.clock)
                        .font(.system(size: 23, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundColor(Color(hex: "#241C14"))
                    Spacer(minLength: 0)
                    Button {
                        controller.reset()
                    } label: {
                        Image(systemName: "arrow.counterclockwise")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundColor(Color(hex: "#274F91"))
                            .frame(width: 28, height: 28)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text(L("Reiniciar")))
                    Button {
                        controller.toggle()
                    } label: {
                        Image(systemName: controller.running ? "pause.fill" : "play.fill")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundColor(.white)
                            .frame(width: 32, height: 32)
                            .background(Color(hex: "#2F6FED"))
                            .clipShape(Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text(L(controller.running ? "Pausar" : "Iniciar")))
                }
                GeometryReader { bar in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color(hex: "#E5DBC8"))
                        Capsule()
                            .fill(Color(hex: "#2F6FED"))
                            .frame(width: max(0, min(bar.size.width, bar.size.width * CGFloat(controller.progress))))
                    }
                }
                .frame(height: 3)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 7)
            .frame(width: width, height: height)
            .background(Color(hex: "#FFFDF9"))
            .clipShape(RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color(hex: "#2F6FED").opacity(0.35), lineWidth: 1))
            .shadow(color: .black.opacity(0.22), radius: 10, y: 4)
            .position(x: x, y: y)
        }
        .ignoresSafeArea(.keyboard)
    }
}
