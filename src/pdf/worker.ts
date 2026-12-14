// Bundled by Vite as a classic asset URL so pdf.js runs from file:// inside the
// Android/iOS WebView without importing modules across origins.
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export default workerSrc;
