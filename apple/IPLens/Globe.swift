import SwiftUI

struct Globe: View {
    let exit: ExitInfo?
    private static let rows: [[Int]] = {
        guard let url = Bundle.main.url(forResource: "land-runs", withExtension: "json"),
            let data = try? Data(contentsOf: url),
            let rows = try? JSONDecoder().decode([[Int]].self, from: data)
        else { return [] }
        return rows
    }()

    var body: some View {
        Canvas { context, size in
            let r = min(size.width, size.height) * 0.435
            let center = CGPoint(x: size.width / 2, y: size.height / 2)
            let lat = exit?.latitude ?? 26
            let lon = exit?.longitude ?? 120
            let rad = Double.pi / 180
            let tilt = (lat * 0.6 + 7) * rad
            func projected(_ a: Double, _ b: Double) -> (CGPoint, Double) {
                let p = a * rad
                let d = (b - lon - 17) * rad
                let front = cos(p) * cos(d)
                let x = cos(p) * sin(d)
                let y = front * sin(tilt) - sin(p) * cos(tilt)
                let z = front * cos(tilt) + sin(p) * sin(tilt)
                let point = CGPoint(
                    x: center.x + r * (x * 0.98 + y * 0.19),
                    y: center.y + r * (y * 0.98 - x * 0.19))
                return (point, z)
            }
            func circle(_ at: CGPoint, _ radius: CGFloat) -> Path {
                Path(ellipseIn: CGRect(x: at.x - radius, y: at.y - radius, width: 2 * radius, height: 2 * radius))
            }
            let mist = Gradient(stops: [
                .init(color: Color.white.opacity(0.01), location: 0),
                .init(color: Color.white.opacity(0.085), location: 0.86),
                .init(color: Color.white.opacity(0), location: 1),
            ])
            context.fill(
                circle(center, r * 1.15),
                with: .radialGradient(mist, center: center, startRadius: 0, endRadius: r * 1.15))
            context.stroke(circle(center, r), with: .color(.white.opacity(0.32)), lineWidth: 0.6)
            var grid = Path()
            for line in -6...6 {
                for meridian in [true, false] {
                    var visible = false
                    for t in stride(from: -180, through: 180, by: 4) {
                        let a = meridian ? Double(t) / 2 : Double(line) * 24
                        let b = meridian ? Double(line) * 30 : Double(t)
                        if abs(a) > 90 { continue }
                        let (pt, z) = projected(a, b)
                        if z > 0 {
                            if visible { grid.addLine(to: pt) } else { grid.move(to: pt) }
                        }
                        visible = z > 0
                    }
                }
            }
            context.stroke(grid, with: .color(.white.opacity(0.15)), lineWidth: 0.45)
            var dots = Path()
            let count = Double(Self.rows.count)
            for (i, span) in Self.rows.enumerated() {
                let latitude = 90 - (Double(i) + 0.5) * 180 / count
                let n = (count * 2 * cos(latitude * rad)).rounded()
                guard n > 0 else { continue }
                for j in stride(from: 0, to: span.count - 1, by: 2) {
                    for k in span[j]..<span[j + 1] {
                        let longitude = (Double(k) + (i % 2 == 0 ? 0.25 : 0.75)) * 360 / n - 180
                        let (pt, z) = projected(latitude, longitude)
                        if z > 0.08 { dots.addPath(circle(pt, r * (0.003 + 0.005 * z))) }
                    }
                }
            }
            context.fill(dots, with: .color(Color.warm.opacity(0.82)))
            if exit?.latitude != nil && exit?.longitude != nil {
                let (point, _) = projected(lat, lon)
                for delta in [(-38.0, -25.0), (72.0, 19.0), (37.0, -46.0)] {
                    let (end, z) = projected(max(-70, min(70, lat + delta.1)), lon + delta.0)
                    if z <= 0 { continue }
                    var path = Path()
                    path.move(to: point)
                    path.addQuadCurve(
                        to: end, control: CGPoint(x: (end.x + point.x) / 2, y: min(end.y, point.y) - r * 0.46))
                    context.stroke(path, with: .color(Color.apricot.opacity(0.8)), lineWidth: 0.8)
                    context.fill(circle(end, 2), with: .color(.apricot))
                }
                context.fill(
                    circle(point, 15),
                    with: .radialGradient(
                        Gradient(colors: [.orange, .orange.opacity(0)]), center: point, startRadius: 1, endRadius: 15))
                context.fill(circle(point, 3.8), with: .color(.apricot))
                context.stroke(circle(point, 4.2), with: .color(.white), lineWidth: 1.3)
                context.stroke(circle(point, 7.5), with: .color(.apricot), lineWidth: 0.9)
            }
        }
        .accessibilityHidden(true)
    }
}
