# Omnivapor-Plugins

Plugins für [Omnivapor](https://github.com/TimReichel/omnivapor), im Millennium-Format:

- [Erfolge](plugins/erfolge/LIESMICH.md): zeigt, welche Spiele fast komplett sind und was noch fehlt.
- [Backlog](plugins/backlog/LIESMICH.md): markiert Spiele als offen, dabei oder durch, mit Notizen.
- [Launcher](plugins/launcher/LIESMICH.md): holt installierte Spiele von Epic, Ubisoft, EA, Battlestate, Battle.net und Riot in die Steam-Bibliothek.

*Plugins for Omnivapor in Millennium's format: achievements overview, backlog, and games from other launchers in your Steam library. German only for now.*

## Einbauen
Den Ordner des Plugins aus `plugins` nach `%APPDATA%\Omnivapor\plugins` kopieren, in Omnivapor auf „Neu laden“ klicken und das Plugin anhaken. Ein Plugin kann Steam steuern und auf Dateien zugreifen.

## Testen
`test/steam-nachbau` öffnet Steams echte Oberfläche ohne Steam. Steams Dateien sind nicht enthalten. Dazu braucht es ein gebautes Omnivapor, gesucht wird es unter `../omnivapor/target/release/omnivapor` oder in `OMNIVAPOR`.

MIT-Lizenz, siehe `LICENSE`. Das Projekt gehört nicht zu Valve oder den genannten Launchern.
