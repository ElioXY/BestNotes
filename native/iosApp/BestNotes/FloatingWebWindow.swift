import SwiftUI
import WebKit

struct FloatingTarget: Identifiable {
    let id = UUID()
    let url: URL
    let title: String
}

/// Native draggable, resizable floating panel that hosts WKWebView for web pages and YouTube embeds.
struct FloatingWebWindow: View {
    let target: FloatingTarget
    let onClose: () -> Void

    @State private var offset: CGSize = .zero
    @State private var dragStart: CGSize? = nil
    @State private var panelSize: CGSize = CGSize(width: 340, height: 380)
    @State private var resizeStart: CGSize? = nil

    var body: some View {
        GeometryReader { geo in
            let maxW = max(240, geo.size.width - 16)
            let maxH = max(240, geo.size.height - 40)
            let width = min(panelSize.width, maxW)
            let height = min(panelSize.height, maxH)
            VStack(spacing: 0) {
                HStack(spacing: 6) {
                    Image(systemName: "line.3.horizontal")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(.white.opacity(0.8))
                    Text(target.title)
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
                    .accessibilityLabel(Text("Cerrar ventana"))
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
                            let base = start
                            offset = CGSize(
                                width: min(0, max(-(geo.size.width - width - 8), base.width + value.translation.width)),
                                height: min(110, max(-(geo.size.height - height - 8), base.height + value.translation.height))
                            )
                        }
                        .onEnded { _ in dragStart = nil }
                )

                ZStack(alignment: .bottomTrailing) {
                    WebPanelView(url: target.url)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                    Image(systemName: "arrow.down.right")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundColor(Color(hex: "#274F91"))
                        .frame(width: 28, height: 28)
                        .background(Color(hex: "#F1E9DA").opacity(0.92))
                        .clipShape(RoundedRectangle(cornerRadius: 6))
                        .padding(4)
                        .gesture(
                            DragGesture(minimumDistance: 1)
                                .onChanged { value in
                                    let start = resizeStart ?? panelSize
                                    if resizeStart == nil { resizeStart = start }
                                    panelSize = CGSize(
                                        width: min(maxW, max(240, start.width + value.translation.width)),
                                        height: min(maxH, max(240, start.height + value.translation.height))
                                    )
                                }
                                .onEnded { _ in resizeStart = nil }
                        )
                }
            }
            .frame(width: width, height: height)
            .background(Color.white)
            .clipShape(RoundedRectangle(cornerRadius: 16))
            .shadow(color: .black.opacity(0.28), radius: 12, y: 5)
            .position(
                x: min(geo.size.width - width / 2 - 8, max(width / 2 + 8, geo.size.width - width / 2 - 8 + offset.width)),
                y: min(geo.size.height - height / 2 - 8, max(110 + height / 2, 92 + height / 2 + offset.height))
            )
        }
        .ignoresSafeArea(.keyboard)
    }
}

private struct WebPanelView: UIViewRepresentable {
    let url: URL

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .white
        webView.scrollView.backgroundColor = .white
        webView.navigationDelegate = context.coordinator
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        if webView.url != url, context.coordinator.lastLoaded != url {
            context.coordinator.lastLoaded = url
            webView.load(URLRequest(url: url))
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        var lastLoaded: URL?
    }
}
