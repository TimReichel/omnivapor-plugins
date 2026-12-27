# Backlog

Marks games as "To play", "Playing" or "Done" and remembers a note for them.

- **Game page:** "Backlog" next to the play time. A click opens status and note. Clicking the active status takes it back.
- **Game list:** A mark to the right of the name shows the status.
- **Overview:** The list button next to "Home" shows all games by status, with a search in titles and notes. Under "No status", many games can be sorted in one after the other.
- **What should I play today?** The dice next to it suggests a game marked "Playing" or "To play", including games from other launchers that are in the library. "Continue" and "Start new" narrow it down, "Something else" moves on. The suggestion stays the same all day. Started and installed games come up more often. While nothing is marked yet, it picks from the games that were never played.

### Big Picture
Everything works with a controller:

- **Game page:** "Backlog" next to the controller settings opens status and note.
- **Steam menu:** "Backlog" below "Library" shows all games by status and, under "Today", what to play. L1 and R1 switch between the tabs, X changes the status of the selected game.

The note has one line there. Line breaks from the desktop show up as ↵ and are kept.

Everything is saved right away, in `%APPDATA%\Omnivapor\plugin-data\backlog.json`. It stays on this PC.

## Structure
Everything is in `dist/index.js`, written by hand, without a build step and without a Lua part. Steam's classes are looked up by their names. If a new Steam version does not have an area, only that one is missing, and the console shows a note.
