// Checks what the search finds: node plugins/search/test/check.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const code = fs.readFileSync(path.join(__dirname, "../dist/index.js"), "utf8");
(async () => {
  let out;
  global.window = { SteamClient: { Settings: { GetCurrentLanguage: async () => "english" } }, g_PopupManager: { GetPopups: () => [], AddPopupCreatedCallback() {} } };
  await new (async () => {}).constructor("omnivapor", code)({ api: {}, register: (x) => (out = x) });
  const names = ["Baldur's Gate 3", "Counter-Strike 2", "Grand Theft Auto V", "ELDEN RING", "Hades", "Hades II", "Hollow Knight", "DARK SOULS™: REMASTERED", "Pokémon Quest", "Portal 2", "The Witcher 3: Wild Hunt", "Shadow of the Tomb Raider"];
  const best = (q) => names.map((n) => [out.score(q, out.index(n)), n]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).map(([, n]) => n);
  const first = { bg3: names[0], baldurs: names[0], "baldur's g": names[0], cs2: names[1], "counter strike": names[1], gta5: names[2], gtav: names[2], "gta 5": names[2], elden: names[3], eldne: names[3], hades: names[4], "hades 2": names[5], holow: names[6], "dark souls": names[7], pokemon: names[8], witcher: names[10], "wild hunt": names[10], raider: names[11], darksouls: names[7] };
  for (const [q, n] of Object.entries(first)) assert.strictEqual(best(q)[0], n, `${q}: ${best(q)}`);
  assert.deepStrictEqual(best("xyzzy"), []);
  assert.deepStrictEqual(best("  !"), []);
  console.log("ok");
})();
