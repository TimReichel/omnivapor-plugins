// Shows the page with a made-up year: run it in test/steam-replica after the plugin has loaded,
// see the README. data.js has to stand in front of it.
(async () => {
  const { pack, year, names, ids, unlocked } = recapTest, now = new Date().getFullYear();
  const apps = ids.map((appid, i) => ({ appid, display_name: names[i] }));
  // The games from other launchers in playlog.json. Diablo IV is missing on purpose: it was removed from Steam.
  apps.push({ appid: 2670424265, display_name: "Escape from Tarkov" }, { appid: 2431462990, display_name: "Rocket League®" });
  const find = (id) => apps.find((a) => a.appid == id) ?? null;
  appStore.GetAppOverviewByAppID = find;
  const picture = (a, w, h) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="hsl(${a.appid % 360} 45% 32%)"/><circle cx="${w * 0.7}" cy="${h * 0.4}" r="${h * 0.3}" fill="hsl(${a.appid % 360} 55% 48%)"/></svg>`);
  appDetailsStore.GetHeaderImages = (a) => [picture(a, 460, 215)];
  appDetailsStore.GetHeroImage = (a) => ({ strHeroURL: picture(a, 1920, 620) });
  appDetailsStore.RegisterForAppData = () => ({ unregister() {} });
  appStore.GetCachedVerticalCapsuleURL = (a) => [picture(a, 300, 450)];
  appStore.GetCustomVerticalCapsuleURLs = () => [];
  SteamClient.Apps.GetMyAchievementsForApp = async (id) => ({ result: 1, data: { rgAchievements: ["A0", "A1", "A2", "A3", "A4"].map((strID, i) => ({ strID, strImage: picture({ appid: id * (i + 3) }, 64, 64) })) } });
  // Stands in for the reader Steam creates.
  const reader = (bytes) => {
    let at = 0, field, kind;
    const varint = () => { let v = 0, f = 1, b; do { b = bytes[at++]; v += (b & 127) * f; f *= 128; } while (b > 127); return v; };
    return { nextField: () => at < bytes.length && ((kind = varint()), (field = kind >> 3), (kind &= 7), true), isEndGroup: () => false, getFieldNumber: () => field, getWireType: () => kind, readBytes: () => { const n = varint(); return bytes.slice(at, (at += n)); }, skipField: () => varint() };
  };
  const transport = { SendMsg: async (name, message, Answer) => {
    if (name.includes("GetGameAchievements")) return { GetEResult: () => 1, Body: () => ({ toObject: () => ({ achievements: ["First steps", "Untouched", "Speedrunner", "Every last strawberry", "No way back"].map((localized_name, i) => ({ internal_name: "A" + i, localized_name, localized_desc: "Finish a run without losing a single life.", player_percent_unlocked: ["61.0", "1.4", "4.2", "2.7", "8.8"][i] })) }) }) };
    const { year: y } = PLUGIN_LIST.recap.decode(message.Body().serializeBinary(), { 2: ["year"] });
    const fields = name.includes("Achievements") ? unlocked : [[1, year(y, 1 + (y % 3) / 4)]];
    const body = Answer.deserializeBinaryFromReader(new Answer(), reader(new Uint8Array(pack(fields))));
    return { GetEResult: () => (y > now - (window.recapNoYear ? 1 : 0) ? 8 : 1), Body: () => body };
  } };
  appAchievementProgressCache.m_CMInterface = { GetServiceTransport: () => transport, steamid: { ConvertTo64BitString: () => "76561197960287930" } };
  // Pages of plugins do not open in the replica, so this one is laid over Steam's content.
  const doc = [...g_PopupManager.GetPopups()][0].window.document;
  doc.getElementById("recap-test")?.remove();
  const box = doc.createElement("div");
  box.id = "recap-test";
  box.style = "position:fixed;inset:66px 0 50px;z-index:9;font-family:'Motiva Sans',Arial,sans-serif";
  doc.body.append(box);
  SP_REACTDOM.createRoot(box).render(SP_REACT.createElement(PLUGIN_LIST.recap.Page));
  return "ok";
})();
