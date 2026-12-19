import Foundation
import PencilKit
import UIKit
import Shared

/// Converts between PencilKit drawings and the shared vector stroke format.
/// PencilKit strokes become `StrokeData` with `source = "ios"` so Android shows them;
/// Android strokes stay in `page.strokes` and are rendered by `PaperView`.
enum PencilInkConverter {
    static func strokes(from drawing: PKDrawing, canvasSize: CGSize, pageWidth: Double, pageHeight: Double) -> [StrokeData] {
        guard canvasSize.width > 1, canvasSize.height > 1 else { return [] }
        let sx = pageWidth / Double(canvasSize.width)
        let sy = pageHeight / Double(canvasSize.height)
        var result: [StrokeData] = []

        for stroke in drawing.strokes {
            let controls = Array(stroke.path)
            guard !controls.isEmpty else { continue }
            let step = max(1, controls.count / 400)
            var points: [StrokePointData] = []
            var widthSum = 0.0
            var samples = 0
            var index = 0
            while index < controls.count {
                let point = controls[index]
                let location = point.location.applying(stroke.transform)
                let force = Double(point.force)
                // PencilKit altitude is measured from the tablet surface; the shared model stores
                // the tilt from the surface normal, in radians, plus the sample time offset in ms.
                let altitude = Double(point.altitude)
                let tilt = max(0.0, min(Double.pi / 2, Double.pi / 2 - altitude))
                let timeMs = Int64((point.timeOffset * 1000.0).rounded())
                points.append(
                    StrokePointData(
                        x: Double(location.x) * sx,
                        y: Double(location.y) * sy,
                        p: force > 0.01 ? min(1, max(0, force)) : 0.6,
                        tilt: tilt,
                        t: timeMs
                    )
                )
                widthSum += max(1, Double(point.size.width)) * sx
                samples += 1
                index += step
            }
            guard !points.isEmpty else { continue }
            let averageWidth = widthSum / Double(max(1, samples))
            let isMarker = stroke.ink.inkType == .marker
            let rgba = stroke.ink.color.rgba()
            let penWidth = max(1.2, min(80, averageWidth))
            let width = isMarker ? max(14, penWidth * 2.4) : penWidth
            let opacity = isMarker ? 0.38 : Double(min(1, max(0.15, rgba.a)))

            result.append(
                StrokeData(
                    id: UUID().uuidString.lowercased(),
                    tool: isMarker ? "highlighter" : "pen",
                    color: stroke.ink.color.hexString,
                    width: width,
                    opacity: opacity,
                    points: points,
                    pressureSensitivity: isMarker ? nil : 0.8,
                    lineStyle: "solid",
                    source: "ios"
                )
            )
        }
        return result
    }

    /// Parses the JSON produced by the shared Kotlin shape recognizer.
    static func parseRecognizedShape(_ json: String) -> (kind: String, points: [CGPoint])? {
        struct Payload: Decodable {
            struct P: Decodable { let x: Double; let y: Double }
            let kind: String
            let points: [P]
        }
        guard let data = json.data(using: .utf8),
              let payload = try? JSONDecoder().decode(Payload.self, from: data) else { return nil }
        return (payload.kind, payload.points.map { CGPoint(x: $0.x, y: $0.y) })
    }
}

private extension UIColor {
    func rgba() -> (r: CGFloat, g: CGFloat, b: CGFloat, a: CGFloat) {
        var r: CGFloat = 0
        var g: CGFloat = 0
        var b: CGFloat = 0
        var a: CGFloat = 1
        if getRed(&r, green: &g, blue: &b, alpha: &a) {
            return (r, g, b, a)
        }
        var white: CGFloat = 0
        if getWhite(&white, alpha: &a) {
            return (white, white, white, a)
        }
        return (0, 0, 0, a)
    }

    var hexString: String {
        let c = rgba()
        return String(
            format: "#%02X%02X%02X",
            Int(max(0, min(1, c.r)) * 255),
            Int(max(0, min(1, c.g)) * 255),
            Int(max(0, min(1, c.b)) * 255)
        )
    }
}

private extension UIColor {
    var hex: String { hexString }
}
