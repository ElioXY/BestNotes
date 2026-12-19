import SwiftUI
import UIKit
import Shared

/// Native SwiftUI paper + template text + images/stickers layer drawn under the PencilKit canvas.
struct PaperView: View {
    let page: PageData
    let pdfImage: UIImage?

    private var pageSize: CGSize {
        let base = CGSize(width: 1240, height: 1754)
        return page.orientation == "landscape" ? CGSize(width: base.height, height: base.width) : base
    }

    var body: some View {
        Canvas { context, size in
            let scale = size.width / pageSize.width
            context.scaleBy(x: scale, y: scale)
            let w = pageSize.width
            let h = pageSize.height
            let full = CGRect(x: 0, y: 0, width: w, height: h)

            if let pdfImage {
                context.draw(Image(uiImage: pdfImage), in: full)
            } else {
                let bg: Color
                switch page.background {
                case "ivory": bg = Color(hex: "#FBF7EE")
                case "yellow": bg = Color(hex: "#FFF6CC")
                case "green": bg = Color(hex: "#E8F4EA")
                case "dark": bg = Color(hex: "#1F2226")
                default: bg = .white
                }
                context.fill(Path(full), with: .color(bg))
                if page.kind != "pdf" {
                    let dark = page.background == "dark"
                    let lineColor = dark ? Color(hex: "#3D434C") : Color(hex: "#C9D9EE")
                    let marginColor = dark ? Color(hex: "#7A4A4A") : Color(hex: "#E57373")
                    let thin: CGFloat = 1.6

                    switch page.paper {
                    case "blank":
                        break
                    case "ruled", "narrow", "cornell":
                        let step: Double = page.paper == "narrow" ? 40 : 58
                        var y = 190.0
                        while y < Double(h) {
                            drawLine(&context, 0, y, Double(w), y, lineColor, thin)
                            y += step
                        }
                        if page.paper == "cornell" {
                            drawLine(&context, 92, 0, 92, Double(h), marginColor, 2)
                            drawLine(&context, 455, 230, 455, Double(h), lineColor, thin)
                        } else {
                            drawLine(&context, 86, 0, 86, Double(h), marginColor, 1.4)
                        }
                    case "grid", "graph":
                        let step: Double = page.paper == "graph" ? 36 : 58
                        var x = 0.0
                        while x < Double(w) {
                            drawLine(&context, x, 0, x, Double(h), lineColor, thin)
                            x += step
                        }
                        var y = 0.0
                        while y < Double(h) {
                            drawLine(&context, 0, y, Double(w), y, lineColor, thin)
                            y += step
                        }
                    case "dots":
                        var y = 60.0
                        while y < Double(h) {
                            var x = 60.0
                            while x < Double(w) {
                                context.fill(Path(ellipseIn: CGRect(x: x - 2.6, y: y - 2.6, width: 5.2, height: 5.2)), with: .color(lineColor))
                                x += 58
                            }
                            y += 58
                        }
                    case "music":
                        var top = 160.0
                        while top + 56 < Double(h) {
                            for i in 0..<5 {
                                let y = top + Double(i) * 14
                                drawLine(&context, 70, y, Double(w) - 70, y, lineColor, thin)
                            }
                            top += 170
                        }
                    default:
                        break
                    }
                }
            }

            // Vector strokes synced from Android (PencilKit strokes are drawn by the canvas above).
            for stroke in page.strokes where stroke.source != "ios" {
                guard !stroke.points.isEmpty else { continue }
                let color = Color(hex: stroke.color).opacity(max(0.05, min(1, stroke.opacity)))
                if stroke.points.count == 1 {
                    let p = stroke.points[0]
                    let r = max(1.0, stroke.width / 2)
                    context.fill(
                        Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2)),
                        with: .color(color)
                    )
                } else if let smooth = smoothPath(points: stroke.points) {
                    context.stroke(
                        smooth,
                        with: .color(color),
                        style: StrokeStyle(lineWidth: CGFloat(max(1.0, stroke.width)), lineCap: .round, lineJoin: .round)
                    )
                } else {
                    var path = Path()
                    path.move(to: CGPoint(x: stroke.points[0].x, y: stroke.points[0].y))
                    for point in stroke.points.dropFirst() {
                        path.addLine(to: CGPoint(x: point.x, y: point.y))
                    }
                    context.stroke(
                        path,
                        with: .color(color),
                        style: StrokeStyle(lineWidth: CGFloat(max(1.0, stroke.width)), lineCap: .round, lineJoin: .round)
                    )
                }
            }

            for item in page.images {
                if let ui = MediaUtils.image(fromDataUrl: item.src) {
                    let rect = CGRect(x: item.x, y: item.y, width: max(1, item.width), height: max(1, item.height))
                    context.draw(Image(uiImage: ui), in: rect)
                }
            }

            for item in page.texts {
                let font: Font
                switch item.font {
                case "hand":
                    font = .system(size: item.fontSize, weight: .semibold, design: .serif)
                case "serif":
                    font = .system(size: item.fontSize, design: .serif)
                case "mono":
                    font = .system(size: item.fontSize, design: .monospaced)
                default:
                    font = .system(size: item.fontSize)
                }
                let resolved = context.resolve(
                    Text(item.text)
                        .font(font)
                        .foregroundColor(Color(hex: item.color))
                )
                context.draw(resolved, at: CGPoint(x: item.x, y: item.y + item.fontSize * 0.05), anchor: .topLeading)
            }

            for sticker in page.stickers {
                let resolved = context.resolve(
                    Text(sticker.emoji).font(.system(size: sticker.size))
                )
                context.draw(resolved, at: CGPoint(x: sticker.x, y: sticker.y), anchor: .topLeading)
            }
        }
        .aspectRatio(pageSize.width / pageSize.height, contentMode: .fit)
        .clipped()
    }
}

private func drawLine(_ context: inout GraphicsContext, _ x1: Double, _ y1: Double, _ x2: Double, _ y2: Double, _ color: Color, _ width: CGFloat) {
    var path = Path()
    path.move(to: CGPoint(x: x1, y: y1))
    path.addLine(to: CGPoint(x: x2, y: y2))
    context.stroke(path, with: .color(color), lineWidth: width)
}

/// Smoothed path for Android strokes: uses the shared Kotlin Catmull-Rom → Bézier engine
/// so strokes look the same on both platforms and pass through every stored point.
private struct SmoothSegmentData: Decodable {
    let x0: Double
    let y0: Double
    let c1x: Double
    let c1y: Double
    let c2x: Double
    let c2y: Double
    let x1: Double
    let y1: Double
}

private func smoothPath(points: [StrokePointData]) -> Path? {
    guard points.count >= 2 else { return nil }
    struct PayloadPoint: Encodable {
        let x: Double
        let y: Double
    }
    guard let payload = try? JSONEncoder().encode(points.map { PayloadPoint(x: $0.x, y: $0.y) }),
          let json = String(data: payload, encoding: .utf8) else { return nil }
    let out = SharedBridge.shared.smoothPathJson(pointsJson: json)
    guard let data = out.data(using: .utf8),
          let segments = try? JSONDecoder().decode([SmoothSegmentData].self, from: data),
          let firstSegment = segments.first else { return nil }
    var path = Path()
    path.move(to: CGPoint(x: firstSegment.x0, y: firstSegment.y0))
    for seg in segments {
        path.addCurve(
            to: CGPoint(x: seg.x1, y: seg.y1),
            control1: CGPoint(x: seg.c1x, y: seg.c1y),
            control2: CGPoint(x: seg.c2x, y: seg.c2y)
        )
    }
    return path
}
