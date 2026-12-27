// Shows the page with made-up drives: run it in test/steam-replica after the plugin has loaded, see the README.
(async () => {
  const GB = 2 ** 30, now = Date.now() / 1000, games = window.__games.slice(0, 26);
  const app = (i) => ({ nAppID: games[i][0], strAppName: games[i][1], nUsedSize: String(Math.round(((i * 37) % 90 + 0.4) * GB)), nDLCSize: "0", nWorkshopSize: i % 5 ? "0" : String(2 * GB), nStagedSize: "0" });
  games.forEach(([id], i) => {
    const a = appStore.GetAppOverviewByAppID(id);
    a.rt_last_time_played = i % 4 === 3 ? 0 : Math.round(now - i * i * 86400);
    a.minutes_playtime_forever = i % 4 === 3 ? 0 : 95 * (i + 1);
  });
  window.cleanupGone ??= new Set();
  const list = (part) => games.map((_, i) => app(i)).filter((a, i) => i % 3 === 0 === part && !cleanupGone.has(a.nAppID));
  SteamClient.InstallFolder.GetInstallFolders = async () => [
    { nFolderIndex: 0, strFolderPath: "C:\\Program Files (x86)\\Steam", strUserLabel: "", strDriveName: "Windows (C:)", nCapacity: String(931 * GB), nFreeSpace: String(118 * GB), vecApps: list(true) },
    { nFolderIndex: 1, strFolderPath: "D:\\SteamLibrary", strUserLabel: "Games", strDriveName: "D:", nCapacity: String(1863 * GB), nFreeSpace: String(402 * GB), vecApps: list(false) },
  ];
  SteamClient.Installs.OpenUninstallWizard = (ids, sure) => { window.cleanupAsked = [ids, sure]; ids.forEach((i) => cleanupGone.add(i)); };
  // Pages of plugins do not open in the replica, so this one is laid over Steam's content.
  const doc = [...g_PopupManager.GetPopups()][0].window.document;
  doc.getElementById("plugin-test")?.remove();
  const box = doc.createElement("div");
  box.id = "plugin-test";
  box.style = "position:fixed;inset:66px 0 50px;z-index:9;font-family:'Motiva Sans',Arial,sans-serif";
  doc.body.append(box);
  SP_REACTDOM.createRoot(box).render(SP_REACT.createElement(PLUGIN_LIST.cleanup.Page));
  return "ok";
})();
