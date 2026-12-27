# Steam-Nachbau

Zeigt Steams echtes Hauptfenster mit Bibliothek, Spielseite und 70 Testspielen, ohne Steam und ohne Anmeldung. Damit lassen sich Plugins und Themes samt Omnivapor anklicken und fotografieren.

Steams Dateien gehören nicht ins Repository. Kopiere den Ordner `steamui` aus dem Steam-Ordner und setze `STEAMUI` darauf.

    STEAMUI=/tmp/kopie/steamui node lab.mjs &     # hält den Nachbau offen, Debug-Port 8080
    node befehl.cjs up                            # Fenster (neu) öffnen
    bash omnivapor.sh 600 backlog                   # Omnivapor mit diesen Plugins dagegen starten
    node befehl.cjs click 'text=Hollow Knight'
    node befehl.cjs shot /tmp/bild.png

Weitere Befehle: `ev` (Ausdruck im SharedJSContext), `evw` (im Hauptfenster), `type`, `key`, `size`, `log`. `backlog.sh` klickt das Backlog-Plugin durch.

- Vor `up` ein laufendes Omnivapor beenden, sonst lädt noch das alte die Plugins.
- `steam.mjs` ändert beim Ausliefern einige Stellen in `chunk~5ad53110ba.js` (Stand 11347972). Heißt die Datei nach einem Steam-Update anders, dort anpassen.
- `stub.js` enthält die Testspiele und alle Antworten des Clients, die gebraucht werden.
- Nicht nachgebaut: Bilder, Shop, Community, Freunde und der Verbindungsaufbau.
