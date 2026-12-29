# Recap

Adds "Recap" to the Steam menu below "Library": a look back at a year of playing, for every year since 2022.

- Hours in total and compared with the year before, game starts, the longest streak and the number of achievements.
- Hours by month. A click on a month shows what was played in it.
- All games of the year with their hours, and the ones played for the first time.
- The rarest achievements unlocked in the year.
- Games from other launchers, if the plugin [Play log](../playlog/README.md) is switched on.

It only reads. Nothing is published or shared.

## Where the data come from
Steam's own year in review (`SaleFeature.GetUserYearInReview` and `GetUserYearAchievements`), asked through the connection of the client. The client has no message classes for these two, so the plugin packs the request and reads the needed fields itself. How rare an achievement is comes from `Player.GetGameAchievements`.

- Steam stops counting around December 14. A new year appears once Steam has a review for it, until then the page opens with the year before.
- Up to 2023, Steam mostly sends shares instead of seconds per game. The hours are calculated from them and can be off by a few minutes.
- Demos and games that left the library have no name any more. They are counted, but only listed as a number.

## Games from other launchers
Steam does not count them. Play log records when they ran, as long as they are started from the Steam library, for example through the plugin [Launcher](../launcher/README.md). Recap adds these hours to the total, the months and the list of games, and names the launcher.

- There is nothing from before Play log was switched on.
- Only games added to the library count from the log. For Steam's own games, Steam's numbers are used.
- Years are compared by the hours on Steam, because the log may not cover both years completely.
- The longest streak and the achievements only cover Steam.
- A year appears only once Steam has a review for it, even if the log already has entries.

## Test
    node plugins/recap/test/check.js

`test/scene.js` shows the page with a made-up year in Steam's real interface without Steam (test bench: `test/steam-replica`):

    cat ../../plugins/recap/test/data.js ../../plugins/recap/test/scene.js > /tmp/scene.js
    node command.cjs ev @/tmp/scene.js

For games from other launchers, copy `test/playlog.json` and `test/launcher.json` to `plugin-data` in the settings folder first and start Omnivapor with the plugins `playlog` and `launcher` as well.

No build step: `dist/index.js` is the source.
