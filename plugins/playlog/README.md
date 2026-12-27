# Play log

Adds "Play log" to the Steam menu below "Library": when you played what.

- Hours per day and week, with a look back at earlier weeks.
- The games of the week and every session with its start and end.
- Games and demos count, programs from Steam do not.
- Games from other launchers count as well, as long as they are started from the Steam library.

It records from the moment it is switched on, while Steam and Omnivapor are running. Steam does not hand out earlier sessions. For whole years there is [Recap](../recap/README.md).

Every 15 seconds it looks which games are running and saves once a minute, so a crash costs a minute at most. Time during which the PC sleeps does not count. A game that is started again within three minutes continues its session.

Everything is saved in `%APPDATA%\Omnivapor\plugin-data\playlog.json` and stays on this PC. The page is made for the desktop window, not for a controller.

## Test
    node plugins/playlog/test/check.js

`test/scene.js` shows the page with two made-up weeks in Steam's real interface without Steam (test bench: `test/steam-replica`):

    node command.cjs ev @../../plugins/playlog/test/scene.js

No build step: `dist/index.js` is the source.
