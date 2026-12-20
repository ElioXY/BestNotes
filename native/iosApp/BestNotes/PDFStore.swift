import Foundation
import UIKit
import PDFKit
import PencilKit
import Shared

/// Stores imported PDF blobs and renders / exports notebook pages with UIKit + PDFKit.
final class PDFStore {
    static let shared = PDFStore()
    private let dir: URL

    init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        dir = base.appendingPathComponent("BestNotes/pdfs", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }

    func url(for id: String) -> URL {
        dir.appendingPathComponent("\(id).pdf")
    }

    func has(_ id: String) -> Bool {
        FileManager.default.fileExists(atPath: url(for: id).path)
    }

    func data(for id: String) -> Data? {
        try? Data(contentsOf: url(for: id))
    }

    func save(data: Data, id: String) -> Bool {
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try data.write(to: url(for: id), options: .atomic)
            return true
        } catch {
            return false
        }
    }

    func pageCount(_ id: String) -> Int {
        guard let doc = PDFDocument(url: url(for: id)) else { return 0 }
        return doc.pageCount
    }

    func render(_ id: String, page index: Int, maxWidth: CGFloat = 1600) -> UIImage? {
        guard let doc = PDFDocument(url: url(for: id)), index >= 0, index < doc.pageCount, let page = doc.page(at: index) else { return nil }
        let bounds = page.bounds(for: .mediaBox)
        guard bounds.width > 1, bounds.height > 1 else { return nil }
        let width = max(200, maxWidth)
        let height = width * bounds.height / bounds.width
        return page.thumbnail(of: CGSize(width: width, height: height), for: .mediaBox)
    }

    /// Saves an imported PDF file and returns its metadata.
    func importPDF(data: Data, name: String) -> (id: String, name: String, size: Int64, pageCount: Int)? {
        let id = UUID().uuidString.lowercased()
        guard save(data: data, id: id) else { return nil }
        let count = pageCount(id)
        guard count > 0 else {
            try? FileManager.default.removeItem(at: url(for: id))
            return nil
        }
        return (id, name, Int64(data.count), count)
    }

    // MARK: - Page rendering for export

    func renderPageImage(_ page: PageData, maxWidth: CGFloat = 1240) -> UIImage {
        let landscape = page.orientation == "landscape"
        let logical = CGSize(width: landscape ? 1754 : 1240, height: landscape ? 1240 : 1754)
        let format = UIGraphicsImageRendererFormat()
        format.scale = maxWidth / logical.width
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: logical, format: format)
        return renderer.image { ctx in
            let cg = ctx.cgContext
            let full = CGRect(origin: .zero, size: logical)
            let background = backgroundColor(page.background)
            cg.setFillColor(background.cgColor)
            cg.fill(full)

            if page.kind == "pdf", let pdfId = page.pdfId, let pdfImage = self.render(pdfId, page: page.pdfPage ?? 0, maxWidth: maxWidth) {
                pdfImage.draw(in: full)
            } else if page.kind != "pdf" {
                drawPaperLines(page: page, size: logical, cg: cg)
                if page.kind == "text", let typed = page.typed, !typed.isEmpty {
                    let para = NSMutableParagraphStyle()
                    para.lineSpacing = 12
                    let attrs: [NSAttributedString.Key: Any] = [
                        .font: UIFont.systemFont(ofSize: 36),
                        .foregroundColor: UIColor(hex: "#241C14"),
                        .paragraphStyle: para,
                    ]
                    let rect = CGRect(x: 136, y: 150, width: logical.width - 272, height: logical.height - 300)
                    (typed as NSString).draw(with: rect, options: [.usesLineFragmentOrigin, .usesFontLeading], attributes: attrs, context: nil)
                }
            }

            // Strokes created in Android (PencilKit ink is rendered from pencilData below).
            for stroke in page.strokes where stroke.source != "ios" {
                guard !stroke.points.isEmpty else { continue }
                let color = UIColor(hex: stroke.color).withAlphaComponent(CGFloat(max(0.05, min(1, stroke.opacity))))
                if stroke.points.count == 1 {
                    let p = stroke.points[0]
                    let r = max(1.0, stroke.width / 2)
                    color.setFill()
                    cg.fillEllipse(in: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2))
                } else {
                    let path = UIBezierPath()
                    path.move(to: CGPoint(x: stroke.points[0].x, y: stroke.points[0].y))
                    for point in stroke.points.dropFirst() {
                        path.addLine(to: CGPoint(x: point.x, y: point.y))
                    }
                    path.lineWidth = CGFloat(max(1.0, stroke.width))
                    path.lineCapStyle = .round
                    path.lineJoinStyle = .round
                    color.setStroke()
                    path.stroke()
                }
            }

            for image in page.images {
                if let ui = MediaUtils.image(fromDataUrl: image.src) {
                    ui.draw(in: CGRect(x: image.x, y: image.y, width: max(1, image.width), height: max(1, image.height)))
                }
            }

            for item in page.texts {
                drawTextItem(item)
            }

            for sticker in page.stickers {
                let attrs: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: CGFloat(sticker.size))]
                (sticker.emoji as NSString).draw(at: CGPoint(x: sticker.x, y: sticker.y), withAttributes: attrs)
            }

            if let encoded = page.pencilData, let data = Data(base64Encoded: encoded), let drawing = try? PKDrawing(data: data) {
                let w = max(1, page.pencilWidth ?? Double(logical.width))
                let h = max(1, page.pencilHeight ?? Double(logical.height))
                let scale = logical.width / CGFloat(w)
                let rendered = drawing.image(from: CGRect(x: 0, y: 0, width: w, height: h), scale: scale)
                rendered.draw(in: full)
            }
        }
    }

    private func backgroundColor(_ name: String) -> UIColor {
        switch name {
        case "ivory": return UIColor(red: 0.984, green: 0.969, blue: 0.933, alpha: 1)
        case "yellow": return UIColor(red: 1.0, green: 0.965, blue: 0.80, alpha: 1)
        case "green": return UIColor(red: 0.91, green: 0.957, blue: 0.918, alpha: 1)
        case "dark": return UIColor(red: 0.122, green: 0.133, blue: 0.149, alpha: 1)
        default: return .white
        }
    }

    private func drawPaperLines(page: PageData, size: CGSize, cg: CGContext) {
        let w = size.width
        let h = size.height
        let dark = page.background == "dark"
        let line = dark ? UIColor(red: 0.24, green: 0.26, blue: 0.30, alpha: 1) : UIColor(red: 0.79, green: 0.85, blue: 0.93, alpha: 1)
        let margin = dark ? UIColor(red: 0.48, green: 0.29, blue: 0.29, alpha: 1) : UIColor(red: 0.90, green: 0.45, blue: 0.45, alpha: 1)
        cg.setStrokeColor(line.cgColor)
        cg.setLineWidth(1.6)

        func stroke(_ x1: CGFloat, _ y1: CGFloat, _ x2: CGFloat, _ y2: CGFloat, _ color: UIColor, _ width: CGFloat) {
            cg.setStrokeColor(color.cgColor)
            cg.setLineWidth(width)
            cg.move(to: CGPoint(x: x1, y: y1))
            cg.addLine(to: CGPoint(x: x2, y: y2))
            cg.strokePath()
        }

        switch page.paper {
        case "blank":
            break
        case "ruled", "narrow", "cornell":
            let step: CGFloat = page.paper == "narrow" ? 40 : 58
            var y: CGFloat = 190
            while y < h {
                stroke(0, y, w, y, line, 1.6)
                y += step
            }
            if page.paper == "cornell" {
                stroke(92, 0, 92, h, margin, 2)
                stroke(455, 230, 455, h, line, 1.6)
            } else {
                stroke(86, 0, 86, h, margin, 1.4)
            }
        case "grid", "graph":
            let step: CGFloat = page.paper == "graph" ? 36 : 58
            var x: CGFloat = 0
            while x < w {
                stroke(x, 0, x, h, line, 1.6)
                x += step
            }
            var y: CGFloat = 0
            while y < h {
                stroke(0, y, w, y, line, 1.6)
                y += step
            }
        case "dots":
            cg.setFillColor(line.cgColor)
            var y: CGFloat = 60
            while y < h {
                var x: CGFloat = 60
                while x < w {
                    cg.fillEllipse(in: CGRect(x: x - 2.6, y: y - 2.6, width: 5.2, height: 5.2))
                    x += 58
                }
                y += 58
            }
        case "music":
            var top: CGFloat = 160
            while top + 56 < h {
                for i in 0..<5 {
                    let y = top + CGFloat(i) * 14
                    stroke(70, y, w - 70, y, line, 1.6)
                }
                top += 170
            }
        default:
            break
        }
    }

    private func drawTextItem(_ item: TextItemData) {
        let color = UIColor(hex: item.color)
        let base: UIFont
        switch item.font {
        case "mono":
            base = UIFont.monospacedSystemFont(ofSize: CGFloat(item.fontSize), weight: .regular)
        case "serif":
            base = UIFont(name: "TimesNewRomanPSMT", size: CGFloat(item.fontSize)) ?? UIFont.systemFont(ofSize: CGFloat(item.fontSize))
        case "hand":
            base = UIFont(name: "TimesNewRomanPS-BoldItalicMT", size: CGFloat(item.fontSize)) ?? UIFont.systemFont(ofSize: CGFloat(item.fontSize), weight: .semibold)
        default:
            base = UIFont.systemFont(ofSize: CGFloat(item.fontSize))
        }
        var font = base
        if item.bold == true {
            font = UIFont(descriptor: base.fontDescriptor.withSymbolicTraits(.traitBold) ?? base.fontDescriptor, size: CGFloat(item.fontSize))
        }
        let para = NSMutableParagraphStyle()
        para.lineSpacing = CGFloat(item.fontSize * 0.25)
        let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color, .paragraphStyle: para]
        let rect = CGRect(x: item.x, y: item.y, width: max(40, item.width), height: CGFloat(item.fontSize * 16))
        (item.text as NSString).draw(with: rect, options: [.usesLineFragmentOrigin, .usesFontLeading], attributes: attrs, context: nil)
    }

    /// Exports one page as a PNG file. File name and pixel size come from the shared rules.
    func exportPagePng(title: String, page: PageData, pageIndex: Int) -> URL? {
        let landscape = page.orientation == "landscape"
        var width: CGFloat = landscape ? 1754 : 1240
        var height: CGFloat = landscape ? 1240 : 1754
        var fileName = "Cuaderno-\(pageIndex + 1).png"
        let specJson = SharedBridge.shared.pngExportSpecJson(title: title, pageIndex: Int32(pageIndex), landscape: landscape)
        if let data = specJson.data(using: .utf8),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let w = obj["width"] as? Int,
           let h = obj["height"] as? Int,
           let name = obj["fileName"] as? String {
            width = CGFloat(w)
            height = CGFloat(h)
            fileName = name
        }
        let image = renderPageImage(page, maxWidth: width)
        guard let png = image.pngData() else { return nil }
        let outDir = FileManager.default.temporaryDirectory.appendingPathComponent("BestNotesExports", isDirectory: true)
        try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
        let outURL = outDir.appendingPathComponent(fileName)
        do {
            try png.write(to: outURL, options: .atomic)
            return outURL
        } catch {
            return nil
        }
    }

    /// Exports a notebook to a real PDF file in the temporary directory.
    func exportPdf(title: String, pages: [PageData]) -> URL? {
        guard !pages.isEmpty else { return nil }
        let safe = title.components(separatedBy: CharacterSet(charactersIn: "\\/:*?\"<>|")).joined(separator: "-").trimmingCharacters(in: .whitespacesAndNewlines)
        let name = (safe.isEmpty ? "Cuaderno" : String(safe.prefix(80))) + ".pdf"
        let outDir = FileManager.default.temporaryDirectory.appendingPathComponent("BestNotesExports", isDirectory: true)
        try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
        let outURL = outDir.appendingPathComponent(name)
        let a4Portrait = CGRect(x: 0, y: 0, width: 595.28, height: 841.89)
        let format = UIGraphicsPDFRendererFormat()
        format.documentInfo = [kCGPDFContextTitle as String: title, kCGPDFContextCreator as String: "BestNotes"]
        let renderer = UIGraphicsPDFRenderer(bounds: a4Portrait, format: format)
        do {
            let data = renderer.pdfData { ctx in
                for page in pages {
                    let landscape = page.orientation == "landscape"
                    let bounds = landscape ? CGRect(x: 0, y: 0, width: a4Portrait.height, height: a4Portrait.width) : a4Portrait
                    ctx.beginPage(withBounds: bounds, pageInfo: [:])
                    let image = renderPageImage(page)
                    image.draw(in: bounds)
                }
            }
            try data.write(to: outURL, options: .atomic)
            return outURL
        } catch {
            return nil
        }
    }
}

extension UIColor {
    convenience init(hex: String) {
        let raw = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var value: UInt64 = 0
        Scanner(string: raw).scanHexInt64(&value)
        self.init(
            red: CGFloat((value & 0xFF0000) >> 16) / 255.0,
            green: CGFloat((value & 0x00FF00) >> 8) / 255.0,
            blue: CGFloat(value & 0x0000FF) / 255.0,
            alpha: 1.0
        )
    }
}

enum MediaUtils {
    static func decodeDataUrl(_ dataUrl: String) -> Data? {
        guard let range = dataUrl.range(of: ",") else { return nil }
        let base64 = String(dataUrl[range.upperBound...])
        return Data(base64Encoded: base64, options: .ignoreUnknownCharacters)
    }

    static func dataUrl(from data: Data, mime: String) -> String {
        "data:\(mime);base64,\(data.base64EncodedString())"
    }

    static func image(fromDataUrl dataUrl: String) -> UIImage? {
        guard let data = decodeDataUrl(dataUrl) else { return nil }
        return UIImage(data: data)
    }

    static func compressImage(_ image: UIImage, maxSide: CGFloat = 1800) -> String? {
        let maxDimension = max(image.size.width, image.size.height)
        guard maxDimension > 0 else { return nil }
        let scale = min(1.0, maxSide / maxDimension)
        let target = CGSize(width: max(1, image.size.width * scale), height: max(1, image.size.height * scale))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        let renderer = UIGraphicsImageRenderer(size: target, format: format)
        let resized = renderer.image { _ in
            image.draw(in: CGRect(origin: .zero, size: target))
        }
        guard let data = resized.jpegData(compressionQuality: 0.86) else { return nil }
        return dataUrl(from: data, mime: "image/jpeg")
    }
}
