# Erfolge

Plugin für Omnivapor und Millennium. Im Steam-Menü unter „Bibliothek“ steht danach „Erfolge“ (bei englischem Steam „Achievements“).

- Liste aller Spiele mit Achievements und Fortschritt, dazu Filter wie „Fast fertig“ (ab 75 % oder mit höchstens 3 offenen).
- Je Spiel die fehlenden Achievements, die häufigsten zuerst. Beschreibungen versteckter Achievements erscheinen auf Klick.
- „So geht's“ sucht in den beliebtesten Steam-Guides die passende Stelle und zeigt sie mit Link.

Es schaltet nichts frei, sondern liest nur.

## Woher die Daten kommen
- Fortschritt: Steams eigener Zwischenspeicher (`appAchievementProgressCache`), Fehlendes lädt Steam nach.
- Versteckte Beschreibungen: `Steam/appcache/stats/UserGameStatsSchema_<appid>.bin`, gelesen im Lua-Teil. Fehlt die Datei, wird Steams Dienst gefragt.
- Guides: Steams Dienst `PublishedFile` (`QueryFiles`, `GetSubSectionData`).

## Testen
    node plugins/erfolge/test/tipps.js

`test/szene.js` zeigt die Seite mit erfundenen Spielen in Steams echter Oberfläche ohne Steam (Testgestell: `test/steam-nachbau`).
Kein Bauschritt: `.millennium/Dist/index.js` ist der Quelltext.
