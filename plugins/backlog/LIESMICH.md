# Backlog

Markiert Spiele als „offen“, „dabei“ oder „durch“ und merkt sich eine Notiz dazu.

- **Spielseite:** „Backlog“ neben der Spielzeit. Ein Klick öffnet Status und Notiz. Ein Klick auf den aktiven Status nimmt ihn zurück.
- **Spieleliste:** Ein Zeichen rechts am Namen zeigt den Status.
- **Übersicht:** Der Listenknopf neben „Startseite“ zeigt alle Spiele nach Status, mit Suche in Titeln und Notizen. Unter „Ohne Status“ lassen sich viele Spiele nacheinander einsortieren.

Alles wird sofort gespeichert, in `%APPDATA%\Omnivapor\plugin-daten\backlog.json`. Es bleibt auf diesem PC. In Big Picture erscheint das Plugin nicht.

## Einbauen
Den Ordner `backlog` nach `Steam\millennium\plugins` oder `%APPDATA%\Omnivapor\plugins` legen und das Plugin im Omnivapor-Fenster anhaken.

## Aufbau
Alles steht in `.millennium/Dist/index.js`, von Hand geschrieben, ohne Bauschritt und ohne Lua-Teil. Steams Klassen werden über ihre Namen gesucht. Findet eine neue Steam-Version einen Bereich nicht, fehlt nur dieser, und in der Konsole steht ein Hinweis.
