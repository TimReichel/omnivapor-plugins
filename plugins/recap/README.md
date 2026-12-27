# Recap

Adds "Recap" to the Steam menu below "Library": a look back at a year of playing, for every year since 2022.

- Hours in total and compared with the year before, game starts, the longest streak and the number of achievements.
- Hours by month. A click on a month shows what was played in it.
- All games of the year with their hours, and the ones played for the first time.
- The rarest achievements unlocked in the year.

It only reads. Nothing is published or shared.

## Where the data come from
Steam's own year in review (`SaleFeature.GetUserYearInReview` and `GetUserYearAchievements`), asked through the connection of the client. The client has no message classes for these two, so the plugin packs the request and reads the needed fields itself. How rare an achievement is comes from `Player.GetGameAchievements`.

- Steam stops counting around December 14. A new year appears once Steam has a review for it, until then the page opens with the year before.
- Up to 2023, Steam mostly sends shares instead of seconds per game. The hours are calculated from them and can be off by a few minutes.
- Demos and games that left the library have no name any more. They are counted, but only listed as a number.

## Test
    node plugins/recap/test/check.js

`test/scene.js` shows the page with a made-up year in Steam's real interface without Steam (test bench: `test/steam-replica`):

    cat ../../plugins/recap/test/data.js ../../plugins/recap/test/scene.js > /tmp/scene.js
    node command.cjs ev @/tmp/scene.js

No build step: `dist/index.js` is the source.
