# Claude Switch Desktop

Kleine macOS-App für zwei Claude-Desktop-Profile: **Arbeit** und **Privat**.
Die App startet die lokal installierte Claude-App über ein mitgeliefertes `cswitch`-CLI.
Claude Desktop wird separat benötigt. Die erste Version ist für macOS vorgesehen.

## Benutzen

`Claude Switch.app` aus dem DMG in den Programme-Ordner ziehen und öffnen.
Beim ersten Klick auf ein Profil führt ein Dialog durch die Anmeldung.
In Claude mit dem gewünschten Konto anmelden, bei Bedarf über ein privates Browserfenster.
Erst wenn die eigenen Chats sichtbar sind, **Ich bin angemeldet** bestätigen.
Danach öffnet der jeweilige Button das Profil direkt oder fokussiert sein Fenster.
Die App prüft dabei keine Desktop-Kontoidentität und liest keine Anmeldetokens.

### Bisheriges Privatprofil weiterverwenden

War dein privates Konto bisher in der normalen Claude-App angemeldet, kannst du deren
Datenordner direkt weiterverwenden:

1. Das gegebenenfalls neu angelegte private Claude-Fenster mit **Cmd+Q** beenden.
2. In Switch **Bisheriges Privatprofil verwenden** anklicken.
3. Im Dialog **Bisheriges Profil verwenden** bestätigen.
4. Danach **Privat → Claude öffnen** wählen und das Konto kontrollieren.

Die Aktion setzt ausschließlich die Speicherort-Zuordnung des privaten Profils in der
CLI-Konfiguration auf `system` (Desktop und Code). Chats, Sitzung, Erweiterungen und
Einstellungen bleiben im normalen Claude-Ordner. Auch der neue isolierte Profilordner
wird nicht gelöscht oder mit dem alten vermischt. Vorher wird die Switch-Konfiguration
als `config.toml.before-existing-personal` gesichert. Arbeit bleibt isoliert.
Diese Übernahme muss vom Benutzer selbst in der App ausgelöst werden.

Der macOS-Login des CLI schließt andere Claude-Fenster. Laufende Aufgaben vorher beenden.
Zuvor geöffnete, im CLI konfigurierte Profile stellt die Oberfläche nach Abschluss oder
Abbruch wieder her. Ein normales, nicht im CLI erfasstes Claude-Fenster muss selbst erneut
geöffnet werden. Nach einem App-Abbruch wird der Anmeldedialog beim nächsten Start wieder
angeboten. Ein Abbruch des Dialogs meldet das Konto nicht ab.

Bestehende Profile `work` und `personal` bleiben erhalten. Fehlende Profile werden mit
getrennten Datenordnern in `~/.cswitch/profiles/` ergänzt. Die bisherige Konfiguration wird
vor dem ersten Ergänzen als `config.toml.before-desktop` gesichert. Unbekannte TOML-Schlüssel
und Kommentare bleiben erhalten. Privat darf den normalen Claude-Speicherort verwenden;
Arbeit muss getrennt bleiben. Bei identischen Desktop-Speicherorten stoppt die App mit
einer Fehlermeldung. `CSWITCH_HOME` wird wie beim CLI unterstützt.
Während der einmaligen Einrichtung die Konfiguration nicht gleichzeitig im CLI bearbeiten:
das CLI kennt die Schreibsperre der Oberfläche nicht.

## Mikrofon und macOS-Startweg

Ab Version 0.1.1 wird Claude als eigene App über macOS Launch Services gestartet
(`open -n -a … --args …`). Der bisherige direkte Start als Unterprozess von Switch
kann die macOS-Zuordnung für Mikrofonberechtigungen beeinflussen. Die Profilordner,
Konten und das Bereinigen geerbter Umgebungsvariablen bleiben erhalten. Bereits laufende
Profile werden weiterhin fokussiert. Auch Anmeldungen und das Wiederöffnen von Profilen
nutzen den korrigierten Startweg.

Nach dem Update Claude und Switch vollständig beenden, die neue App einsetzen und Claude
erneut über Switch öffnen. Das Mikrofon in Claude manuell testen. Die App fordert keine
Mikrofonberechtigung für Switch an und setzt keine macOS-Datenschutzentscheidungen zurück.

## Entwickeln und bauen

Voraussetzungen: macOS mit Xcode Command Line Tools, aktuelles stabiles Rust und Node.js 22.

```sh
cd desktop
npm ci
npm run desktop:dev
```

```sh
npm run verify
npm run prepare:cli
npm run test:cli
npm run test:launch
npm run test:sync
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run desktop:build
node scripts/verify-bundle.mjs
```

Das DMG liegt in `desktop/src-tauri/target/release/bundle/dmg/`.
Der lokale Build ist ad hoc signiert, ohne Apple-Notarisierung. Für externe Verteilung
müssen Apple-Signierung und Notarisierung im Build eingerichtet werden.
`npm run dev` zeigt ausschließlich eine gekennzeichnete Browser-Vorschau ohne Startfunktionen.

## Manuell prüfen

1. Claude Switch öffnen und **Arbeit → Claude öffnen** wählen.
2. Laufende Claude-Aufgaben vorher beenden. Im Dialog **Profil zur Anmeldung öffnen** wählen.
3. Im Claude-Fenster mit dem Arbeitskonto anmelden. Falls nötig den Anmeldelink in einem
   privaten Browserfenster öffnen. Danach in Switch **Ich bin angemeldet** bestätigen.
4. Dasselbe unter **Privat** mit dem privaten Konto durchführen.
5. Beide Profile nacheinander öffnen. In jedem Claude-Fenster das Konto kontrollieren.
6. Einen Startbutton erneut anklicken: Das vorhandene Fenster soll fokussiert werden.
7. Switch schließen und neu starten: Beide Buttons sollen die Profile ohne erneute
   Einrichtung öffnen. Das Schließen von Switch beendet Claude nicht.

Für diese Prüfung ist keine Freigabe der Computersteuerung nötig. Kontologins führt
der Benutzer selbst durch. Falls macOS eine Freigabe für den Start der lokal gebauten,
nicht notarisierten App verlangt, die geltenden Geräte- und Unternehmensregeln beachten.

## CLI mit dem Original synchronisieren

Der Fork ergänzt ausschließlich `desktop/` und den Desktop-Workflow.
`src/`, `Cargo.toml` und `Cargo.lock` des CLI werden nicht angepasst.
`desktop/upstream.json` enthält den geprüften CLI-Stand. Beim Bauen wird geprüft,
dass die CLI-Quellen exakt diesem Commit entsprechen. Für den Desktop-Build werden sie
in einen temporären Ordner kopiert. Dort wird ausschließlich
`desktop/patches/macos-launchservices.patch` angewendet und die vollständige CLI-Testsuite
ausgeführt. Danach wird das CLI gebaut und mit der App ausgeliefert. Die CLI-Quellen im
Arbeitsverzeichnis und eine separat installierte CLI-Version werden nicht überschrieben.
Passt der Patch nach einem Upstream-Update nicht mehr, stoppt der Build zur Prüfung.

Remotes:

```sh
git remote add upstream https://github.com/samrand96/claude-switch.git
```

Nur aus einem sauberen Arbeitsverzeichnis:

```sh
cd desktop
npm run sync:cli
npm run prepare:cli
npm run test:cli
npm run test:launch
npm run verify
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run desktop:build
```

Der Sync lädt den Originalbranch und führt ihn per Git-Merge zusammen. Anschließend
aktualisiert er den geprüften Commit in `upstream.json`. Änderungen prüfen, bei Konflikten
den Merge auflösen oder mit `git merge --abort` abbrechen. Nach erfolgreichen Prüfungen
`upstream.json` committen. Eine neue App-Version enthält dann die aktualisierte CLI.
Es werden keine CLI-Updates ungeprüft während der Nutzung heruntergeladen.

Der Workflow **Desktop macOS** baut und prüft Änderungen am Branch `desktop-ui` und
stellt das DMG als GitHub-Actions-Artefakt bereit.

## Herkunft

CLI: [samrand96/claude-switch](https://github.com/samrand96/claude-switch), MIT.
Die ursprüngliche Lizenz liegt im Repository und wird als `CLI-LICENSE` mitgeliefert.
