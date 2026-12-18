import Foundation
import CryptoKit

struct SyncOutcome {
    let pushed: Int
    let pulled: Int
    let serverTime: Int64
}

struct SyncError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

private struct RegisterRequest: Encodable {
    let email: String
    let authKey: String
    let deviceId: String
    let deviceName: String
}

private struct LoginRequest: Encodable {
    let email: String
    let authKey: String
    let deviceId: String
    let deviceName: String
}

private struct TokenResponse: Decodable {
    let token: String
}

private struct PullRequest: Encodable {
    let token: String
    let since: Int64
}

private struct PushRequest: Encodable {
    let token: String
    var notebooks: [String: NotebookData]
    var pages: [String: PageData]
    var folders: [String: FolderData]
    var pdfs: [String: PdfFileData]
    var deleted: TombstonesData
}

private struct PullResponse: Decodable {
    let serverTime: Int64?
    let notebooks: [String: NotebookData]?
    let pages: [String: PageData]?
    let folders: [String: FolderData]?
    let pdfs: [String: PdfFileData]?
    let deleted: TombstonesData?
}

private struct PushResponse: Decodable {
    let serverTime: Int64?
}

private struct ApiErrorBody: Decodable {
    let error: String?
}

/// Cloud sync client for the bundled Rust server protocol. Uses PBKDF2-SHA256 for auth keys and LWW merge.
@MainActor
enum SyncClient {
    private static func normalize(_ url: String) -> String {
        url.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    }

    static func deriveAuthKey(email: String, password: String) -> String {
        let normalized = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let salt = Data("bestnotes:\(normalized)".utf8)
        let key = SymmetricKey(data: Data(password.utf8))
        var derived = Data()
        var blockIndex: UInt32 = 1
        while derived.count < 32 {
            var block = salt
            var big = blockIndex.bigEndian
            withUnsafeBytes(of: &big) { block.append(contentsOf: $0) }
            var u = Data(HMAC<SHA256>.authenticationCode(for: block, using: key))
            var t = u
            if 120_000 > 1 {
                for _ in 1..<120_000 {
                    u = Data(HMAC<SHA256>.authenticationCode(for: u, using: key))
                    for i in t.indices { t[i] ^= u[i] }
                }
            }
            derived.append(t)
            blockIndex += 1
        }
        return derived.prefix(32).base64EncodedString()
    }

    private static func call<B: Encodable, T: Decodable>(serverUrl: String, path: String, body: B) async throws -> T {
        let base = normalize(serverUrl)
        guard let url = URL(string: base + path) else { throw SyncError(message: "URL del servidor no válida") }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 45
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(body)
        let (data, response) = try await URLSession.shared.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200...299).contains(status) else {
            let message = (try? JSONDecoder().decode(ApiErrorBody.self, from: data))?.error
            throw SyncError(message: (message?.isEmpty == false ? message : nil) ?? "Error \(status)")
        }
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw SyncError(message: "Respuesta del servidor no válida")
        }
    }

    private static func ensureDevice(_ appSettings: AppSettings) -> (id: String, name: String) {
        var s = appSettings.settings.sync
        if s.deviceId.isEmpty {
            s.deviceId = UUID().uuidString.lowercased()
            if s.deviceName.isEmpty { s.deviceName = "Este dispositivo" }
            var full = appSettings.settings
            full.sync = s
            appSettings.settings = full
        }
        return (s.deviceId, s.deviceName.isEmpty ? "Este dispositivo" : s.deviceName)
    }

    static func register(appSettings: AppSettings, serverUrl: String, email: String, password: String) async throws {
        try await authenticate(appSettings: appSettings, serverUrl: serverUrl, email: email, password: password, register: true)
    }

    static func login(appSettings: AppSettings, serverUrl: String, email: String, password: String) async throws {
        try await authenticate(appSettings: appSettings, serverUrl: serverUrl, email: email, password: password, register: false)
    }

    private static func authenticate(appSettings: AppSettings, serverUrl: String, email: String, password: String, register: Bool) async throws {
        let base = normalize(serverUrl)
        let cleanEmail = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !base.isEmpty else { throw SyncError(message: "Introduce la URL del servidor") }
        guard !cleanEmail.isEmpty, password.count >= 6 else { throw SyncError(message: "Email y contraseña (mín. 6 caracteres) obligatorios") }
        let device = ensureDevice(appSettings)
        let authKey = deriveAuthKey(email: cleanEmail, password: password)
        let token: TokenResponse
        if register {
            token = try await call(serverUrl: base, path: "/api/register", body: RegisterRequest(email: cleanEmail, authKey: authKey, deviceId: device.id, deviceName: device.name))
        } else {
            token = try await call(serverUrl: base, path: "/api/login", body: LoginRequest(email: cleanEmail, authKey: authKey, deviceId: device.id, deviceName: device.name))
        }
        var full = appSettings.settings
        full.sync.enabled = true
        full.sync.serverUrl = base
        full.sync.email = cleanEmail
        full.sync.sessionToken = token.token
        full.sync.lastSyncedAt = 0
        appSettings.settings = full
    }

    static func logout(appSettings: AppSettings) {
        var full = appSettings.settings
        full.sync.enabled = false
        full.sync.sessionToken = ""
        full.sync.lastSyncedAt = 0
        appSettings.settings = full
    }

    static func syncNow(store: LibraryStore, appSettings: AppSettings) async throws -> SyncOutcome {
        let sync = appSettings.settings.sync
        guard sync.enabled, !sync.serverUrl.isEmpty, !sync.sessionToken.isEmpty else {
            throw SyncError(message: "Activa la sincronización en Ajustes → Sincronización")
        }
        let since = sync.lastSyncedAt
        let base = normalize(sync.serverUrl)

        // 1. Pull remote rows and merge with last-writer-wins.
        let pull: PullResponse = try await call(serverUrl: base, path: "/api/pull", body: PullRequest(token: sync.sessionToken, since: since))
        let remote = LibraryData(
            notebooks: pull.notebooks ?? [:],
            pages: pull.pages ?? [:],
            folders: pull.folders ?? [:],
            pdfs: pull.pdfs ?? [:],
            deleted: pull.deleted ?? TombstonesData()
        )
        let pulled = store.applyRemote(remote)

        // 2. Download missing PDF blobs (best effort).
        for pdfId in store.library.pdfs.keys where !PDFStore.shared.has(pdfId) {
            let encodedId = pdfId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? pdfId
            let encodedToken = sync.sessionToken.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? sync.sessionToken
            if let url = URL(string: "\(base)/api/blob/\(encodedId)?token=\(encodedToken)") {
                if let (data, response) = try? await URLSession.shared.data(from: url),
                   (response as? HTTPURLResponse)?.statusCode ?? 0 == 200,
                   !data.isEmpty {
                    _ = PDFStore.shared.save(data: data, id: pdfId)
                }
            }
        }

        // 3. Upload local PDF blobs changed since the last sync (best effort).
        for pdf in store.library.pdfs.values where pdf.updatedAt > since {
            guard let data = PDFStore.shared.data(for: pdf.id) else { continue }
            let encodedId = pdf.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? pdf.id
            let encodedToken = sync.sessionToken.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? sync.sessionToken
            if let url = URL(string: "\(base)/api/blob/\(encodedId)?token=\(encodedToken)") {
                var req = URLRequest(url: url)
                req.httpMethod = "PUT"
                req.timeoutInterval = 60
                req.setValue("application/pdf", forHTTPHeaderField: "Content-Type")
                req.httpBody = data
                _ = try? await URLSession.shared.data(for: req)
            }
        }

        // 4. Push rows and tombstones newer than the last sync.
        var payload = PushRequest(token: sync.sessionToken, notebooks: [:], pages: [:], folders: [:], pdfs: [:], deleted: TombstonesData())
        for (id, nb) in store.library.notebooks where nb.updatedAt > since { payload.notebooks[id] = nb }
        for (id, page) in store.library.pages where page.updatedAt > since { payload.pages[id] = page }
        for (id, folder) in store.library.folders where folder.updatedAt > since { payload.folders[id] = folder }
        for (id, pdf) in store.library.pdfs where pdf.updatedAt > since { payload.pdfs[id] = pdf }
        payload.deleted = TombstonesData(
            notebooks: store.library.deleted.notebooks.filter { $0.value > since },
            pages: store.library.deleted.pages.filter { $0.value > since },
            folders: store.library.deleted.folders.filter { $0.value > since },
            pdfs: store.library.deleted.pdfs.filter { $0.value > since }
        )
        let pushed = payload.notebooks.count + payload.pages.count + payload.folders.count + payload.pdfs.count +
            payload.deleted.notebooks.count + payload.deleted.pages.count + payload.deleted.folders.count + payload.deleted.pdfs.count
        let push: PushResponse = try await call(serverUrl: base, path: "/api/push", body: payload)
        let serverTime = push.serverTime ?? Int64(Date().timeIntervalSince1970 * 1000)
        var full = appSettings.settings
        full.sync.lastSyncedAt = serverTime
        appSettings.settings = full
        return SyncOutcome(pushed: pushed, pulled: pulled, serverTime: serverTime)
    }
}
