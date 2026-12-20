import SwiftUI
import UniformTypeIdentifiers

struct SettingsView: View {
    @ObservedObject var store: LibraryStore
    @EnvironmentObject var appSettings: AppSettings
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Apariencia") {
                    Picker("Tema", selection: $appSettings.settings.theme) {
                        Text("Automático").tag("system")
                        Text("Claro").tag("light")
                        Text("Oscuro").tag("dark")
                    }
                    .pickerStyle(.segmented)
                }

                Section("Funciones") {
                    NavigationLink {
                        AISettingsView()
                    } label: {
                        LabeledContent("Inteligencia artificial", value: appSettings.settings.ai.apiKey.isEmpty && appSettings.settings.ai.provider != "custom" ? "Sin API key" : AIClient.label(appSettings.settings.ai.provider))
                    }
                    NavigationLink {
                        SyncSettingsView(store: store)
                    } label: {
                        LabeledContent("Sincronización en la nube", value: appSettings.settings.sync.enabled ? appSettings.settings.sync.email : "Desactivada")
                    }
                    NavigationLink {
                        WritingSettingsView()
                    } label: {
                        LabeledContent("Escritura y papel", value: appSettings.settings.paper)
                    }
                    NavigationLink {
                        DataSettingsView(store: store)
                    } label: {
                        LabeledContent("Datos y dispositivo", value: "\(store.library.pdfs.count) PDF")
                    }
                }

                Section("Privacidad y soporte") {
                    Link(destination: URL(string: "https://elioxy.github.io/BestNotes/privacy.html")!) {
                        Label("Política de privacidad", systemImage: "hand.raised")
                    }
                    Link(destination: URL(string: "https://github.com/ElioXY/BestNotes/issues")!) {
                        Label("Soporte", systemImage: "questionmark.circle")
                    }
                }

                Section {
                    Text("BestNotes 2.2.10 · Apps nativas Android e iOS con lógica KMP compartida.")
                        .font(.footnote)
                        .foregroundColor(.secondary)
                }
            }
            .navigationTitle("Ajustes")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cerrar") { dismiss() }
                }
            }
        }
    }
}

struct AISettingsView: View {
    @EnvironmentObject var appSettings: AppSettings
    @State private var showKey = false
    @State private var testing = false
    @State private var status: String? = nil

    private var provider: String { appSettings.settings.ai.provider }
    private var models: [String] { AIClient.models(provider) }

    var body: some View {
        Form {
            Section("Proveedor") {
                Picker("Proveedor", selection: $appSettings.settings.ai.provider) {
                    ForEach(AIClient.providers, id: \.self) { p in
                        Text(AIClient.label(p)).tag(p)
                    }
                }
                .onChange(of: appSettings.settings.ai.provider) { newValue in
                    if let first = AIClient.models(newValue).first {
                        appSettings.settings.ai.model = first
                    }
                }
            }

            Section("API key") {
                HStack {
                    if showKey {
                        TextField("API key", text: $appSettings.settings.ai.apiKey)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                    } else {
                        SecureField("API key", text: $appSettings.settings.ai.apiKey)
                    }
                    Button(showKey ? "Ocultar" : "Ver") { showKey.toggle() }
                        .font(.footnote)
                }
                Text("Tu clave se guarda solo en este dispositivo y viaja directamente al proveedor que elijas.")
                    .font(.footnote)
                    .foregroundColor(.secondary)
            }

            Section("Modelo") {
                Picker("Modelo sugerido", selection: $appSettings.settings.ai.model) {
                    ForEach(models, id: \.self) { m in
                        Text(m).tag(m)
                    }
                    if !models.contains(appSettings.settings.ai.model) {
                        Text(appSettings.settings.ai.model).tag(appSettings.settings.ai.model)
                    }
                }
                TextField("Otro modelo", text: $appSettings.settings.ai.model)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                TextField(provider == "custom" ? "URL base (obligatoria)" : "URL base (opcional)", text: $appSettings.settings.ai.baseUrl)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.URL)
            }

            Section("Instrucciones del sistema") {
                TextEditor(text: $appSettings.settings.ai.systemPrompt)
                    .frame(minHeight: 80)
                Picker("Idioma", selection: $appSettings.settings.ai.language) {
                    Text("Español").tag("es")
                    Text("English").tag("en")
                }
                .pickerStyle(.segmented)
            }

            Section {
                Button {
                    guard !testing else { return }
                    testing = true
                    status = "Probando conexión…"
                    let ai = appSettings.settings.ai
                    Task {
                        do {
                            let reply = try await AIClient.testConnection(ai: ai)
                            status = Lf("Conexión correcta · %@", String(reply.prefix(30)))
                        } catch {
                            status = error.localizedDescription
                        }
                        testing = false
                    }
                } label: {
                    HStack {
                        if testing { ProgressView() }
                        Text(testing ? "Probando…" : "Probar conexión")
                    }
                }
                .disabled(testing)
                if let status {
                    Text(L(status))
                        .font(.footnote)
                        .foregroundColor(status.contains("correcta") ? Color(hex: "#274F91") : .red)
                }
            }
        }
        .navigationTitle("Inteligencia artificial")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct SyncSettingsView: View {
    @ObservedObject var store: LibraryStore
    @EnvironmentObject var appSettings: AppSettings
    @State private var server = ""
    @State private var email = ""
    @State private var password = ""
    @State private var registerMode = false
    @State private var busy = false
    @State private var status: String? = nil

    var body: some View {
        Form {
            if !appSettings.settings.sync.enabled {
                Section("Servidor") {
                    TextField("https://sync.tu-dominio.com", text: $server)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.URL)
                    Text("Aloja el servidor incluido en el repositorio (server/) en Railway, Fly.io o tu propio servidor.")
                        .font(.footnote)
                        .foregroundColor(.secondary)
                }
                Section("Cuenta") {
                    Picker("Modo", selection: $registerMode) {
                        Text("Iniciar sesión").tag(false)
                        Text("Crear cuenta").tag(true)
                    }
                    .pickerStyle(.segmented)
                    TextField("Email", text: $email)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.emailAddress)
                    SecureField("Contraseña (mín. 6 caracteres)", text: $password)
                    Text("Solo se envía una clave derivada con PBKDF2-SHA256; la contraseña nunca sale del dispositivo.")
                        .font(.footnote)
                        .foregroundColor(.secondary)
                    Button {
                        authenticate()
                    } label: {
                        HStack {
                            if busy { ProgressView() }
                            Text(busy ? "Conectando…" : (registerMode ? "Crear cuenta y sincronizar" : "Iniciar sesión"))
                        }
                    }
                    .disabled(busy || password.count < 6)
                }
            } else {
                Section("Cuenta") {
                    LabeledContent("Email", value: appSettings.settings.sync.email)
                    LabeledContent("Servidor", value: appSettings.settings.sync.serverUrl.replacingOccurrences(of: "https://", with: "").replacingOccurrences(of: "http://", with: ""))
                    LabeledContent("Dispositivo", value: appSettings.settings.sync.deviceName)
                }
                Section("Estado") {
                    LabeledContent("Última sincronización", value: lastSyncText)
                    Toggle("Sincronización automática", isOn: $appSettings.settings.sync.autoSync)
                    Button {
                        syncNow()
                    } label: {
                        HStack {
                            if busy { ProgressView() }
                            Text(busy ? "Sincronizando…" : "Sincronizar ahora")
                        }
                    }
                    .disabled(busy)
                    Button(role: .destructive) {
                        SyncClient.logout(appSettings: appSettings)
                        status = "Sesión cerrada"
                    } label: {
                        Text("Cerrar sesión")
                    }
                }
                Section {
                    Text("Los cuadernos, PDF, trazos y carpetas se sincronizan con resolución de conflictos último-en-escribir.")
                        .font(.footnote)
                        .foregroundColor(.secondary)
                }
            }
            if let status {
                Section {
                    Text(L(status))
                        .font(.footnote)
                        .foregroundColor(status.contains("Error") || status.contains("No se pudo") || status.contains("Activa") ? .red : Color(hex: "#274F91"))
                }
            }
        }
        .navigationTitle("Sincronización")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            server = appSettings.settings.sync.serverUrl
            email = appSettings.settings.sync.email
        }
    }

    private var lastSyncText: String {
        let ts = appSettings.settings.sync.lastSyncedAt
        if ts <= 0 { return "Nunca" }
        let date = Date(timeIntervalSince1970: Double(ts) / 1000)
        let formatter = DateFormatter()
        formatter.dateStyle = .short
        formatter.timeStyle = .short
        return formatter.string(from: date)
    }

    private func authenticate() {
        guard !busy else { return }
        busy = true
        status = registerMode ? "Creando cuenta y sincronizando…" : "Iniciando sesión…"
        let serverDraft = server
        let emailDraft = email
        let passwordDraft = password
        let register = registerMode
        Task { @MainActor in
            do {
                if register {
                    try await SyncClient.register(appSettings: appSettings, serverUrl: serverDraft, email: emailDraft, password: passwordDraft)
                } else {
                    try await SyncClient.login(appSettings: appSettings, serverUrl: serverDraft, email: emailDraft, password: passwordDraft)
                }
                password = ""
                let outcome = try await SyncClient.syncNow(store: store, appSettings: appSettings)
                status = Lf("Sincronizado · %lld descargados, %lld enviados", outcome.pulled, outcome.pushed)
            } catch {
                status = error.localizedDescription
            }
            busy = false
        }
    }

    private func syncNow() {
        guard !busy else { return }
        busy = true
        status = "Sincronizando…"
        Task { @MainActor in
            do {
                let outcome = try await SyncClient.syncNow(store: store, appSettings: appSettings)
                status = Lf("Sincronizado · %lld descargados, %lld enviados", outcome.pulled, outcome.pushed)
            } catch {
                status = error.localizedDescription
            }
            busy = false
        }
    }
}

struct WritingSettingsView: View {
    @EnvironmentObject var appSettings: AppSettings

    private let papers: [(String, String)] = [
        ("blank", "Liso"), ("ruled", "Rayas"), ("narrow", "Estrecho"), ("grid", "Cuadrícula"),
        ("dots", "Puntos"), ("graph", "Milimétrico"), ("music", "Música"), ("cornell", "Cornell"),
    ]

    var body: some View {
        Form {
            Section("Plantilla del papel") {
                Picker("Papel", selection: $appSettings.settings.paper) {
                    ForEach(papers, id: \.0) { item in
                        Text(item.1).tag(item.0)
                    }
                }
            }
            Section("Color del papel") {
                Picker("Color", selection: $appSettings.settings.background) {
                    Text("Blanco").tag("white")
                    Text("Marfil").tag("ivory")
                    Text("Amarillo").tag("yellow")
                    Text("Verde").tag("green")
                    Text("Oscuro").tag("dark")
                }
            }
            Section("Escritura") {
                Toggle("Rechazo de palma (PencilKit)", isOn: $appSettings.settings.palmRejection)
                Toggle("Formas automáticas", isOn: $appSettings.settings.shapeRecognition)
                Toggle("Mostrar números de página", isOn: $appSettings.settings.showPageNumbers)
                Text("En iOS la tinta usa el motor nativo PencilKit: Apple Pencil, presión, inclinación, goma, lazo y regla funcionan con las herramientas nativas.")
                    .font(.footnote)
                    .foregroundColor(.secondary)
            }
        }
        .navigationTitle("Escritura y papel")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct DataSettingsView: View {
    @ObservedObject var store: LibraryStore
    @EnvironmentObject var appSettings: AppSettings
    @State private var showExporter = false
    @State private var showImporter = false
    @State private var exported: ExportedFile? = nil
    @State private var status: String? = nil

    var body: some View {
        Form {
            Section("Copia de seguridad") {
                Button {
                    exportBackup()
                } label: {
                    Label("Exportar copia de seguridad", systemImage: "square.and.arrow.up")
                }
                Button {
                    showImporter = true
                } label: {
                    Label("Restaurar copia de seguridad", systemImage: "square.and.arrow.down")
                }
                if let status {
                    Text(L(status))
                        .font(.footnote)
                        .foregroundColor(status.contains("Error") || status.contains("No se pudo") || status.contains("válido") ? .red : Color(hex: "#274F91"))
                }
            }
            Section("Dispositivo") {
                TextField("Nombre de este dispositivo", text: $appSettings.settings.sync.deviceName)
                LabeledContent("PDF guardados", value: "\(store.library.pdfs.count)")
                LabeledContent("Cuadernos", value: "\(store.library.notebooks.count)")
                LabeledContent("Páginas", value: "\(store.library.pages.count)")
            }
        }
        .navigationTitle("Datos y dispositivo")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $exported) { file in
            ShareSheet(items: [file.url])
        }
        .fileImporter(isPresented: $showImporter, allowedContentTypes: [.json, .data]) { result in
            handleBackupImport(result)
        }
    }

    private func exportBackup() {
        guard let data = store.exportBackupData() else {
            status = "No se pudo exportar la copia."
            return
        }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("BestNotesExports", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let name = "BestNotes-\(Int(Date().timeIntervalSince1970)).bestnotes"
        let url = dir.appendingPathComponent(name)
        do {
            try data.write(to: url, options: .atomic)
            exported = ExportedFile(url: url)
            status = "Copia exportada"
        } catch {
            status = "No se pudo exportar la copia."
        }
    }

    private func handleBackupImport(_ result: Result<URL, Error>) {
        switch result {
        case .failure:
            status = "No se pudo abrir el archivo."
        case .success(let url):
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            do {
                let data = try Data(contentsOf: url)
                let merged = try store.importBackupData(data)
                status = Lf("Copia importada · %lld elementos", merged)
            } catch {
                status = "Archivo de copia no válido."
            }
        }
    }
}
