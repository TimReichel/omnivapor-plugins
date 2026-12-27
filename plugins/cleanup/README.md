# Clean up

Adds "Clean up" to the Steam menu below "Library": what takes up space and has not been played for long.

- Every drive with Steam games: how much is free and how much the games take.
- All installed games with size, last played and hours. They can be narrowed down to never played, not for 6 months or not for a year, and sorted by size or by last played.
- Tick several games and uninstall them at once. The bar at the bottom shows how much space that frees up. A question with the names of the games comes first.
- With the Backlog plugin, games marked "Done" are labelled.

Only ticked games that are visible in the list are uninstalled. Games from other launchers are not listed, because Steam does not know their size. The page is made for the desktop window, not for a controller.

## Test
`test/scene.js` shows the page with made-up drives in Steam's real interface without Steam (test bench: `test/steam-replica`):

    node command.cjs ev @../../plugins/cleanup/test/scene.js

No build step: `dist/index.js` is the source.
