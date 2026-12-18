import SwiftUI
import PencilKit
import UIKit

/// PencilKit canvas wrapper. Apple's native ink engine gives low-latency handwriting,
/// pressure, tilt, eraser, lasso and ruler tools. The drawing is saved as vector data.
struct PencilCanvasView: UIViewRepresentable {
    let pageId: String
    let pencilData: String?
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
        canvas.contentMode = .redraw
        if let encoded = pencilData, let data = Data(base64Encoded: encoded), let drawing = try? PKDrawing(data: data) {
            canvas.drawing = drawing
        }
        DispatchQueue.main.async {
            context.coordinator.attachToolPicker(to: canvas)
        }
        return canvas
    }

    func updateUIView(_ canvas: PKCanvasView, context: Context) {
        context.coordinator.parent = self
        guard let encoded = pencilData, let data = Data(base64Encoded: encoded) else { return }
        if let incoming = try? PKDrawing(data: data), canvas.drawing.dataRepresentation() != incoming.dataRepresentation() {
            context.coordinator.isUpdating = true
            canvas.drawing = incoming
            context.coordinator.isUpdating = false
        }
    }

    final class Coordinator: NSObject, PKCanvasViewDelegate {
        var parent: PencilCanvasView
        var isUpdating = false
        private var toolPicker: PKToolPicker?

        init(_ parent: PencilCanvasView) {
            self.parent = parent
        }

        func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) {
            guard !isUpdating else { return }
            let encoded = canvasView.drawing.dataRepresentation().base64EncodedString()
            let size = canvasView.bounds.size
            DispatchQueue.main.async {
                self.parent.onChange(encoded, size)
            }
        }

        func attachToolPicker(to canvas: PKCanvasView) {
            guard let window = canvas.window else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak canvas] in
                    if let canvas { self.attachToolPicker(to: canvas) }
                }
                return
            }
            let picker = PKToolPicker.shared(for: window)
            picker?.setVisible(true, forFirstResponder: canvas)
            picker?.addObserver(canvas)
            canvas.becomeFirstResponder()
            toolPicker = picker
        }
    }
}
