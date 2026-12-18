import SwiftUI

/// Native SwiftUI paper + template text layer drawn under the PencilKit canvas.
struct PaperView: View {
    let page: PageData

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
            let bg: Color
            switch page.background {
            case "ivory": bg = Color(hex: "#FBF7EE")
            case "yellow": bg = Color(hex: "#FFF6CC")
            case "green": bg = Color(hex: "#E8F4EA")
            case "dark": bg = Color(hex: "#1F2226")
            default: bg = .white
            }
            context.fill(Path(CGRect(x: 0, y: 0, width: w, height: h)), with: .color(bg))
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
                while y < h {
                    drawLine(&context, 0, y, w, y, lineColor, thin)
                    y += step
                }
                if page.paper == "cornell" {
                    drawLine(&context, 92, 0, 92, h, marginColor, 2)
                    drawLine(&context, 455, 230, 455, h, lineColor, thin)
                } else {
                    drawLine(&context, 86, 0, 86, h, marginColor, 1.4)
                }
            case "grid", "graph":
                let step: Double = page.paper == "graph" ? 36 : 58
                var x = 0.0
                while x < w {
                    drawLine(&context, x, 0, x, h, lineColor, thin)
                    x += step
                }
                var y = 0.0
                while y < h {
                    drawLine(&context, 0, y, w, y, lineColor, thin)
                    y += step
                }
            case "dots":
                var y = 60.0
                while y < h {
                    var x = 60.0
                    while x < w {
                        context.fill(Path(ellipseIn: CGRect(x: x - 2.6, y: y - 2.6, width: 5.2, height: 5.2)), with: .color(lineColor))
                        x += 58
                    }
                    y += 58
                }
            case "music":
                var top = 160.0
                while top + 56 < h {
                    for i in 0..<5 {
                        let y = top + Double(i) * 14
                        drawLine(&context, 70, y, w - 70, y, lineColor, thin)
                    }
                    top += 170
                }
            default:
                break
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
                        .foregroundStyle(Color(hex: item.color))
                )
                context.draw(resolved, at: CGPoint(x: item.x, y: item.y + item.fontSize * 0.8), anchor: .topLeading)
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
