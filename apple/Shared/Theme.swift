import SwiftUI
#if os(iOS)
    import UIKit
#else
    import AppKit
#endif

enum LensAppearance: String, CaseIterable {
    case system, light, dark

    var scheme: ColorScheme? {
        switch self {
        case .system: return nil
        case .light: return .light
        case .dark: return .dark
        }
    }

    func title(in language: Language) -> String {
        switch self {
        case .system: return language.resolvesToEnglish() ? "System" : "跟随系统"
        case .light: return language.resolvesToEnglish() ? "Light" : "浅色"
        case .dark: return language.resolvesToEnglish() ? "Dark" : "深色"
        }
    }
}

extension Color {
    init(_ value: Int) {
        self.init(
            .sRGB, red: Double((value >> 16) & 255) / 255, green: Double((value >> 8) & 255) / 255,
            blue: Double(value & 255) / 255)
    }
    static func pair(_ light: Int, _ dark: Int) -> Color {
        #if os(iOS)
            return Color(uiColor: UIColor { traits in
                UIColor(Color(traits.userInterfaceStyle == .dark ? dark : light))
            })
        #else
            return Color(nsColor: NSColor(name: nil) { appearance in
                NSColor(Color(appearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? dark : light))
            })
        #endif
    }
    static let ash = Color.pair(0xf7f8f9, 0x0d0e10)
    static let panel = Color.pair(0xffffff, 0x191a1d)
    static let warm = Color.pair(0x181a1d, 0xf1f2f4)
    static let quiet = Color.pair(0x626770, 0xa3a7ae)
    static let apricot = Color.pair(0x5053be, 0xaaaefa)
    static let mintLeaf = Color.pair(0x15735b, 0x78caaa)
    static let rule = Color.pair(0xe2e4e8, 0x2b2d31)
}

extension Tone {
    var color: Color {
        switch self {
        case .muted: return .quiet
        case .warning: return Color.pair(0x965409, 0xffd083)
        case .good: return .mintLeaf
        }
    }
}

struct Mark: View {
    let name: String
    var size: CGFloat = 22
    var image: Image {
        #if os(macOS)
            if let path = Bundle.main.url(forResource: name, withExtension: "png"), let pic = NSImage(contentsOf: path)
            {
                return Image(nsImage: pic)
            }
        #endif
        return Image(name)
    }
    var body: some View {
        image.renderingMode(["openai", "x", "github", "wikipedia"].contains(name) ? .template : .original)
            .resizable().scaledToFit().frame(width: size, height: size)
            .foregroundStyle(Color.warm)
            .background(name == "tiktok" ? Color.white : .clear, in: RoundedRectangle(cornerRadius: 5))
            .accessibilityHidden(true)
    }
}
