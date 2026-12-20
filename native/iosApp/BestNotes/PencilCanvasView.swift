import SwiftUI
import PencilKit
import UIKit
import Shared

/// Writing tools shown in the app's fixed toolbar and applied to PencilKit.
enum PencilToolKind: String {
    case pen, highlighter, eraser, lasso
}

/// PencilKit canvas wrapper. Apple's native ink engine gives low-latency handwriting,
/// pressure, tilt, eraser, lasso and ruler tools. The app's fixed toolbar sets the active
/// tool, colour and ruler, so no floating system tool picker is shown. The drawing is saved
/// as vector data.
struct PencilCanvasView: UIViewRepresentable {
    let pageId: String
    let pencilData: String?
    let shapeRecognition: Bool
    var tool: PencilToolKind = .pen
    var colorHex: String = "#241C14"
    var width: Double = 3.0
    var rulerActive: Bool = false
    @Binding var zoomScale: CGFloat
    @Binding var zoomOffset: CGPoint
    let onChange: (String, CGSize) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(self)
    }

    func makeUIView(context: Context) -> PKCanvasView {
        let canvas = PKCanvasView()
        canvas.drawingPolicy = .anyInput
        canvas.isOpaque = false
        canvas.backgroundColor = .clear
        canvas.delegate = context.coordinator
        canvas.minimumZoomScale = 0.75
        canvas.maximumZoomScale = 3.0
        canvas.bouncesZoom = true
        canvas.alwaysBounceVertical = false
        canvas.showsVerticalScrollIndicator = false
        canvas.showsHorizontalScrollIndicator = false
        canvas.contentMode = .redraw
        canvas.zoomScale = max(canvas.minimumZoomScale, min(canvas.maximumZoomScale, zoomScale))
        if let encoded = pencilData, let data = Data(base64Encoded: encoded), let drawing = try? PKDrawing(data: data) {
            canvas.drawing = drawing
        }
        context.coordinator.applyTool(to: canvas)
        canvas.becomeFirstResponder()
        return canvas
    }

    func updateUIView(_ canvas: PKCanvasView, context: Context) {
        context.coordinator.parent = self
        context.coordinator.applyToolIfNeeded(to: canvas)
        // Zoom changed from the on-screen zoom buttons or reset; pinch changes arrive through the delegate.
        let targetZoom = max(canvas.minimumZoomScale, min(canvas.maximumZoomScale, zoomScale))
        if abs(canvas.zoomScale - targetZoom) > 0.01, !canvas.isZooming, !canvas.isTracking {
            canvas.setZoomScale(targetZoom, animated: false)
            if abs(targetZoom - 1.0) < 0.001 {
                canvas.setContentOffset(.zero, animated: false)
            }
        }
        guard let encoded = pencilData, let data = Data(base64Encoded: encoded) else { return }
        if let incoming = try? PKDrawing(data: data), canvas.drawing.dataRepresentation() != incoming.dataRepresentation() {
            context.coordinator.isUpdating = true
            canvas.drawing = incoming
            context.coordinator.isUpdating = false
        }
    }

    static func toolSignature(tool: PencilToolKind, colorHex: String, width: Double, rulerActive: Bool) -> String {
        "\(tool.rawValue)|\(colorHex)|\(width)|\(rulerActive)"
    }

    final class Coordinator: NSObject, PKCanvasViewDelegate {
        var parent: PencilCanvasView
        var isUpdating = false
        private var recognitionWork: DispatchWorkItem?
        private var lastSnapSignature = ""
        private var lastToolSignature = ""

        init(_ parent: PencilCanvasView) {
            self.parent = parent
        }

        /// Applies the toolbar's tool, colour, width and ruler to the PencilKit canvas.
        func applyTool(to canvas: PKCanvasView) {
            let p = parent
            switch p.tool {
            case .pen:
                canvas.tool = PKInkingTool(.pen, color: UIColor(hex: p.colorHex), width: CGFloat(p.width))
            case .highlighter:
                // PencilKit's marker ink is the semi-transparent highlighter.
                canvas.tool = PKInkingTool(.marker, color: UIColor(hex: p.colorHex), width: CGFloat(p.width))
            case .eraser:
                canvas.tool = PKEraserTool(.bitmap)
            case .lasso:
                canvas.tool = PKLassoTool()
            }
            canvas.isRulerActive = p.rulerActive
            lastToolSignature = PencilCanvasView.toolSignature(
                tool: p.tool,
                colorHex: p.colorHex,
                width: p.width,
                rulerActive: p.rulerActive
            )
        }

        func applyToolIfNeeded(to canvas: PKCanvasView) {
            let signature = PencilCanvasView.toolSignature(
                tool: parent.tool,
                colorHex: parent.colorHex,
                width: parent.width,
                rulerActive: parent.rulerActive
            )
            guard signature != lastToolSignature else { return }
            applyTool(to: canvas)
        }

        func scrollViewDidZoom(_ scrollView: UIScrollView) {
            publishViewport(scrollView)
        }

        func scrollViewDidScroll(_ scrollView: UIScrollView) {
            publishViewport(scrollView)
        }

        /// Keeps the SwiftUI paper layer in step with PencilKit's native pinch zoom and pan.
        private func publishViewport(_ scrollView: UIScrollView) {
            let z = scrollView.zoomScale
            let off = scrollView.contentOffset
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                if abs(self.parent.zoomScale - z) > 0.001 {
                    self.parent.zoomScale = z
                }
                if abs(self.parent.zoomOffset.x - off.x) > 0.5 || abs(self.parent.zoomOffset.y - off.y) > 0.5 {
                    self.parent.zoomOffset = off
                }
            }
        }

        func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) {
            guard !isUpdating else { return }
            let encoded = canvasView.drawing.dataRepresentation().base64EncodedString()
            let size = canvasView.bounds.size
            DispatchQueue.main.async {
                self.parent.onChange(encoded, size)
            }
            scheduleShapeRecognition(canvasView)
        }

        private func scheduleShapeRecognition(_ canvasView: PKCanvasView) {
            recognitionWork?.cancel()
            guard parent.shapeRecognition else { return }
            let work = DispatchWorkItem { [weak self, weak canvasView] in
                guard let self, let canvasView else { return }
                self.recognizeLastStroke(canvasView)
            }
            recognitionWork = work
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.55, execute: work)
        }

        private func recognizeLastStroke(_ canvasView: PKCanvasView) {
            guard parent.shapeRecognition, let last = canvasView.drawing.strokes.last else { return }
            let controls = Array(last.path)
            guard controls.count >= 2 else { return }
            let signature = "\(canvasView.drawing.strokes.count)-\(controls.count)-\(last.ink.color.hexString)"
            guard signature != lastSnapSignature else { return }
            let locations = controls.map { $0.location.applying(last.transform) }
            let payload = locations.map { ["x": Double($0.x), "y": Double($0.y)] }
            guard let jsonData = try? JSONSerialization.data(withJSONObject: payload),
                  let json = String(data: jsonData, encoding: .utf8),
                  let resultJson = SharedBridge.shared.recognizeShapeJson(pointsJson: json),
                  let shape = PencilInkConverter.parseRecognizedShape(resultJson),
                  shape.points.count >= 2 else { return }
            // Skip shapes that are effectively the same stroke (e.g. already snapped).
            let sameCount = shape.points.count == controls.count
            let sizeSum = controls.reduce(0.0) { $0 + max(1, Double($1.size.width)) }
            let width = max(1.5, sizeSum / Double(max(1, controls.count)))
            let newPoints = shape.points.enumerated().map { index, point in
                PKStrokePoint(
                    location: point,
                    timeOffset: Double(index) * 0.01,
                    size: CGSize(width: width, height: width),
                    opacity: 1,
                    force: 0.7,
                    azimuth: 0,
                    altitude: .pi / 4
                )
            }
            guard !sameCount else {
                lastSnapSignature = signature
                return
            }
            let path = PKStrokePath(controlPoints: newPoints, creationDate: Date())
            let snapped = PKStroke(ink: last.ink, path: path)
            var strokes = canvasView.drawing.strokes
            strokes[strokes.count - 1] = snapped
            lastSnapSignature = "\(strokes.count)-\(newPoints.count)-\(last.ink.color.hexString)"
            isUpdating = true
            canvasView.drawing = PKDrawing(strokes: strokes)
            isUpdating = false
            let encoded = canvasView.drawing.dataRepresentation().base64EncodedString()
            let size = canvasView.bounds.size
            parent.onChange(encoded, size)
        }
    }
}

private extension UIColor {
    var hexString: String {
        var r: CGFloat = 0
        var g: CGFloat = 0
        var b: CGFloat = 0
        var a: CGFloat = 1
        if !getRed(&r, green: &g, blue: &b, alpha: &a) {
            var white: CGFloat = 0
            if getWhite(&white, alpha: &a) { r = white; g = white; b = white }
        }
        return String(format: "#%02X%02X%02X", Int(max(0, min(1, r)) * 255), Int(max(0, min(1, g)) * 255), Int(max(0, min(1, b)) * 255))
    }
}
