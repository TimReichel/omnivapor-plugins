// Shows the page with two made-up weeks: run it in test/steam-replica after the plugin has loaded, see the README.
// These sessions are not saved.
(async () => {
  const { all, monday, Page } = PLUGIN_LIST.playlog, H = 36e5, sessions = all();
  const week = monday(Date.now());
  const add = (day, hour, length, i) => {
    const s = week + (day * 24 + hour) * H, [a, n] = window.__games[i];
    if (s + length * H < Date.now()) sessions[`${s}-${a}`] = { a, n, s, e: s + length * H };
  };
  for (const [day, hour, length, i] of [[0, 19.2, 2.4, 3], [1, 20, 1.25, 3], [1, 21.5, 0.6, 7], [2, 18.75, 3.1, 6], [4, 22.5, 2.75, 6], [5, 14, 4.2, 0], [5, 20.1, 1.5, 3], [6, 11, 2, 0]]) {
    add(day, hour, length, i);
    add(day - 7, hour - 1, length * 0.8, (i + 1) % 8);
  }
  // Pages of plugins do not open in the replica, so this one is laid over Steam's content.
  const doc = [...g_PopupManager.GetPopups()][0].window.document;
  doc.getElementById("plugin-test")?.remove();
  const box = doc.createElement("div");
  box.id = "plugin-test";
  box.style = "position:fixed;inset:66px 0 50px;z-index:9;font-family:'Motiva Sans',Arial,sans-serif";
  doc.body.append(box);
  SP_REACTDOM.createRoot(box).render(SP_REACT.createElement(Page));
  return "ok";
})();
