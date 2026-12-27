# Launcher

Installed games from Epic, Ubisoft, EA, Battlestate (Tarkov), Battle.net and Riot appear in the Steam library and start from there. The launchers have to stay installed, the plugin does not need any sign-in.

- It searches on every start of Steam and with "Search again" in the plugin's settings. Every game can be unticked there.
- New games go into the collection "Other launchers". After that, the plugin leaves your order alone.
- Uninstalled games disappear again. If only the drive is missing, they stay.
- If you delete a shortcut in Steam, it does not come back until you tick it in the settings.
- The game page shows description, pictures, news, developer, reviews and links. The details come from the Steam store. Steam's notice that there is no information about the game disappears.
- For Tarkov, only the Battlestate launcher opens.
- Games inside a Steam folder are skipped.

## Structure
- `backend/search.ps1` reads the registry and the lists of the launchers and prints JSON.
- `dist/index.js` creates shortcuts through Steam's own interface (`SteamClient.Apps.AddShortcut`).
- `backend/start.js` is the target of every shortcut (through `wscript.exe`). It opens the game through Windows Explorer and waits until nothing in the game folder is running any more. That way Steam shows "running" and counts the time, but does not hook its overlay into launchers or games. This is on purpose, because of anti-cheat programs.
- Pictures come from the Steam store, looked up by the exact name (the names of the games are sent to Steam). For LoL, TFT, Diablo III and Tarkov: Arena, which Steam does not have, texts and addresses are in `backend/main.lua` (`others`), and the cover comes from their website. For everything else the plugin asks Wikipedia and draws the picture itself.
- If the plugin is switched off, the shortcuts stay and keep working as long as the plugin folder exists.

## Test
`test/replica.sh` checks the plugin in the replica (`test/steam-replica`) with made-up games. `search.ps1` can be run directly on Windows, it only reads.
