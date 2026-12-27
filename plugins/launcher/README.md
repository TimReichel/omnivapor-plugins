# Launcher

Installed games from Epic, Ubisoft, EA, Battlestate (Tarkov), Battle.net and Riot appear in the Steam library and start from there. The launchers have to stay installed, the plugin does not need any sign-in.

- It searches on every start of Steam and with "Search again" in the plugin's settings. Every game can be unticked there.
- New games go into the collection "Other launchers". After that, the plugin leaves your order alone.
- Uninstalled games disappear again. If only the drive is missing, they stay.
- The button with the arrow next to "Home" shows which games need an update, those from Steam included, and opens the right launcher for it. The game page says so too. It checks at every start, every three hours and when you open the overview.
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

## Updates
Not every launcher tells others what is new:

| Launcher | How the plugin knows | Reliable |
| --- | --- | --- |
| Steam | Steam's own state of the game | yes |
| Battle.net | installed build against Blizzard's public version server | yes |
| Riot | installed build against Riot's public configuration | yes |
| Battlestate | what the launcher last wrote into its log, at most three days old | as of the last time the launcher was open |
| Epic, Ubisoft | date of the installed files against the patch notes of the same game on Steam | an estimate, shown as "probably" |
| EA | nothing | no, shown as "cannot be checked" |

No sign-in and no stored password is used for any of this. `search.ps1` collects what is installed (`have`), `Updates` in `backend/main.lua` asks the servers.

## Test
`test/replica.sh` checks the plugin in the replica (`test/steam-replica`) with made-up games. `search.ps1` can be run directly on Windows, it only reads.
