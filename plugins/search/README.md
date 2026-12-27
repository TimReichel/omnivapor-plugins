# Search

Ctrl+K opens a search over Steam's main window. The magnifier next to "Home" does the same.

- It finds games, including those from other launchers that are in the library, your collections and Steam pages such as Downloads or Settings.
- Short forms work: "bg3" finds Baldur's Gate 3, "gta5" finds Grand Theft Auto V. One typo per word is fine.
- **Enter** starts an installed game. For a game that is not installed it opens the game page, so nothing gets installed by accident.
- **Shift+Enter** always opens the game page.
- Without any text, it lists what was played last. The last row searches the Steam store.

Ctrl+K only works while Steam's own interface has the keyboard, so not after a click into a store or community page. It is for the desktop window, not for Big Picture.

Nothing is saved or sent, except when you pick the store search.

## Test
    node plugins/search/test/check.js

No build step: `dist/index.js` is the source.
