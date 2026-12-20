import AppKit

// L'app rimane accanto al progetto. Il server è un processo utente, senza privilegi.
final class ZeroChiacchiere: NSObject, NSApplicationDelegate {
    private var server: Process?
    private var item: NSStatusItem!
    private let host = URL(string: "http://127.0.0.1:3000/host")!
    private var quitting = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.button?.image = NSImage(systemSymbolName: "gamecontroller.fill", accessibilityDescription: "ZeroChiacchiere")
        item.button?.toolTip = "ZeroChiacchiere"
        let menu = NSMenu()
        menu.addItem(withTitle: "Apri ZeroChiacchiere", action: #selector(openLobby), keyEquivalent: "o").target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: "Esci da ZeroChiacchiere", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        item.menu = menu
        checkServer(remaining: 25)
    }

    @objc func openLobby() {
        NSWorkspace.shared.open(host)
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        openLobby()
        return true
    }

    private func checkServer(remaining: Int) {
        let request = URLRequest(url: host.appendingPathComponent("status"),
            cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 1)
        URLSession.shared.dataTask(with: request) { data, _, _ in
            DispatchQueue.main.async {
                guard !self.quitting else { return }
                if data == Data("SocialGame".utf8) { self.openLobby(); return }
                if self.server == nil { self.startServer() }
                guard remaining > 0 else {
                    self.fail("La lobby non risponde sulla porta 3000.")
                    return
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                    self.checkServer(remaining: remaining - 1)
                }
            }
        }.resume()
    }

    private func startServer() {
        let folder = Bundle.main.bundleURL.deletingLastPathComponent()
        let files = FileManager.default
        guard ["src/main.ts","dist/app.js","node_modules/ws"].allSatisfy({
            files.fileExists(atPath: folder.appendingPathComponent($0).path)
        }) else {
            fail("Mantieni ZeroChiacchiere.app dentro la cartella del progetto con i file di gioco.")
            return
        }
        let paths = ["/opt/homebrew/bin/node", "/usr/local/bin/node"]
        guard let node = paths.first(where: { files.isExecutableFile(atPath: $0) }) else {
            fail("È necessario Node.js 22.18 o successivo.")
            return
        }
        let process = Process()
        process.currentDirectoryURL = folder
        process.executableURL = URL(fileURLWithPath: node)
        process.arguments = ["src/main.ts"]
        var environment = ProcessInfo.processInfo.environment
        environment["PORT"] = "3000"
        process.environment = environment
        process.terminationHandler = { _ in
            DispatchQueue.main.async {
                if !self.quitting { self.fail("Il server si è fermato. Verifica config.json e che la porta 3000 sia libera.") }
            }
        }
        server = process
        do { try process.run() } catch { fail(error.localizedDescription) }
    }

    private func fail(_ message: String) {
        guard !quitting else { return }
        quitting = true
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = "ZeroChiacchiere non si è avviato"
        alert.informativeText = message
        alert.runModal()
        NSApp.terminate(nil)
    }

    func applicationWillTerminate(_ notification: Notification) {
        quitting = true
        if let process = server, process.isRunning { process.terminate() }
    }
}

let app = NSApplication.shared
let delegate = ZeroChiacchiere()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
