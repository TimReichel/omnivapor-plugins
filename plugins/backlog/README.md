# Backlog

Marks games as "To play", "Playing" or "Done" and remembers a note for them.

- **Game page:** "Backlog" next to the play time. A click opens status and note. Clicking the active status takes it back.
- **Game list:** A mark to the right of the name shows the status.
- **Overview:** The list button next to "Home" shows all games by status, with a search in titles and notes. Under "No status", many games can be sorted in one after the other.

Everything is saved right away, in `%APPDATA%\Omnivapor\plugin-data\backlog.json`. It stays on this PC. The plugin does not appear in Big Picture.

## Structure
Everything is in `dist/index.js`, written by hand, without a build step and without a Lua part. Steam's classes are looked up by their names. If a new Steam version does not have an area, only that one is missing, and the console shows a note.
