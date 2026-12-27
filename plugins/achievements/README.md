# Achievements

Adds "Achievements" to the Steam menu below "Library".

- List of all games with achievements and progress, with filters such as "Almost done" (75% and up, or 3 or fewer to go).
- The missing achievements of each game, the most common first. Descriptions of hidden achievements appear on click.
- "How to get it" searches the most popular Steam guides for the right passage and shows it with a link.

In Big Picture, "Achievements" is in the Steam menu below "Library" and works with a controller: L1 and R1 switch the filter, Y changes the order, X shows a hidden description, A searches the guides. The search field is only available on the desktop.

It unlocks nothing, it only reads.

## Where the data come from
- Progress: Steam's own cache (`appAchievementProgressCache`), Steam loads what is missing.
- Hidden descriptions: `Steam/appcache/stats/UserGameStatsSchema_<appid>.bin`, read in the Lua part. If the file is missing, Steam's service is asked.
- Guides: Steam's service `PublishedFile` (`QueryFiles`, `GetSubSectionData`).

## Test
    node plugins/achievements/test/tips.js

`test/scene.js` shows the page with made-up games in Steam's real interface without Steam (test bench: `test/steam-replica`).
No build step: `dist/index.js` is the source.
