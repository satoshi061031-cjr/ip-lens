import SwiftUI

extension Color {
    init(_ value: Int) {
        self.init(
            .sRGB, red: Double((value >> 16) & 255) / 255, green: Double((value >> 8) & 255) / 255,
            blue: Double(value & 255) / 255)
    }
    static let ash = Color(0x161615)
    static let panel = Color(0x232321)
    static let warm = Color(0xf6f5f1)
    static let quiet = Color(0xb2b1ab)
    static let apricot = Color(0xf29b73)
    static let mintLeaf = Color(0x80d6ac)
    static let rule = Color(0x393936)
}

extension Tone {
    var color: Color {
        switch self {
        case .muted: return .quiet
        case .warning: return Color(0xf0c479)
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
            .background(name == "tiktok" ? Color.warm : .clear, in: RoundedRectangle(cornerRadius: 5))
            .accessibilityHidden(true)
    }
}
