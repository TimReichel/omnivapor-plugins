# Steam replica

Shows Steam's real main window with library, game page and 70 test games, without Steam and without signing in. This makes it possible to click through and photograph plugins and themes together with Omnivapor.

Steam's files do not belong in the repository. Copy the folder `steamui` from the Steam folder and point `STEAMUI` to it.

    STEAMUI=/tmp/copy/steamui node lab.mjs &      # keeps the replica open, debug port 8080
    node command.cjs up                           # (re)open the window
    bash omnivapor.sh 600 backlog                 # start Omnivapor with these plugins against it
    node command.cjs click 'text=Hollow Knight'
    node command.cjs shot /tmp/picture.png

`BIGPICTURE=1` in front of `node lab.mjs` opens Big Picture instead of the desktop window. `command.cjs key` with the arrow keys, Enter, Escape and F1 to F7 then does the same as a controller.

`LANGUAGE=german` in front of `node lab.mjs` makes the plugins speak German. More commands: `ev` (expression in the SharedJSContext), `evw` (in the main window), `type`, `key`, `size`, `log`. `backlog.sh` clicks through the Backlog plugin.

- Quit a running Omnivapor before `up`, otherwise the old one still loads the plugins.
- `steam.mjs` changes a few places in `chunk~5ad53110ba.js` while serving it (as of 11347972). If the file has another name after a Steam update, adapt it there.
- `stub.js` contains the test games and all answers of the client that are needed.
- Not replicated: pictures, store, community, friends and the connection setup.
