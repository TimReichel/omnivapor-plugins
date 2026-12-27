# Launcher

Plugin für Omnivapor und Millennium. Installierte Spiele von Epic, Ubisoft, EA, Battlestate (Tarkov), Battle.net und Riot erscheinen in der Steam-Bibliothek und starten von dort. Die Launcher müssen installiert bleiben, Anmeldungen braucht das Plugin nicht.

- Gesucht wird bei jedem Start von Steam und über „Neu suchen“ in den Einstellungen des Plugins. Dort lässt sich jedes Spiel einzeln abwählen.
- Neue Spiele kommen in die Sammlung „Andere Launcher“. Danach lässt das Plugin deine Sortierung in Ruhe.
- Deinstallierte Spiele verschwinden wieder. Fehlt nur das Laufwerk, bleiben sie stehen.
- Wer eine Verknüpfung in Steam löscht, bekommt sie nicht wieder, bis er sie in den Einstellungen anhakt.
- Die Spielseite zeigt Beschreibung, Bilder, Neuigkeiten, Entwickler, Bewertungen und Links. Die Angaben kommen aus dem Steam-Shop. Steams Hinweis, dass es zum Spiel keine Angaben gibt, verschwindet dafür.
- Bei Tarkov öffnet sich nur der Battlestate-Launcher.
- Spiele, die in einem Steam-Ordner liegen, werden übersprungen.

## Aufbau
- `backend/suchen.ps1` liest Registry und Listen der Launcher und gibt JSON aus.
- `.millennium/Dist/index.js` legt Verknüpfungen über Steams eigene Schnittstelle an (`SteamClient.Apps.AddShortcut`).
- `backend/starten.js` ist das Ziel jeder Verknüpfung (über `wscript.exe`). Es öffnet das Spiel über den Windows-Explorer und wartet, bis im Spielordner nichts mehr läuft. Steam zeigt so „läuft“ und zählt die Zeit, hängt sein Overlay aber nicht in Launcher oder Spiel. Das ist Absicht, wegen der Anti-Cheat-Programme.
- Bilder kommen aus dem Steam-Shop, gesucht über den genauen Namen (dabei gehen die Spielnamen an Steam). Für LoL, TFT, Diablo III und Tarkov: Arena, die Steam nicht führt, stehen Texte und Adressen in `backend/main.lua` (`others`), das Titelbild kommt von ihrer Webseite. Für alles Übrige fragt das Plugin Wikipedia und zeichnet das Bild selbst.
- Wird das Plugin abgeschaltet, bleiben die Verknüpfungen und funktionieren weiter, solange der Plugin-Ordner da ist.

## Testen
`test/nachbau.sh` prüft das Plugin im Nachbau (`test/steam-nachbau`) mit erfundenen Spielen. `suchen.ps1` lässt sich unter Windows direkt ausführen, es liest nur.
