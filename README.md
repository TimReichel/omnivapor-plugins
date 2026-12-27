# Omnivapor plugins

Plugins for [Omnivapor](https://github.com/TimReichel/omnivapor) 0.9 or newer:

- [Achievements](plugins/achievements/README.md): shows which games are almost complete and what is still missing.
- [Backlog](plugins/backlog/README.md): marks games as to play, playing or done, with notes.
- [Launcher](plugins/launcher/README.md): brings installed games from Epic, Ubisoft, EA, Battlestate, Battle.net and Riot into the Steam library and shows which games need an update.
- [Recap](plugins/recap/README.md): looks back at a year of playing, with hours by month and game.

The plugins are in English, and in German when Steam is set to German.

## Install
Copy the folder of the plugin from `plugins` to `%APPDATA%\Omnivapor\plugins`, click "Reload" in Omnivapor and tick the plugin. A plugin can control Steam and access files.

## Test
`test/steam-replica` opens Steam's real interface without Steam. Steam's files are not included. It needs a built Omnivapor, which is looked for at `../omnivapor/target/release/omnivapor` or in `OMNIVAPOR`.

MIT license, see `LICENSE`. The project is not affiliated with Valve or the launchers mentioned.
