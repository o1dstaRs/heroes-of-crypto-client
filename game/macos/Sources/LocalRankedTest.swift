import SwiftUI

/// A local development Arena with its own account and nonpersistent web session.
@MainActor
final class LocalRankedTest {
    private struct Credentials: Decodable {
        let email: String
        let password: String
        let serverPort: Int
        let clientPort: Int
    }

    private struct TemporarySessionStore: NativeSessionStore {
        func read() throws -> String? { nil }
        func save(_ value: String?) throws {}
    }

    let account: NativeAccountController
    let web: RankedWebSession
    private let credentials: Credentials

    static func load(preferences: OnlinePreferences, audio: GameAudioSettings) -> LocalRankedTest? {
        let bundle = Bundle.main
        guard bundle.object(forInfoDictionaryKey: "HOCLocalRankedTest") as? Bool == true else { return nil }
        let file = bundle.bundleURL.deletingLastPathComponent().appendingPathComponent("LocalRankedTest.json")
        guard let bytes = try? Data(contentsOf: file),
              let credentials = try? JSONDecoder().decode(Credentials.self, from: bytes),
              credentials.email.hasSuffix("@e2e.local"), !credentials.password.isEmpty,
              (1024...65535).contains(credentials.serverPort),
              (1024...65535).contains(credentials.clientPort) else { return nil }
        return LocalRankedTest(credentials: credentials, preferences: preferences, audio: audio)
    }

    private init(credentials: Credentials, preferences: OnlinePreferences, audio: GameAudioSettings) {
        self.credentials = credentials
        let deviceID = UUID().uuidString
        let api = NativeAuthAPI(baseURL: URL(string: "http://localhost:\(credentials.serverPort)/v1/auth/")!, deviceID: deviceID)
        account = NativeAccountController(api: api, store: TemporarySessionStore(), deviceID: deviceID)
        let arena = URL(string: "http://localhost:\(credentials.clientPort)/play")!
        web = RankedWebSession(entry: arena, preferences: preferences, audio: audio)
    }

    func connect() {
        guard account.verifiedSession == nil else { return }
        Task { await account.signIn(email: credentials.email, password: credentials.password) }
    }
}

struct InAppLocalRankedTest: View {
    let test: LocalRankedTest

    var body: some View {
        if test.account.verifiedSession != nil {
            InAppRanked(session: test.web, account: test.account, notifications: nil, destination: .arena)
        } else {
            ZStack {
                BattlePalette.backdrop
                if test.account.activity != nil || test.account.problem == nil {
                    ProgressView("Opening Ranked AI Test…")
                } else {
                    VStack(spacing: 16) {
                        Text("Couldn’t connect to the local AI test account.")
                        Button("Try Again", action: test.connect)
                            .buttonStyle(GameMenuButtonStyle(prominent: true))
                    }
                }
            }
            .foregroundStyle(BattlePalette.parchment)
            .onAppear(perform: test.connect)
        }
    }
}
