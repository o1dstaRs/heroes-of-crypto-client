import SwiftUI

struct CombatMedallion: View {
    let asset: String
    let symbol: String
    let side: CGFloat
    let unavailable: Bool

    @Environment(\.displayScale) private var displayScale

    var body: some View {
        let pixels = max(1, Int((side * displayScale).rounded(.up)))
        let art = Group {
            if let bitmap = BattleResources.scaledIcon(asset, pixelSide: pixels) {
                Image(decorative: bitmap, scale: displayScale)
                    .resizable()
                    .interpolation(.high)
            } else {
                SidebarIcon(asset: asset, symbol: symbol)
            }
        }
        art
            .frame(width: side, height: side)
            .overlay {
                if unavailable {
                    Color.black.opacity(0.18).mask { face }
                } else {
                    art.mask { face }.opacity(0.36).blendMode(.screen)
                }
            }
            .compositingGroup()
            .accessibilityHidden(true)
    }

    // Confine the lighting to the symbol and face so the bronze bezel keeps its finish.
    private var face: some View {
        RadialGradient(stops: [.init(color: .white, location: 0.78), .init(color: .clear, location: 1)],
                       center: .center, startRadius: 0, endRadius: side * 0.39)
    }
}
