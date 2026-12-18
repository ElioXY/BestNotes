import Foundation
import SwiftUI

/// App preferences persisted in UserDefaults (AI keys, sync session, paper defaults).
final class AppSettings: ObservableObject {
    @Published var settings: SettingsData {
        didSet { persist() }
    }

    private let defaults = UserDefaults.standard
    private let key = "bestnotes.settings.v2"

    init() {
        if let data = defaults.data(forKey: key),
           let decoded = try? JSONDecoder().decode(SettingsData.self, from: data) {
            settings = decoded
        } else {
            settings = SettingsData()
        }
        if settings.sync.deviceId.isEmpty {
            settings.sync.deviceId = UUID().uuidString.lowercased()
            persist()
        }
    }

    private func persist() {
        if let data = try? JSONEncoder().encode(settings) {
            defaults.set(data, forKey: key)
        }
    }

    var preferredScheme: ColorScheme? {
        switch settings.theme {
        case "light": return .light
        case "dark": return .dark
        default: return nil
        }
    }
}
