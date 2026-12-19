import Foundation
import UIKit
import AVFoundation

// MARK: - AI client (bring your own key)

struct AIError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

enum AIPrompts {
    static let summarySystem = "Eres un asistente de estudio. Resume en el idioma del texto original, con títulos cortos y viñetas. Destaca definiciones, fórmulas y fechas. Máximo 220 palabras."
    static let editSystem = "Corrige la ortografía, la gramática y mejora la claridad manteniendo el significado y el idioma original. Devuelve solo el texto corregido, sin comentarios."

    static func defaultSystem(language: String) -> String {
        if language == "en" {
            return "You are the AI assistant built into BestNotes, a notes app. Answer clearly, helpfully and concisely. Use the provided note context when asked to summarize, organize or explain notes. Use Markdown when it improves readability."
        }
        return "Eres el asistente de IA integrado en BestNotes, una app de notas y apuntes. Responde en español, de forma clara, útil y concisa. Cuando el usuario pida resumir, organizar o explicar sus notas, usa el contexto proporcionado. Usa Markdown cuando ayude a la legibilidad."
    }
}

enum AIClient {
    static let providers = ["openai", "anthropic", "google", "openrouter", "custom"]

    static func label(_ provider: String) -> String {
        switch provider {
        case "anthropic": return "Anthropic (Claude)"
        case "google": return "Google Gemini"
        case "openrouter": return "OpenRouter"
        case "custom": return "Compatible OpenAI"
        default: return "OpenAI"
        }
    }

    static func models(_ provider: String) -> [String] {
        switch provider {
        case "anthropic": return ["claude-sonnet-4-5", "claude-haiku-4-5", "claude-opus-4-1", "claude-3-5-sonnet-latest"]
        case "google": return ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.5-flash-lite", "gemini-2.0-flash"]
        case "openrouter": return ["openai/gpt-4o-mini", "anthropic/claude-sonnet-4.5", "google/gemini-2.5-flash", "meta-llama/llama-3.3-70b-instruct"]
        case "custom": return ["llama3.2", "qwen2.5", "mistral"]
        default: return ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1", "o4-mini"]
        }
    }

    static func defaultBase(_ provider: String) -> String {
        switch provider {
        case "anthropic": return "https://api.anthropic.com/v1"
        case "google": return "https://generativelanguage.googleapis.com/v1beta"
        case "openrouter": return "https://openrouter.ai/api/v1"
        case "custom": return ""
        default: return "https://api.openai.com/v1"
        }
    }

    struct Message {
        let role: String
        let content: String
    }

    static func chat(ai: AISettingsData, messages: [Message], maxTokens: Int = 1200, temperature: Double = 0.7) async throws -> String {
        if ai.apiKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && ai.provider != "custom" {
            throw AIError(message: "Añade tu API key en Ajustes → IA")
        }
        let rawBase = ai.baseUrl.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? defaultBase(ai.provider) : ai.baseUrl
        let base = rawBase.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard !base.isEmpty else { throw AIError(message: "Configura la URL base del proveedor") }

        if ai.provider == "anthropic" {
            let system = messages.filter { $0.role == "system" }.map { $0.content }.joined(separator: "\n\n")
            var body: [String: Any] = [
                "model": ai.model,
                "max_tokens": maxTokens,
                "temperature": temperature,
                "messages": messages.filter { $0.role != "system" }.map { ["role": $0.role, "content": $0.content] },
            ]
            if !system.isEmpty { body["system"] = system }
            let json = try await request(url: "\(base)/messages", headers: [
                "Content-Type": "application/json",
                "x-api-key": ai.apiKey,
                "anthropic-version": "2023-06-01",
            ], body: body)
            let content = json["content"] as? [[String: Any]] ?? []
            return content.filter { ($0["type"] as? String) == "text" }.compactMap { $0["text"] as? String }.joined()
        }

        if ai.provider == "google" {
            let system = messages.filter { $0.role == "system" }.map { $0.content }.joined(separator: "\n\n")
            let contents = messages.filter { $0.role != "system" }.map { m -> [String: Any] in
                return [
                    "role": m.role == "assistant" ? "model" : "user",
                    "parts": [["text": m.content]],
                ]
            }
            var body: [String: Any] = [
                "contents": contents,
                "generationConfig": ["temperature": temperature, "maxOutputTokens": maxTokens],
            ]
            if !system.isEmpty {
                body["systemInstruction"] = ["parts": [["text": system]]]
            }
            let encodedModel = ai.model.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? ai.model
            let encodedKey = ai.apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ai.apiKey
            let json = try await request(url: "\(base)/models/\(encodedModel):generateContent?key=\(encodedKey)", headers: ["Content-Type": "application/json"], body: body)
            let candidates = json["candidates"] as? [[String: Any]] ?? []
            let parts = (candidates.first?["content"] as? [String: Any])?["parts"] as? [[String: Any]] ?? []
            return parts.compactMap { $0["text"] as? String }.joined()
        }

        var headers = ["Content-Type": "application/json"]
        if !ai.apiKey.isEmpty { headers["Authorization"] = "Bearer \(ai.apiKey)" }
        if ai.provider == "openrouter" {
            headers["HTTP-Referer"] = "https://bestnotes.app"
            headers["X-Title"] = "BestNotes"
        }
        let body: [String: Any] = [
            "model": ai.model,
            "messages": messages.map { ["role": $0.role, "content": $0.content] },
            "temperature": temperature,
            "max_tokens": maxTokens,
            "stream": false,
        ]
        let json = try await request(url: "\(base)/chat/completions", headers: headers, body: body)
        let choices = json["choices"] as? [[String: Any]] ?? []
        let message = choices.first?["message"] as? [String: Any]
        return message?["content"] as? String ?? ""
    }

    private static func request(url: String, headers: [String: String], body: [String: Any]) async throws -> [String: Any] {
        guard let endpoint = URL(string: url) else { throw AIError(message: "URL del proveedor no válida") }
        var req = URLRequest(url: endpoint)
        req.httpMethod = "POST"
        req.timeoutInterval = 90
        headers.forEach { req.setValue($0.value, forHTTPHeaderField: $0.key) }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        guard (200...299).contains(status) else {
            var message = "Error \(status)"
            if let err = json["error"] as? [String: Any], let m = err["message"] as? String { message = m }
            else if let m = json["message"] as? String { message = m }
            else if let m = json["error"] as? String { message = m }
            throw AIError(message: message)
        }
        return json
    }

    static func testConnection(ai: AISettingsData) async throws -> String {
        let reply = try await chat(ai: ai, messages: [
            Message(role: "system", content: "Responde solo con la palabra OK."),
            Message(role: "user", content: "ping"),
        ], maxTokens: 10)
        return reply.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "OK" : reply.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func summarize(ai: AISettingsData, text: String) async throws -> String {
        try await chat(ai: ai, messages: [
            Message(role: "system", content: AIPrompts.summarySystem + "\n" + AIPrompts.defaultSystem(language: ai.language)),
            Message(role: "user", content: "Resume estas notas:\n\n" + String(text.prefix(14000))),
        ], maxTokens: 900)
    }

    static func edit(ai: AISettingsData, text: String) async throws -> String {
        try await chat(ai: ai, messages: [
            Message(role: "system", content: AIPrompts.editSystem),
            Message(role: "user", content: String(text.prefix(14000))),
        ], maxTokens: 1600)
    }

    static func translate(ai: AISettingsData, text: String, language: String) async throws -> String {
        try await chat(ai: ai, messages: [
            Message(role: "system", content: "Traduce al \(language). Devuelve solo la traducción."),
            Message(role: "user", content: String(text.prefix(14000))),
        ], maxTokens: 1800)
    }

    static func ask(ai: AISettingsData, question: String, context: String) async throws -> String {
        let system = AIPrompts.defaultSystem(language: ai.language) + (ai.systemPrompt.isEmpty ? "" : "\n" + ai.systemPrompt)
        let user = context.isEmpty ? question : "Contexto de mis apuntes:\n\n\(String(context.prefix(12000)))\n\nPregunta: \(question)"
        return try await chat(ai: ai, messages: [Message(role: "system", content: system), Message(role: "user", content: user)], maxTokens: 1400)
    }
}

// MARK: - Audio recording and playback

final class AudioManager: NSObject, ObservableObject, AVAudioPlayerDelegate {
    @Published var isRecording = false
    @Published var elapsed = 0
    @Published var playingId: String? = nil
    @Published var errorMessage: String? = nil

    private var recorder: AVAudioRecorder?
    private var player: AVAudioPlayer?
    private var timer: Timer?
    private var startedAt = Date()
    private var pendingSave: ((AudioRecordingData) -> Void)?
    private var recordingTitle = "Grabación"

    func toggleRecording(title: String, onSaved: @escaping (AudioRecordingData) -> Void) {
        if isRecording {
            stopRecording()
            return
        }
        let session = AVAudioSession.sharedInstance()
        session.requestRecordPermission { [weak self] granted in
            DispatchQueue.main.async {
                guard let self else { return }
                if granted {
                    self.recordingTitle = title
                    self.pendingSave = onSaved
                    self.beginRecording()
                } else {
                    self.errorMessage = "Activa el permiso de micrófono en Ajustes para grabar audio."
                }
            }
        }
    }

    private func beginRecording() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
            try session.setActive(true)
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("rec-\(UUID().uuidString).m4a")
            let settings: [String: Any] = [
                AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
                AVSampleRateKey: 44100,
                AVNumberOfChannelsKey: 1,
                AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue,
            ]
            let rec = try AVAudioRecorder(url: url, settings: settings)
            recorder = rec
            rec.record()
            startedAt = Date()
            elapsed = 0
            isRecording = true
            timer?.invalidate()
            timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
                guard let self else { return }
                self.elapsed = Int(Date().timeIntervalSince(self.startedAt))
            }
        } catch {
            errorMessage = Lf("No se pudo iniciar la grabación: %@", error.localizedDescription)
        }
    }

    private func stopRecording() {
        timer?.invalidate()
        timer = nil
        guard let rec = recorder else { return }
        rec.stop()
        let duration = Date().timeIntervalSince(startedAt)
        let url = rec.url
        recorder = nil
        isRecording = false
        if let data = try? Data(contentsOf: url), !data.isEmpty {
            let recording = AudioRecordingData(
                id: UUID().uuidString.lowercased(),
                title: recordingTitle,
                dataUrl: MediaUtils.dataUrl(from: data, mime: "audio/mp4"),
                duration: duration,
                createdAt: Int64(Date().timeIntervalSince1970 * 1000)
            )
            pendingSave?(recording)
        }
        pendingSave = nil
        try? FileManager.default.removeItem(at: url)
    }

    func togglePlayback(_ recording: AudioRecordingData) {
        if playingId == recording.id {
            stopPlayback()
            return
        }
        stopPlayback()
        guard let data = MediaUtils.decodeDataUrl(recording.dataUrl) else {
            errorMessage = "La grabación está dañada."
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default)
            try session.setActive(true)
            let p = try AVAudioPlayer(data: data)
            p.delegate = self
            p.prepareToPlay()
            p.play()
            player = p
            playingId = recording.id
        } catch {
            errorMessage = "No se pudo reproducir el audio."
        }
    }

    func stopPlayback() {
        player?.stop()
        player = nil
        playingId = nil
    }

    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        DispatchQueue.main.async {
            self.playingId = nil
            self.player = nil
        }
    }
}
