import SwiftUI
import UIKit
import Shared

private struct InfiniteSegment: Decodable {
    let x0: Double
    let y0: Double
    let c1x: Double
    let c1y: Double
    let c2x: Double
    let c2y: Double
    let x1: Double
    let y1: Double
}

private struct InfinitePayloadPoint: Encodable {
    let x: Double
    let y: Double
}

/// Count-limited raster cache for infinite-canvas paper/PDF tiles. Keys come from the shared
/// tile planner (tile position + zoom bucket + background), so zooming across a bucket or
/// changing paper/PDF produces new keys and the old bitmaps are evicted automatically.
private final class InfiniteTileCache {
    private let cache = NSCache<NSString, UIImage>()

    init() {
        cache.countLimit = 16
    }

    func image(for key: String) -> UIImage? {
        cache.object(forKey: key as NSString)
    }

    func store(_ image: UIImage, for key: String) {
        cache.setObject(image, forKey: key as NSString)
    }

    func clear() {
        cache.removeAllObjects()
    }
}

/// UIKit touch overlay: one finger draws (tap or drag) from raw touch events; two fingers
/// pan and pinch zooms with gesture recognizers. Raw touches start the stroke immediately,
/// and a second finger cancels it, so a pinch never loses to a pan threshold and never
/// leaves ink behind. After a pinch, the remaining finger does not draw again until lifted.
fileprivate final class InfiniteTouchView: UIView {
    var onDrawBegan: (CGPoint) -> Void = { _ in }
    var onDrawMoved: (CGPoint) -> Void = { _ in }
    var onDrawEnded: (CGPoint) -> Void = { _ in }
    var onDrawCancelled: () -> Void = {}

    /// True while the two-finger pan/pinch recognizers own the touches.
    var navigationActive = false {
        didSet {
            guard navigationActive != oldValue else { return }
            activeTouches.removeAll()
            if navigationActive {
                multiTouch = true
                onDrawCancelled()
            } else {
                multiTouch = false
            }
        }
    }

    private var activeTouches = Set<UITouch>()
    private var multiTouch = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .clear
        isMultipleTouchEnabled = true
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard !navigationActive else { return }
        activeTouches.formUnion(touches)
        if activeTouches.count > 1 || multiTouch {
            if !multiTouch {
                multiTouch = true
                onDrawCancelled()
            }
            return
        }
        if let touch = touches.first {
            onDrawBegan(touch.location(in: self))
        }
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard !navigationActive, !multiTouch, activeTouches.count == 1, let touch = touches.first else { return }
        let samples = event?.coalescedTouches(for: touch) ?? [touch]
        for sample in samples {
            onDrawMoved(sample.location(in: self))
        }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        activeTouches.subtract(touches)
        guard !navigationActive else { return }
        if multiTouch {
            if activeTouches.isEmpty { multiTouch = false }
            return
        }
        guard activeTouches.isEmpty, let touch = touches.first else { return }
        onDrawEnded(touch.location(in: self))
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
        activeTouches.subtract(touches)
        if activeTouches.isEmpty {
            multiTouch = false
            onDrawCancelled()
        } else {
            multiTouch = true
        }
    }
}

fileprivate struct InfiniteGestureOverlay: UIViewRepresentable {
    var onDrawBegan: (CGPoint) -> Void
    var onDrawMoved: (CGPoint) -> Void
    var onDrawEnded: (CGPoint) -> Void
    var onDrawCancelled: () -> Void
    var onPanChanged: (CGSize) -> Void
    var onZoomChanged: (CGFloat, CGPoint) -> Void

    func makeCoordinator() -> InfiniteGestureCoordinator {
        InfiniteGestureCoordinator(self)
    }

    func makeUIView(context: Context) -> InfiniteTouchView {
        let view = InfiniteTouchView()
        let coordinator = context.coordinator
        coordinator.touchView = view

        let pan = UIPanGestureRecognizer(target: coordinator, action: #selector(InfiniteGestureCoordinator.handlePan(_:)))
        pan.minimumNumberOfTouches = 2
        pan.maximumNumberOfTouches = 2
        pan.delegate = coordinator
        pan.cancelsTouchesInView = true

        let pinch = UIPinchGestureRecognizer(target: coordinator, action: #selector(InfiniteGestureCoordinator.handlePinch(_:)))
        pinch.delegate = coordinator
        pinch.cancelsTouchesInView = true

        coordinator.pan = pan
        coordinator.pinch = pinch
        view.addGestureRecognizer(pan)
        view.addGestureRecognizer(pinch)
        apply(to: view)
        return view
    }

    func updateUIView(_ uiView: InfiniteTouchView, context: Context) {
        context.coordinator.parent = self
        apply(to: uiView)
    }

    private func apply(to view: InfiniteTouchView) {
        view.onDrawBegan = onDrawBegan
        view.onDrawMoved = onDrawMoved
        view.onDrawEnded = onDrawEnded
        view.onDrawCancelled = onDrawCancelled
    }
}

fileprivate final class InfiniteGestureCoordinator: NSObject, UIGestureRecognizerDelegate {
    var parent: InfiniteGestureOverlay
    weak var touchView: InfiniteTouchView?
    weak var pan: UIPanGestureRecognizer?
    weak var pinch: UIPinchGestureRecognizer?

    init(_ parent: InfiniteGestureOverlay) {
        self.parent = parent
    }

    @objc func handlePan(_ gesture: UIPanGestureRecognizer) {
        switch gesture.state {
        case .began:
            gesture.setTranslation(.zero, in: gesture.view)
        case .changed:
            let translation = gesture.translation(in: gesture.view)
            parent.onPanChanged(CGSize(width: translation.x, height: translation.y))
            gesture.setTranslation(.zero, in: gesture.view)
        default:
            break
        }
        updateNavigation()
    }

    @objc func handlePinch(_ gesture: UIPinchGestureRecognizer) {
        if gesture.state == .changed {
            let factor = gesture.scale
            gesture.scale = 1
            parent.onZoomChanged(factor, gesture.location(in: gesture.view))
        }
        updateNavigation()
    }

    /// Keeps the touch view blocked while either two-finger recognizer is running.
    private func updateNavigation() {
        let panState = pan?.state
        let pinchState = pinch?.state
        let active = panState == .began || panState == .changed || pinchState == .began || pinchState == .changed
        if let view = touchView, view.navigationActive != active {
            view.navigationActive = active
        }
    }

    /// Two-finger pan and pinch run together; nothing else recognizes at the same time.
    func gestureRecognizer(
        _ gestureRecognizer: UIGestureRecognizer,
        shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
    ) -> Bool {
        let oneIsPinch = gestureRecognizer is UIPinchGestureRecognizer || otherGestureRecognizer is UIPinchGestureRecognizer
        let otherIsTwoFingerPan = (gestureRecognizer as? UIPanGestureRecognizer)?.minimumNumberOfTouches == 2
            || (otherGestureRecognizer as? UIPanGestureRecognizer)?.minimumNumberOfTouches == 2
        return oneIsPinch && otherIsTwoFingerPan
    }
}

/// Infinite canvas for iOS. Viewport math, tile planning/cache keys and stroke culling come
/// from the shared Kotlin module (SharedBridge), so paging, zooming, raster tiles and which
/// strokes are drawn behave like on Android. One finger draws, two fingers pan, pinch zooms.
struct InfiniteCanvasView: View {
    @ObservedObject var store: LibraryStore
    let notebookId: String
    let page: PageData

    @State private var offset = CGSize.zero
    @State private var zoom: CGFloat = 1
    @State private var fittedPageId = ""
    @State private var highlighter = false
    @State private var draft: [CGPoint] = []
    @State private var pdfImage: UIImage? = nil
    @State private var tileCache = InfiniteTileCache()

    private let penColor = "#241C14"
    private let highlighterColor = "#FFE066"

    private var pageW: Double { page.orientation == "landscape" ? 1754 : 1240 }
    private var pageH: Double { page.orientation == "landscape" ? 1240 : 1754 }

    // Performance profile: low-end devices skip the raster cache and draw directly, like Android.
    private var highTier: Bool {
        let sixGB: UInt64 = 6 * 1024 * 1024 * 1024
        return ProcessInfo.processInfo.physicalMemory >= sixGB
            && !ProcessInfo.processInfo.isLowPowerModeEnabled
            && ProcessInfo.processInfo.processorCount > 4
    }

    private var useTileCache: Bool {
        let threeGB: UInt64 = 3 * 1024 * 1024 * 1024
        return ProcessInfo.processInfo.physicalMemory >= threeGB
            && !ProcessInfo.processInfo.isLowPowerModeEnabled
            && ProcessInfo.processInfo.processorCount > 4
    }

    private var tileSize: Double { highTier ? 768 : 512 }
    private var maxTiles: Int { highTier ? 16 : 8 }

    /// Paper, colour, orientation and PDF identity: any change invalidates cached tiles.
    private var tileBackgroundKey: String {
        "\(page.paper)|\(page.background)|\(page.orientation)|\(page.pdfId ?? "")|\(page.pdfPage ?? 0)"
    }

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .topLeading) {
                Color(hex: paperHex(page.background)).ignoresSafeArea()
                ZStack {
                    Canvas { context, size in
                        draw(context: &context, size: size)
                    }
                    .allowsHitTesting(false)
                    InfiniteGestureOverlay(
                        onDrawBegan: { point in draft = [point] },
                        onDrawMoved: { point in
                            if let last = draft.last, hypot(point.x - last.x, point.y - last.y) >= 1.5 {
                                draft.append(point)
                            }
                        },
                        onDrawEnded: { point in
                            if let last = draft.last, hypot(point.x - last.x, point.y - last.y) >= 0.8 {
                                draft.append(point)
                            }
                            commitStroke()
                        },
                        onDrawCancelled: { draft = [] },
                        onPanChanged: { translation in
                            offset = CGSize(
                                width: offset.width + translation.width,
                                height: offset.height + translation.height
                            )
                        },
                        onZoomChanged: { factor, center in
                            let json = SharedBridge.shared.zoomAtJson(
                                offsetX: Double(offset.width),
                                offsetY: Double(offset.height),
                                zoom: Double(zoom),
                                pivotX: Double(center.x),
                                pivotY: Double(center.y),
                                factor: Double(factor)
                            )
                            applyViewport(json)
                        }
                    )
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text(accessibilitySummary()))
                controls
                    .padding(10)
            }
            .onAppear {
                fitIfNeeded(geo.size)
                loadPdf()
            }
            .onChange(of: geo.size) { newSize in
                fitIfNeeded(newSize)
            }
            .onChange(of: page.id) { _ in
                fittedPageId = ""
                draft = []
                fitIfNeeded(geo.size)
                loadPdf()
            }
            .onChange(of: page.pdfPage) { _ in loadPdf() }
            .onChange(of: tileBackgroundKey) { _ in
                tileCache.clear()
                draft = []
            }
        }
    }

    private var controls: some View {
        HStack(spacing: 8) {
            Button {
                highlighter.toggle()
            } label: {
                Text(highlighter ? LocalizedStringKey("Bolígrafo") : LocalizedStringKey("Marcador"))
                    .font(.system(size: 12.5, weight: .semibold))
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                    .background(highlighter ? Color(hex: "#2F6FED") : Color(hex: "#FFFDF9"))
                    .foregroundColor(highlighter ? .white : Color(hex: "#241C14"))
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            }
            Text("\(Int((zoom * 100).rounded()))%")
                .font(.system(size: 11.5, weight: .semibold))
                .padding(.horizontal, 9)
                .padding(.vertical, 6)
                .background(Color(hex: "#FFFDF9").opacity(0.9))
                .foregroundColor(Color(hex: "#241C14"))
                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            Text(useTileCache ? LocalizedStringKey("canvas.tileCacheOn") : LocalizedStringKey("canvas.tileCacheOff"))
                .font(.system(size: 11, weight: .medium))
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
                .background(Color(hex: "#FFFDF9").opacity(0.9))
                .foregroundColor(Color(hex: "#241C14"))
                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        }
    }

    // MARK: - Shared viewport math

    private func fitIfNeeded(_ size: CGSize) {
        guard size.width > 0, size.height > 0, fittedPageId != page.id else { return }
        let json = SharedBridge.shared.viewportFitJson(
            worldW: pageW,
            worldH: pageH,
            screenW: Double(size.width),
            screenH: Double(size.height)
        )
        applyViewport(json)
        fittedPageId = page.id
    }

    private func applyViewport(_ json: String) {
        guard let data = json.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let offsetX = obj["offsetX"] as? Double,
              let offsetY = obj["offsetY"] as? Double,
              let z = obj["zoom"] as? Double else { return }
        offset = CGSize(width: offsetX, height: offsetY)
        zoom = CGFloat(z)
    }

    private func visibleWorld(_ size: CGSize) -> CGRect {
        let json = SharedBridge.shared.visibleWorldJson(
            offsetX: Double(offset.width),
            offsetY: Double(offset.height),
            zoom: Double(zoom),
            screenW: Double(size.width),
            screenH: Double(size.height),
            padWorld: 40.0
        )
        guard let data = json.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let x = obj["x"] as? Double,
              let y = obj["y"] as? Double,
              let w = obj["w"] as? Double,
              let h = obj["h"] as? Double else { return .zero }
        return CGRect(x: x, y: y, width: w, height: h)
    }

    private func screenToWorld(_ point: CGPoint) -> CGPoint {
        CGPoint(
            x: (point.x - offset.width) / zoom,
            y: (point.y - offset.height) / zoom
        )
    }

    // MARK: - Stroke input

    private func commitStroke() {
        guard !draft.isEmpty else { return }
        let points = draft.map { screenToWorld($0) }
        var collected: [StrokePointData] = []
        for point in points {
            if let last = collected.last {
                let distance = hypot(point.x - last.x, point.y - last.y)
                if distance < 0.8 { continue }
            }
            collected.append(StrokePointData(x: Double(point.x), y: Double(point.y), p: 0.6, tilt: nil, t: nil))
        }
        draft = []
        guard !collected.isEmpty else { return }
        let stroke = StrokeData(
            id: SharedBridge.shared.generateId(),
            tool: highlighter ? "highlighter" : "pen",
            color: highlighter ? highlighterColor : penColor,
            width: highlighter ? 18.0 : 3.0,
            opacity: highlighter ? 0.38 : 1.0,
            points: collected
        )
        guard var current = store.library.pages[page.id] else { return }
        current.strokes.append(stroke)
        current.updatedAt = Int64(Date().timeIntervalSince1970 * 1000)
        store.updatePage(current)
    }

    // MARK: - Drawing

    private func loadPdf() {
        if page.kind == "pdf", let pdfId = page.pdfId {
            pdfImage = PDFStore.shared.render(pdfId, page: page.pdfPage ?? 0, maxWidth: 1600)
        } else {
            pdfImage = nil
        }
        // Tiles rasterized before the PDF image was ready must be replaced.
        tileCache.clear()
    }

    private func draw(context: inout GraphicsContext, size: CGSize) {
        guard size.width > 0, size.height > 0 else { return }
        let baseContext = context
        context.fill(
            Path(CGRect(origin: .zero, size: size)),
            with: .color(Color(hex: paperHex(page.background)))
        )
        let visible = visibleWorld(size)
        guard visible.width > 0, visible.height > 0 else { return }
        var ctx = context
        ctx.translateBy(x: offset.width, y: offset.height)
        ctx.scaleBy(x: zoom, y: zoom)

        if useTileCache {
            drawCachedTiles(&ctx, size: size)
        } else {
            // Low-end devices: draw only the visible paper area directly, without raster tiles.
            drawInfinitePaper(&ctx, visible: visible)
            if let pdf = pdfImage {
                ctx.draw(Image(uiImage: pdf), in: CGRect(x: 0, y: 0, width: pageW, height: pageH))
            }
        }

        // Only strokes whose bounds touch the visible area are drawn (shared visibleStrokes).
        for stroke in visibleStrokes(in: visible) {
            drawStroke(&ctx, stroke: stroke)
        }
        if draft.count > 1 {
            var path = Path()
            path.move(to: draft[0])
            for point in draft.dropFirst() {
                path.addLine(to: point)
            }
            baseContext.stroke(
                path,
                with: .color(Color(hex: highlighter ? highlighterColor : penColor)),
                style: StrokeStyle(lineWidth: highlighter ? 18 : 3, lineCap: .round, lineJoin: .round)
            )
        }
    }

    /// Plans visible tiles with the shared planner, reuses cached bitmaps and rasterizes only
    /// missing tiles (paper + PDF). Pan and zoom therefore just blit images.
    private func drawCachedTiles(_ ctx: inout GraphicsContext, size: CGSize) {
        let json = SharedBridge.shared.planTilesJson(
            offsetX: Double(offset.width),
            offsetY: Double(offset.height),
            zoom: Double(zoom),
            screenW: Double(size.width),
            screenH: Double(size.height),
            tileSize: tileSize,
            backgroundKey: tileBackgroundKey,
            maxTiles: Int32(maxTiles)
        )
        guard let data = json.data(using: .utf8),
              let tiles = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return }
        for tile in tiles {
            guard let x = tile["x"] as? Double,
                  let y = tile["y"] as? Double,
                  let worldSize = tile["size"] as? Double,
                  let scale = tile["scale"] as? Double,
                  let id = tile["id"] as? String else { continue }
            let image: UIImage
            if let cached = tileCache.image(for: id) {
                image = cached
            } else if let rendered = renderTile(worldX: x, worldY: y, worldSize: worldSize, scale: scale, id: id) {
                image = rendered
            } else {
                continue
            }
            ctx.draw(
                Image(uiImage: image),
                in: CGRect(x: x, y: y, width: worldSize, height: worldSize)
            )
        }
    }

    /// Rasterizes one tile bitmap once per zoom bucket and caches it under its shared id.
    private func renderTile(worldX: Double, worldY: Double, worldSize: Double, scale: Double, id: String) -> UIImage? {
        let maxPx: CGFloat = highTier ? 512 : 384
        let pixelSize = min(maxPx, max(64, CGFloat(worldSize * scale).rounded()))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: pixelSize, height: pixelSize), format: format)
        let image = renderer.image { ctx in
            let cg = ctx.cgContext
            cg.setFillColor(UIColor(hex: paperHex(page.background)).cgColor)
            cg.fill(CGRect(x: 0, y: 0, width: pixelSize, height: pixelSize))
            let s = pixelSize / CGFloat(worldSize)
            cg.saveGState()
            cg.scaleBy(x: s, y: s)
            cg.translateBy(x: -CGFloat(worldX), y: -CGFloat(worldY))
            let tileRect = CGRect(x: worldX, y: worldY, width: worldSize, height: worldSize)
            cg.clip(to: tileRect)
            drawTilePaper(cg: cg, rect: tileRect)
            if let pdf = pdfImage {
                pdf.draw(in: CGRect(x: 0, y: 0, width: pageW, height: pageH))
            }
            cg.restoreGState()
        }
        tileCache.store(image, for: id)
        return image
    }

    /// Paper pattern for one tile in world coordinates (Core Graphics, same rules as Android).
    private func drawTilePaper(cg: CGContext, rect: CGRect) {
        let dark = page.background == "dark"
        let line = UIColor(hex: dark ? "#3D434C" : "#C9D9EE")
        let margin = UIColor(hex: dark ? "#7A4A4A" : "#E57373")

        func stroke(_ x1: Double, _ y1: Double, _ x2: Double, _ y2: Double, _ color: UIColor, _ width: CGFloat) {
            cg.setStrokeColor(color.cgColor)
            cg.setLineWidth(width)
            cg.move(to: CGPoint(x: x1, y: y1))
            cg.addLine(to: CGPoint(x: x2, y: y2))
            cg.strokePath()
        }

        let x0 = Double(rect.minX)
        let y0 = Double(rect.minY)
        let x1 = Double(rect.maxX)
        let y1 = Double(rect.maxY)
        switch page.paper {
        case "blank":
            break
        case "dots":
            cg.setFillColor(line.cgColor)
            let step = 58.0
            var y = floor(y0 / step) * step
            while y <= y1 {
                var x = floor(x0 / step) * step
                while x <= x1 {
                    cg.fillEllipse(in: CGRect(x: x - 2.2, y: y - 2.2, width: 4.4, height: 4.4))
                    x += step
                }
                y += step
            }
        case "grid", "graph":
            let step = page.paper == "graph" ? 36.0 : 58.0
            var x = floor(x0 / step) * step
            while x <= x1 {
                stroke(x, y0, x, y1, line, 1.4)
                x += step
            }
            var y = floor(y0 / step) * step
            while y <= y1 {
                stroke(x0, y, x1, y, line, 1.4)
                y += step
            }
        default:
            let step = page.paper == "narrow" ? 40.0 : 58.0
            var y = floor(y0 / step) * step
            while y <= y1 {
                stroke(x0, y, x1, y, line, 1.6)
                y += step
            }
            if page.paper == "ruled" || page.paper == "narrow" || page.paper == "cornell" {
                stroke(86, y0, 86, y1, margin, 1.4)
            }
        }
    }

    /// Direct paper drawing used when the raster cache is off (low-end profile).
    private func drawInfinitePaper(_ ctx: inout GraphicsContext, visible: CGRect) {
        let dark = page.background == "dark"
        let lineColor = Color(hex: dark ? "#3D434C" : "#C9D9EE")
        let marginColor = Color(hex: dark ? "#7A4A4A" : "#E57373")
        let x0 = visible.minX - 2
        let y0 = visible.minY - 2
        let x1 = visible.maxX + 2
        let y1 = visible.maxY + 2

        func line(_ xa: Double, _ ya: Double, _ xb: Double, _ yb: Double, _ color: Color, _ width: CGFloat) {
            var path = Path()
            path.move(to: CGPoint(x: xa, y: ya))
            path.addLine(to: CGPoint(x: xb, y: yb))
            ctx.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: width, lineCap: .butt))
        }

        switch page.paper {
        case "dots":
            let step = 58.0
            var y = floor(visible.minY / step) * step
            while y <= visible.maxY {
                var x = floor(visible.minX / step) * step
                while x <= visible.maxX {
                    ctx.fill(
                        Path(ellipseIn: CGRect(x: x - 2.2, y: y - 2.2, width: 4.4, height: 4.4)),
                        with: .color(lineColor)
                    )
                    x += step
                }
                y += step
            }
        case "grid", "graph":
            let step = page.paper == "graph" ? 36.0 : 58.0
            var x = floor(visible.minX / step) * step
            while x <= visible.maxX {
                line(x, y0, x, y1, lineColor, 1.4)
                x += step
            }
            var y = floor(visible.minY / step) * step
            while y <= visible.maxY {
                line(x0, y, x1, y, lineColor, 1.4)
                y += step
            }
        case "blank":
            break
        default:
            let step = page.paper == "narrow" ? 40.0 : 58.0
            var y = floor(visible.minY / step) * step
            while y <= visible.maxY {
                line(x0, y, x1, y, lineColor, 1.6)
                y += step
            }
            if page.paper == "ruled" || page.paper == "narrow" || page.paper == "cornell" {
                line(86, y0, 86, y1, marginColor, 1.4)
            }
        }
    }

    private func visibleStrokes(in visible: CGRect) -> [StrokeData] {
        guard !page.strokes.isEmpty else { return [] }
        guard let data = try? JSONEncoder().encode(page.strokes),
              let json = String(data: data, encoding: .utf8) else { return page.strokes }
        let idsJson = SharedBridge.shared.visibleStrokeIdsJson(
            strokesJson: json,
            rectX: Double(visible.minX),
            rectY: Double(visible.minY),
            rectW: Double(visible.width),
            rectH: Double(visible.height)
        )
        guard let idData = idsJson.data(using: .utf8),
              let ids = try? JSONDecoder().decode([String].self, from: idData) else { return page.strokes }
        let wanted = Set(ids)
        return page.strokes.filter { wanted.contains($0.id) }
    }

    private func drawStroke(_ ctx: inout GraphicsContext, stroke: StrokeData) {
        guard !stroke.points.isEmpty else { return }
        let color = Color(hex: stroke.color).opacity(max(0.05, min(1, stroke.opacity)))
        if stroke.points.count == 1 {
            let p = stroke.points[0]
            let r = max(1.0, stroke.width / 2)
            ctx.fill(
                Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2)),
                with: .color(color)
            )
            return
        }
        let path = smoothPath(stroke.points) ?? straightPath(stroke.points)
        ctx.stroke(
            path,
            with: .color(color),
            style: StrokeStyle(lineWidth: CGFloat(max(1.0, stroke.width)), lineCap: .round, lineJoin: .round)
        )
    }

    private func smoothPath(_ points: [StrokePointData]) -> Path? {
        guard points.count >= 2 else { return nil }
        guard let payload = try? JSONEncoder().encode(points.map { InfinitePayloadPoint(x: $0.x, y: $0.y) }),
              let json = String(data: payload, encoding: .utf8) else { return nil }
        let out = SharedBridge.shared.smoothPathJson(pointsJson: json)
        guard let data = out.data(using: .utf8),
              let segments = try? JSONDecoder().decode([InfiniteSegment].self, from: data),
              let first = segments.first else { return nil }
        var path = Path()
        path.move(to: CGPoint(x: first.x0, y: first.y0))
        for seg in segments {
            path.addCurve(
                to: CGPoint(x: seg.x1, y: seg.y1),
                control1: CGPoint(x: seg.c1x, y: seg.c1y),
                control2: CGPoint(x: seg.c2x, y: seg.c2y)
            )
        }
        return path
    }

    private func straightPath(_ points: [StrokePointData]) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: points[0].x, y: points[0].y))
        for point in points.dropFirst() {
            path.addLine(to: CGPoint(x: point.x, y: point.y))
        }
        return path
    }

    private func paperHex(_ name: String) -> String {
        switch name {
        case "ivory": return "#FBF7EE"
        case "yellow": return "#FFF6CC"
        case "green": return "#E8F4EA"
        case "dark": return "#1F2226"
        default: return "#FFFFFF"
        }
    }

    private func accessibilitySummary() -> String {
        let language = Locale.current.language.languageCode?.identifier ?? "es"
        let fallback = language == "en" ? "Page" : "Página"
        guard let data = try? JSONEncoder().encode(page), let json = String(data: data, encoding: .utf8) else {
            return fallback
        }
        let summary = SharedBridge.shared.pageAccessibilitySummary(pageJson: json, language: language)
        return summary.isEmpty ? fallback : summary
    }
}
