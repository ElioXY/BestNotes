import Foundation
import SwiftUI

/// Localized text for a Spanish key. Translations live in en.lproj/es.lproj Localizable.strings,
/// generated from the shared Kotlin table (AppStrings) so Android and iOS use the same words.
func L(_ key: String) -> String {
    NSLocalizedString(key, comment: "")
}

/// Localized pattern with arguments, for counted or runtime-built phrases
/// ("Página %lld de %lld", "Sincronizado · %lld descargados, %lld enviados"...).
func Lf(_ key: String, _ args: CVarArg...) -> String {
    String(format: L(key), locale: Locale.current, arguments: args)
}
