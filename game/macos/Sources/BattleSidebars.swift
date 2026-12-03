import SwiftUI

struct SidebarLayout {
    let width: CGFloat
    let height: CGFloat
    let controlSize: CGFloat

    init(viewport: CGSize) {
        let legacyWidth = ((viewport.width - min(viewport.width, viewport.height)) / 2).rounded()
        width = max((legacyWidth * 0.85).rounded(), min(256, (viewport.width / 4).rounded(.down)))
        height = viewport.height
        controlSize = (57 * min(viewport.width / 1366, viewport.height / 768)).rounded()
    }

    var sideInset: CGFloat { min(20, max(10, (width * 0.045).rounded())) }
    var leftInset: CGFloat { min(13, max(6, (width * 0.0245).rounded())) }
    var combatTop: CGFloat { ((min(24, max(12, (height * 0.022).rounded())) - 4) / 2).rounded() + 4 }
    var combatHeight: CGFloat { controlSize * 6 + 40 }
    var portraitWidth: CGFloat { width - 2 * leftInset }
    @MainActor var portraitHeight: CGFloat { min(portraitWidth / SidebarPortraits.aspect, height * 0.53) }
}

struct LeftBattleSidebar: View {
    let model: SkirmishModel
    let battle: BattleView
    let layout: SidebarLayout

    var body: some View {
        let playback = model.sidebarPlayback
        let displayedTurn = playback?.battle ?? battle
        let focus = model.pinnedStackID ?? model.inspected ?? displayedTurn.active
        let rosterPreview = model.rosterInspectionStack
        let preloadedNames = (battle.started ? battle.turnOrder : battle.stacks).prefix(2).map(\.name)
        VStack(spacing: 0) {
            if let stack = rosterPreview ?? displayedTurn.stacks.first(where: { $0.id == focus })
                ?? battle.stacks.first(where: { $0.id == focus }) {
                portrait(stack, fromRoster: rosterPreview != nil,
                         animated: rosterPreview == nil || rosterPreview?.name == model.pendingCreature?.name)
                    .frame(height: layout.portraitHeight)
                ScrollView {
                    BattleUnitDetails(stack: stack, width: layout.width)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.top, 1)
                }
                .scrollBounceBehavior(.basedOnSize)
            } else {
                Spacer(minLength: 0)
            }
            if battle.started {
                if let active = displayedTurn.activeStack {
                    let window = playback == nil ? model.turnWindow : playback?.window
                    BattleTurnFooter(active: active, queue: displayedTurn.turnOrder, lap: displayedTurn.lap,
                                     window: window,
                                     pausedAt: playback?.pausedAt, width: layout.portraitWidth,
                                     requestTime: model.canRequestTime ? { model.requestTime(for: window?.key) } : nil,
                                     queueScrollEnabled: !model.spellbookOpen && !model.showsFightResults,
                                     inspect: model.select)
                }
            } else {
                SandboxStartControls(model: model)
            }
        }
        .padding(.horizontal, layout.leftInset)
        .frame(maxHeight: .infinity)
        .foregroundStyle(BattlePalette.parchment)
        .task(id: preloadedNames) {
            for name in preloadedNames {
                if Task.isCancelled { break }
                _ = await BattleResources.loadSidebarPortrait(for: name, priority: .utility)
            }
        }
    }

    private func portrait(_ stack: Stack, fromRoster: Bool, animated: Bool) -> some View {
        let width = layout.portraitWidth
        let flagWidth = width * 0.94
        let alive = CGFloat(stack.amount) / CGFloat(max(1, stack.amount + stack.losses))
        let plaqueColor = fromRoster ? BattlePalette.bronze : BattlePalette.cloth(stack.team)
        return ZStack(alignment: .bottom) {
            SidebarTurnPortrait(subject: .init(name: stack.name, team: fromRoster ? nil : stack.team), playing: animated)
                .frame(width: width, height: layout.portraitHeight)
            VStack(spacing: 0) {
                Text(LocalizedStringKey(stack.name.uppercased()))
                    .font(BattleResources.display(13.5)).tracking(0.9)
                    .lineLimit(1).minimumScaleFactor(0.65)
                    .foregroundStyle(BattlePalette.color(0xecd198))
                    .frame(width: flagWidth, height: 20)
                    .background {
                        ZStack {
                            if !fromRoster, let cloth = BattleResources.nameFlag(stack.team, filled: true) {
                                if let empty = BattleResources.nameFlag(stack.team, filled: false) {
                                    Image(decorative: empty, scale: 1).resizable()
                                }
                                Image(decorative: cloth, scale: 1).resizable()
                                    .mask(alignment: .leading) { Rectangle().frame(width: flagWidth * alive) }
                            } else {
                                LinearGradient(colors: [plaqueColor, .black, plaqueColor],
                                               startPoint: .leading, endPoint: .trailing)
                            }
                        }
                        .opacity(0.875)
                    }
                    .shadow(color: .black.opacity(0.85), radius: 1)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                stats(stack)
            }
        }
        .clipped()
    }

    private func stats(_ stack: Stack) -> some View {
        let items = BattleUnitStat.rows(for: stack)
        let rowHeight: CGFloat = layout.height >= 800 ? 30 : 23
        let gap: CGFloat = layout.height >= 800 ? 8 : 4
        let columns = Array(repeating: GridItem(.flexible(minimum: 0), spacing: 8), count: 3)
        return LazyVGrid(columns: columns, spacing: gap) {
            ForEach(0..<items.count, id: \.self) { index in
                let row = items[index]
                HStack(spacing: 3) {
                    ForEach(row, id: \.icon) { stat in
                        HStack(spacing: 3) {
                            SidebarIcon(asset: "stat_\(stat.icon)", symbol: stat.symbol)
                                .frame(width: row.count == 1 ? 17 : 12, height: 17)
                            Text(stat.value)
                                .font(.system(size: 11)).monospacedDigit()
                                .foregroundStyle(BattlePalette.statText)
                                .lineLimit(1).minimumScaleFactor(0.7)
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(Text(LocalizedStringKey(stat.label)))
                        .accessibilityValue(stat.value)
                        .unitInspectionHover(stat.detail)
                    }
                }
                .frame(maxWidth: .infinity).frame(height: rowHeight)
                .background(.black.opacity(0.35), in: RoundedRectangle(cornerRadius: 5))
                .overlay {
                    RoundedRectangle(cornerRadius: 5).strokeBorder(BattlePalette.bronze.opacity(0.24))
                        .allowsHitTesting(false)
                }
            }
        }
        .frame(height: 3 * rowHeight + 2 * gap, alignment: .top)
        .padding(.horizontal, 5)
        .padding(.vertical, layout.height >= 800 ? 10 : 7)
        .background(LinearGradient(colors: [.black.opacity(0.63), .black.opacity(0.78), .black.opacity(0.45)],
                                   startPoint: .top, endPoint: .bottom))
    }

}

private struct SidebarTurnPortrait: View {
    let subject: SidebarPortraitHandoff.Subject
    let playing: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var handoff = SidebarPortraitHandoff()

    var body: some View {
        let front = handoff.layers.last?.id
        ZStack {
            BattlePalette.color(0x090806)
            ForEach(handoff.layers) { layer in
                CreaturePortrait(name: layer.subject.name, team: layer.subject.team, inspector: true,
                                 sidebarArtwork: layer.artwork, sidebarPlayback: playing && layer.id == front)
                    .compositingGroup()
                    .transition(.asymmetric(insertion: .opacity, removal: .identity))
            }
        }
        .task(id: subject) {
            guard handoff.layers.last?.subject != subject else { return }
            let artwork = await BattleResources.loadSidebarPortrait(for: subject.name)
            guard !Task.isCancelled else { return }
            let layer = SidebarPortraitHandoff.Layer(subject: subject, artwork: artwork)
            if reduceMotion || handoff.layers.isEmpty {
                handoff.show(layer, crossfade: false)
            } else {
                withAnimation(.easeInOut(duration: 0.16), completionCriteria: .logicallyComplete) {
                    handoff.show(layer, crossfade: true)
                } completion: {
                    handoff.finishFade(to: layer.id)
                }
            }
        }
        .accessibilityHidden(true)
    }
}

struct RightBattleSidebar: View {
    let model: SkirmishModel
    let battle: BattleView
    let layout: SidebarLayout
    let canPlaceRosterCreature: Bool
    let shortcutsEnabled: Bool
    let openRanked: () -> Void
    let inviteFriend: () -> Void
    let closeSandbox: () -> Void
    @State private var splitCount = 1
    @State private var hourglassRotation = 0.0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var splitAmount: Binding<Int> {
        Binding {
            let amount = model.selectedDeploymentStack?.amount ?? 1
            return min(max(1, amount - 1), max(1, splitCount))
        } set: { splitCount = $0 }
    }

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            if battle.started {
                VStack(spacing: 9) {
                    HStack(alignment: .top, spacing: 6) {
                        controls
                        damagePanel
                    }
                    .frame(height: layout.combatHeight, alignment: .top)
                    battleLog
                    if model.fightSummary != nil && !model.showsFightResults && !model.isAnimating && !model.isReplaying {
                        BattlePlate("FIGHT RESULTS", height: 30, tint: nil) { model.setFightResultsVisible(true) }
                    }
                }
                .padding(.leading, layout.sideInset - 6)
                .padding(.trailing, layout.sideInset + 4)
                .padding(.top, layout.combatTop)
                .padding(.bottom, 114)
                systemControls
                    .padding(.trailing, layout.sideInset + 4)
                    .padding(.bottom, 16)
            } else {
                VStack(spacing: 8) {
                    SandboxPlacementSidebar(model: model, battle: battle, compact: layout.height <= 800,
                                            canPlaceRosterCreature: canPlaceRosterCreature, splitAmount: splitAmount)
                        .padding(.horizontal, layout.sideInset)
                        .padding(.top, 24)
                        .frame(maxHeight: .infinity, alignment: .top)
                    placementFooter
                }
            }
        }
        .overlay(alignment: .topTrailing) {
            HStack(spacing: 8) {
                BattleCornerButton(label: "Start over", artwork: .startOver, hint: "Clear the board and start a new sandbox") {
                    if battle.started { model.newBattle() } else { model.clearArmies() }
                }
                BattleCornerButton(label: "Close Sandbox", action: closeSandbox)
            }
            .padding(.top, max(0, 16 - layout.height * 0.02) + layout.height * 0.01)
            .padding(.trailing, 16)
        }
        .foregroundStyle(BattlePalette.parchment)
        .frame(maxHeight: .infinity)
        .onChange(of: battle.deploying) { splitCount = 1 }
        .onChange(of: battle.started) { _, started in
            if !started { hourglassRotation = 0 }
        }
        .background {
            if shortcutsEnabled {
                SandboxKeyboardShortcuts(perform: performShortcut).accessibilityHidden(true)
            }
        }
    }

    private var placementFooter: some View {
        let inset: CGFloat = 16
        // Match GameSystemControls on the web: 224 points for the center and 106.56 for each flank.
        let wrapsControls = layout.width - 2 * inset <= 224 + 2 * 106.56
        return VStack(alignment: .trailing, spacing: 8) {
            VStack(spacing: 6) {
                BattlePlate("PLAY RANKED", height: 36, tint: nil, action: openRanked)
                BattlePlate("INVITE A FRIEND", icon: "person.badge.plus", height: 27, tint: nil, action: inviteFriend)
            }
            .frame(maxWidth: 209)
            .frame(maxWidth: .infinity)
            .overlay(alignment: .bottomTrailing) {
                if !wrapsControls { systemControls }
            }
            if wrapsControls { systemControls }
        }
        .padding([.horizontal, .bottom], inset)
    }

    private var systemControls: some View {
        BattleSystemControls(effectsEnabled: model.effectsEnabled, toggleEffects: model.toggleEffects)
    }

    private func performShortcut(_ shortcut: SandboxShortcut) -> Bool {
        if battle.started {
            guard shortcut == .d, battle.playerTurn, !model.isAnimating else { return false }
            model.perform(.defend)
            return true
        }
        guard model.pendingCreature == nil, model.placingBarrel == nil,
              let stack = model.selectedDeploymentStack else { return false }
        switch shortcut {
        case .d: model.removeSelectedStack()
        case .s:
            guard stack.amount > 1 else { return false }
            model.duplicateSelectedStack(split: splitAmount.wrappedValue)
        case .c: model.duplicateSelectedStack()
        }
        return true
    }

    private var controls: some View {
        let displayedTurn = model.sidebarPlayback?.battle ?? battle
        let mode = displayedTurn.mode ?? .none
        let selectedSpell = displayedTurn.spell
        let waitDenied = displayedTurn.timeDenied == true
        return VStack(spacing: 8) {
            medallion("hourglass", label: "Wait", symbol: "hourglass", disabled: waitDenied || !displayedTurn.canWait,
                      rotation: hourglassRotation,
                      unavailableReason: waitDenied ? "Time Denial — an active holder prevents either side from using Hourglass." : nil) {
                withAnimation(reduceMotion ? nil : .timingCurve(0.25, 0.1, 0.25, 1, duration: 0.3)) {
                    hourglassRotation += 180
                }
                model.perform(.wait)
            }
            .keyboardShortcut("w", modifiers: [])
            .overlay {
                if waitDenied {
                    let side = max(1, layout.controlSize - 4)
                    Capsule()
                        .fill(BattlePalette.color(0xff5b50))
                        .frame(width: side * 0.76, height: max(2, side * 0.08))
                        .rotationEffect(.degrees(-45))
                        .shadow(color: BattlePalette.color(0x160603).opacity(0.8), radius: 1)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
            medallion("luck", label: "Defend", symbol: "shield", disabled: false) { model.perform(.defend) }
            medallion("next", label: "End turn", symbol: "forward.end", disabled: false) { model.perform(.endTurn) }
                .keyboardShortcut("e", modifiers: [])
            medallion("ai", label: "Autoplay AI", symbol: "brain.head.profile", disabled: battle.winner != nil || battle.stalled,
                      duringAutomation: true, active: model.autoplay, action: model.toggleAutoplay)
                .accessibilityValue(model.autoplay ? "On" : "Off")
            medallion(mode.icon, label: "Attack type · \(mode.title)", symbol: "scope", disabled: !displayedTurn.canCycle) {
                model.perform(.cycleAttack)
            }
            .keyboardShortcut("a", modifiers: [])
            .overlay(alignment: .bottom) {
                if displayedTurn.attackModes.count > 1 {
                    HStack(spacing: 2) {
                        ForEach(Array(displayedTurn.attackModes.enumerated()), id: \.offset) { _, choice in
                            SidebarIcon(asset: choice == mode ? "icon_active_option" : "icon_inactive_option",
                                        symbol: choice == mode ? "circle.fill" : "circle")
                                .frame(width: 11, height: 11)
                        }
                    }
                    .padding(.horizontal, 2)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
                }
            }
            medallion("spellbook", label: "Spellbook", symbol: "book", disabled: displayedTurn.spells.isEmpty,
                      selectedSpell: selectedSpell, action: model.toggleSpellbook)
                .keyboardShortcut("b", modifiers: [])
                .accessibilityValue(Text(LocalizedStringKey(selectedSpell?.name ?? "")))
        }
        .accessibilityIdentifier("CombatControls")
    }

    private func medallion(_ icon: String, label: String, symbol: String, disabled: Bool,
                           duringAutomation: Bool = false, active: Bool = false,
                           rotation: Double = 0, selectedSpell: BattleSpell? = nil,
                           unavailableReason: String? = nil,
                           action: @escaping () -> Void) -> some View {
        let unavailable = disabled || (!duringAutomation && (!battle.playerTurn || model.isAnimating))
        return Button(action: action) {
            CombatMedallion(asset: "combat_toolbar_ember_\(icon)", symbol: symbol,
                            side: max(1, layout.controlSize - 4), unavailable: unavailable,
                            selectedSpellIcon: selectedSpell.map { BattleResources.spellIconName($0.name) })
                .rotationEffect(.degrees(rotation))
                .frame(width: layout.controlSize, height: layout.controlSize)
                .contentShape(Circle())
        }
        .buttonStyle(BattleButtonStyle(magnifies: true))
        .overlay(alignment: .bottomTrailing) {
            if active {
                Text("ON").font(BattleResources.display(8)).tracking(0.8)
                    .foregroundStyle(BattlePalette.gold)
                    .padding(.horizontal, 5).padding(.vertical, 2)
                    .background(BattlePalette.color(0x122c17), in: Capsule())
                    .overlay { Capsule().strokeBorder(BattlePalette.bronze) }
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
        }
        .disabled(unavailable)
        .accessibilityLabel(label)
        .help(Text(LocalizedStringKey(unavailableReason ?? selectedSpell?.name ?? label)))
    }

    private var damagePanel: some View {
        let maximum = battle.damage.map(\.amount).max() ?? 1
        return VStack(spacing: 0) {
            HStack(alignment: .bottom, spacing: 7) {
                SidebarIcon(asset: "damage_analytics_icon", symbol: "chart.bar.xaxis")
                    .frame(width: min(39, layout.controlSize), height: min(39, layout.controlSize))
                Text("DAMAGE").font(BattleResources.display(17)).tracking(1.8)
                    .frame(maxWidth: .infinity)
                    .lineLimit(1).minimumScaleFactor(0.7)
                    .padding(.bottom, 4)
                    .accessibilityAddTraits(.isHeader)
            }
            .frame(height: 47, alignment: .bottom)
            Rectangle().fill(BattlePalette.bronze.opacity(0.55)).frame(height: 1)
                .accessibilityHidden(true)
            ScrollView {
                VStack(spacing: 8) {
                    ForEach(battle.damage) { row in
                        let tint = BattlePalette.team(row.team)
                        VStack(spacing: 6) {
                            HStack(spacing: 4) {
                                Text(LocalizedStringKey(row.name.uppercased())).lineLimit(1).minimumScaleFactor(0.75)
                                Spacer(minLength: 0)
                                Text(hudNumber(row.amount))
                            }
                            .font(BattleResources.display(10.5))
                            .foregroundStyle(tint)
                            GeometryReader { metric in
                                Rectangle().fill(tint)
                                    .frame(width: metric.size.width * row.amount / maximum)
                            }
                            .padding(2)
                            .frame(height: 10)
                            .background(BattlePalette.backdrop)
                            .overlay { Rectangle().strokeBorder(BattlePalette.bronze, lineWidth: 2) }
                            .padding(.horizontal, 4)
                        }
                        .frame(height: 45, alignment: .top)
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(.vertical, 10)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .foregroundStyle(BattlePalette.gold)
        .padding(.horizontal, 10)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { SidebarFrame() }
    }

    private var battleLog: some View {
        VStack(spacing: 4) {
            if let spell = battle.spell {
                spellTargeting(spell)
            }
            if let problem = model.problem {
                Text(LocalizedStringKey(problem)).font(.caption).foregroundStyle(BattlePalette.opponent)
            }
            BattleLogPane(lines: model.log)
                .frame(minHeight: 168, maxHeight: .infinity)
                .padding(.trailing, -15.72)
                .accessibilityIdentifier("BattleLog")
        }
        .frame(maxHeight: .infinity, alignment: .top)
    }

    private func spellTargeting(_ spell: BattleSpell) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(LocalizedStringKey(spell.name)).font(BattleResources.display(14)).foregroundStyle(BattlePalette.spell)
            if battle.fireWallAims != nil {
                Text(LocalizedStringKey(battle.spellCells.isEmpty ? "No legal targets." : "Aim at a tile. Press Shift to rotate.")).font(.caption)
                Button("Rotate", action: model.rotateFireWall)
                    .accessibilityLabel("Rotate Fire Wall")
            } else {
                Text(LocalizedStringKey(battle.spellCells.isEmpty ? "No legal targets." : "Choose a highlighted target.")).font(.caption)
            }
            Button("Cancel", action: model.cancelSpell)
        }
        .foregroundStyle(BattlePalette.parchment)
        .padding(8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.black.opacity(0.54))
    }

}

struct BattleSystemControls: View {
    let effectsEnabled: Bool
    let toggleEffects: () -> Void
    @Environment(\.displayScale) private var displayScale

    var body: some View {
        HStack(spacing: 8) {
            footerButton(effectsEnabled ? "ui_control_music_on_forged_bronze_v1" : "ui_control_music_muted_forged_bronze_v1",
                         symbol: effectsEnabled ? "speaker.wave.2" : "speaker.slash",
                         label: effectsEnabled ? "Mute sound effects" : "Unmute sound effects", action: toggleEffects)
            footerButton("ui_control_fullscreen_forged_bronze_v1", symbol: "arrow.up.left.and.arrow.down.right", label: "Toggle full screen") {
                GameWindow.toggleFullScreen()
            }
        }
        .accessibilityIdentifier("SystemControls")
    }

    private func footerButton(_ asset: String, symbol: String, label: String,
                              action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Group {
                if let art = BattleResources.scaledIcon(asset, pixelSide: Int((32 * displayScale).rounded())) {
                    Image(decorative: art, scale: displayScale)
                        .resizable()
                        .interpolation(.high)
                } else {
                    SidebarIcon(asset: asset, symbol: symbol)
                }
            }
            .frame(width: 32, height: 32)
            .frame(width: 35, height: 35)
            .contentShape(Circle())
        }
        .buttonStyle(BattleButtonStyle(magnifies: true))
        .accessibilityLabel(label)
        .help(label)
    }
}

struct BattleCornerButton: View {
    enum Artwork: String {
        case close = "ui_control_close_oxblood_bronze_v2"
        case startOver = "ui_control_start_over_oxblood_bronze_v2"

        var symbol: String { self == .close ? "xmark" : "arrow.counterclockwise" }
    }

    let label: String
    var artwork: Artwork = .close
    var hint: String? = nil
    var side: CGFloat = 32
    var shortcut: KeyboardShortcut? = nil
    let action: () -> Void
    @Environment(\.displayScale) private var displayScale

    var body: some View {
        Button(action: action) {
            Group {
                if let art = BattleResources.scaledIcon(artwork.rawValue, pixelSide: Int((side * displayScale).rounded())) {
                    Image(decorative: art, scale: displayScale).resizable().interpolation(.high)
                } else {
                    SidebarIcon(asset: artwork.rawValue, symbol: artwork.symbol)
                }
            }
            .frame(width: side, height: side)
            .contentShape(Rectangle())
        }
        .buttonStyle(BattleButtonStyle(magnifies: true))
        .keyboardShortcut(shortcut)
        .accessibilityLabel(LocalizedStringKey(label))
        .help(LocalizedStringKey(hint ?? label))
    }
}

struct BattleButtonStyle: ButtonStyle {
    var magnifies = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label.modifier(BattleHoverFeedback(pressed: configuration.isPressed, magnifies: magnifies))
    }
}

struct BattleHoverFeedback: ViewModifier {
    var pressed = false
    var magnifies = false
    @State private var hovered = false
    @Environment(\.isEnabled) private var enabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        let highlight = enabled && hovered
        let scale = pressed ? 0.96 : highlight ? 1.05 : 1
        content
            .brightness(pressed && enabled ? 0.16 : highlight ? 0.12 : 0)
            .scaleEffect(magnifies && !reduceMotion ? scale : 1)
            .onHover { hovered = $0 }
            .modifier(SandboxCursorTarget(hovering: highlight))
            .animation(reduceMotion ? nil : .easeOut(duration: 0.13), value: highlight)
    }
}

struct BattlePlate: View {
    let title: String
    let icon: String?
    let height: CGFloat
    let tint: Color?
    let action: () -> Void

    init(_ title: String, icon: String? = nil, height: CGFloat = 44,
         tint: Color? = BattlePalette.color(0x185c27), action: @escaping () -> Void) {
        self.title = title
        self.icon = icon
        self.height = height
        self.tint = tint
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if let icon { Image(systemName: icon) }
                if !title.isEmpty {
                    Text(LocalizedStringKey(title)).tracking(1.1).font(BattleResources.display(height < 34 ? 11 : 14))
                        .lineLimit(1).minimumScaleFactor(0.7)
                }
            }
            .foregroundStyle(BattlePalette.color(0xcda078))
            .frame(maxWidth: .infinity).frame(height: height)
            .background {
                ZStack {
                    if let art = BattleResources.image("ready-plate") {
                        Image(nsImage: art).resizable()
                    } else {
                        Rectangle().strokeBorder(BattlePalette.bronze)
                    }
                    if let tint { Rectangle().fill(tint.opacity(0.46)) }
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(BattleButtonStyle())
    }
}

struct SidebarFrame: View {
    var army = false

    var body: some View {
        let insets = EdgeInsets(top: 10, leading: 10, bottom: 10, trailing: 10)
        let name = army ? "ui_container_frame_1_9slice" : "ui_container_frame_2_9slice"
        ZStack {
            BattlePalette.color(0x050606).opacity(0.66)
            if let art = BattleResources.cgImage(name) {
                Image(decorative: art, scale: army ? 12 : 10.4)
                    .resizable(capInsets: insets, resizingMode: .stretch)
            } else {
                Rectangle().strokeBorder(BattlePalette.bronze.opacity(0.6))
            }
        }
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }
}

struct SidebarIcon: View {
    let asset: String
    let symbol: String

    var body: some View {
        if let art = BattleResources.image(asset) {
            Image(nsImage: art).resizable().scaledToFit().accessibilityHidden(true)
        } else {
            Image(systemName: symbol).foregroundStyle(BattlePalette.gold)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(BattlePalette.bronze.opacity(0.27), in: Circle())
                .accessibilityHidden(true)
        }
    }
}

struct SidebarRadio: View {
    let selected: Bool

    var body: some View {
        Group {
            if let art = BattleResources.image(selected ? "ui_fantasy_radio_on" : "ui_fantasy_radio_off") {
                Image(nsImage: art)
                    .resizable()
                    .interpolation(.high)
                    .scaledToFit()
                    .clipShape(Circle())
            } else {
                Image(systemName: selected ? "largecircle.fill.circle" : "circle")
                    .foregroundStyle(BattlePalette.gold)
            }
        }
        .accessibilityHidden(true)
    }
}

struct CreaturePortrait: View {
    let name: String
    var team: Team? = nil
    var inspector = false
    var inspectionArt: CGImage? = nil
    var sidebarArtwork: SidebarPortraits.ReadyArtwork? = nil
    var sidebarPlayback = false

    var body: some View {
        let key = BattleResources.creature(name)
        let portrait = BattleResources.portraits[name]
        let card = if let sidebarArtwork {
            sidebarArtwork.card.map { Image(decorative: $0, scale: 1) }
        } else { BattleResources.image("\(key)_portrait").map { Image(nsImage: $0) } }
        let background = if let sidebarArtwork {
            sidebarArtwork.background.map { Image(decorative: $0, scale: 1) }
        } else { portrait?.background.flatMap(BattleResources.image).map { Image(nsImage: $0) } }
        let cutout = sidebarArtwork?.cutout ?? inspectionArt
        let art = cutout.map { Image(decorative: $0, scale: 1) } ?? card
        let sidebar = sidebarArtwork?.layout
        let mirror: CGFloat = portrait?.mirrored == true ? -1 : 1
        let facing = team.map { ($0 == .player ? 1 : -1) * (portrait?.authoredFacing ?? 1) } ?? 1
        return GeometryReader { geometry in
            let size = geometry.size
            ZStack {
                BattlePalette.color(0x090806)
                if let portrait, let background {
                    let chaos = portrait.backgroundTone == "chaos"
                    Group {
                        if inspector { background.resizable().interpolation(.high) }
                        else { background.resizable().interpolation(.high).scaledToFill() }
                    }
                        .frame(width: size.width, height: size.height)
                        .contrast(chaos ? 0.76 : 1)
                        .brightness(chaos ? 0.052 : 0)
                        .opacity(portrait.backgroundOpacity)
                    BattlePalette.color(portrait.backgroundShadeColor).opacity(portrait.backgroundShadeAlpha)
                }
                if let card, portrait?.framing.background == "soft" {
                    card.resizable().scaledToFill()
                        .frame(width: size.width, height: size.height)
                        .scaleEffect(1.2).blur(radius: 14).brightness(-0.32).saturation(0.78)
                }
                if let sidebar, let clip = sidebarArtwork?.animation, let cutout {
                    SidebarAnimatedPortrait(clip: clip, poster: cutout, playing: sidebarPlayback)
                        .frame(width: size.width * sidebar.scale * sidebar.scaleX,
                               height: size.height * sidebar.scale)
                        .scaleEffect(x: mirror * facing, y: 1)
                        .offset(x: sidebar.offsetX * size.width / 100 * mirror,
                                y: sidebar.offsetY * size.height / 100)
                } else if let art {
                    let standalone = cutout != nil
                    let framing = portrait?.framing
                    let framingScale = (standalone ? 1 : framing?.scale ?? 1) * (sidebar?.scale ?? 1)
                    let insetX = sidebar?.scaleX ?? (inspector ? 0.96 : 1)
                    let offsetX = ((standalone ? 0 : framing?.offsetX ?? 0) * facing + (sidebar?.offsetX ?? 0))
                        * size.width / 100 * mirror
                    let offsetY = ((standalone ? 0 : framing?.offsetY ?? 0) + (sidebar?.offsetY ?? 0)) * size.height / 100
                    art.resizable().interpolation(.high)
                        .aspectRatio(contentMode: standalone || framing?.fit == "contain" ? .fit : .fill)
                        .frame(width: size.width, height: size.height)
                        .clipped()
                        .scaleEffect(x: framingScale * mirror * facing * insetX, y: framingScale)
                        .offset(x: offsetX, y: offsetY)
                } else {
                    Text(String(name.prefix(1))).font(BattleResources.display(size.width * 0.44))
                        .foregroundStyle(BattlePalette.sidebarTitle)
                }
            }
            .frame(width: size.width, height: size.height)
            .clipped()
        }
        .accessibilityHidden(true)
    }
}

struct StackPortraitButton: View {
    let stack: Stack
    let width: CGFloat
    let height: CGFloat
    let selected: Bool
    var largeCountFlag = false
    let action: () -> Void
    @Environment(\.locale) private var locale

    var body: some View {
        let shape = Rectangle()
        let cloth = BattleStackFlagStyle.bundled?.cloth
        let pip = BattlePalette.cloth(stack.team)
        let label = stack.amount.formatted(.number.locale(locale))
        let baseFlagWidth = max(26, CGFloat(label.count) * 8 + 16)
        let flagScale = min(1.4, width / baseFlagWidth)
        let flagWidth = baseFlagWidth * flagScale
        let flagHeight = 20 * flagScale
        let badgeSize = max(12, width * 0.28)
        let badgeTop = largeCountFlag && flagWidth + badgeSize + 2 > width ? flagHeight + 2 : 0
        let pipsHeight = max(5, height * 0.11)
        let badgeBottom = stack.stackPower > 0 ? pipsHeight + 4 : 0
        let fittedBadgeSize = badgeTop == 0 ? badgeSize : min(badgeSize, max(0, height - badgeTop - badgeBottom))
        Button(action: action) {
            CreaturePortrait(name: stack.name, team: stack.team)
                .frame(width: width, height: height)
                .overlay(alignment: .topTrailing) {
                    Text(stack.amount, format: .number)
                        .font(.system(size: largeCountFlag ? 14.4 * flagScale : min(11, width * 0.19),
                                      weight: .semibold).monospacedDigit())
                        .foregroundStyle(BattlePalette.parchment)
                        .lineLimit(largeCountFlag ? 1 : nil)
                        .minimumScaleFactor(largeCountFlag ? 0.75 : 1)
                        .padding(.horizontal, largeCountFlag ? 4 * flagScale : 3)
                        .padding(.vertical, largeCountFlag ? 0 : 1)
                        .frame(width: largeCountFlag ? flagWidth : nil, height: largeCountFlag ? flagHeight : nil)
                        .background {
                            BattlePalette.clothGradient(stack.team)
                                .overlay {
                                    if let cloth {
                                        RoundedRectangle(cornerRadius: cloth.panelRadius)
                                            .fill(.black.opacity(cloth.panelAlpha))
                                            .padding(.vertical, cloth.panelY)
                                            .padding(.leading, cloth.panelLeft)
                                            .padding(.trailing, cloth.panelRight)
                                    }
                                }
                        }
                }
                .overlay(alignment: .bottom) {
                    if stack.stackPower > 0 {
                        HStack(spacing: 2) {
                            ForEach(0..<5) { index in
                                RoundedRectangle(cornerRadius: 1)
                                    .fill(Double(index) < stack.stackPower ? pip : .black.opacity(0.62))
                                    .overlay { RoundedRectangle(cornerRadius: 1).strokeBorder(.black.opacity(0.8)) }
                            }
                        }
                        .frame(width: width * 0.85, height: pipsHeight)
                        .padding(.bottom, 4)
                    }
                }
                .overlay(alignment: .topLeading) {
                    if stack.skipping == true || stack.waiting {
                        SidebarIcon(asset: stack.skipping == true ? "stop" : "hourglass",
                                    symbol: stack.skipping == true ? "pause.circle.fill" : "hourglass")
                            .frame(width: fittedBadgeSize, height: fittedBadgeSize)
                            .padding(.top, badgeTop)
                            .accessibilityHidden(true)
                    }
                }
                .clipShape(shape)
                .overlay { if selected { shape.strokeBorder(BattlePalette.gold.opacity(0.93)) } }
                .shadow(color: selected ? BattlePalette.gold.opacity(0.46) : .clear, radius: 5)
                .contentShape(shape)
        }
        .buttonStyle(BattleButtonStyle())
        .help("Inspect \(stack.name)")
        .accessibilityLabel("Inspect \(stack.name)")
        .accessibilityValue("\(stack.amount) creatures\(stack.skipping == true ? ", skipping" : stack.waiting ? ", waiting" : "")")
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

func hudNumber(_ value: Double) -> String {
    value.formatted(.number.grouping(.never).precision(.fractionLength(0...2)))
}
