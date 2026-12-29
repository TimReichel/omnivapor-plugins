// Checks reading Steam's answers: node plugins/recap/test/check.js
const fs = require("fs"), path = require("path"), assert = require("assert");
require("./data.js");
const { pack, year, table, ids, GONE, unlocked } = globalThis.recapTest;

let plugin;
globalThis.window = globalThis;
globalThis.SP_REACT = {};
globalThis.App = { WaitForServicesInitialized: () => new Promise(() => {}) };
globalThis.appStore = { GetAppOverviewByAppID: () => null };

// Stands in for Steam's connection and for the reader Steam creates.
let sent = [], answers = {};
class Reader {
  constructor(fields) { this.rest = [...fields]; }
  nextField() { this.now = this.rest.shift(); return !!this.now; }
  isEndGroup() { return false; }
  getFieldNumber() { return this.now[0]; }
  getWireType() { return typeof this.now[1] === "number" ? 0 : 2; }
  readBytes() { return new Uint8Array(pack(this.now[1])); }
  skipField() {}
}
let known;
const transport = {
  SendMsg: async (name, message, Answer) => {
    if (name === "Player.GetGameAchievements#1") return { GetEResult: () => (message.fields.appid === 504230 ? 2 : 1), Body: () => ({ toObject: () => ({ achievements: known }) }) };
    const bytes = message.body.serializeBinary();
    sent.push([name, bytes]);
    const { result = 1, fields = [] } = answers[name](bytes) ?? {};
    const body = Answer.deserializeBinaryFromReader(new Answer(), new Reader(fields));
    return { GetEResult: () => result, Body: () => body };
  },
};
globalThis.appAchievementProgressCache = { m_CMInterface: { GetServiceTransport: () => transport, steamid: { ConvertTo64BitString: () => "76561197960287930" } } };
const service = { GetAchievementsProgress() {}, GetGameAchievements: (t, fields) => t.SendMsg("Player.GetGameAchievements#1", { fields, SetBodyJSON(b) { this.body = b; } }) };
globalThis.omnivapor = { api: { findModuleExport: (f) => [null, {}, service].find(f) }, register: (e) => (plugin = e) };
new Function(fs.readFileSync(path.join(__dirname, "../dist/index.js"), "utf8"))();

(async () => {
  const asked = (b) => plugin.decode(b, { 2: ["year"], 3: ["ids", null, true] });
  answers["SaleFeature.GetUserYearInReview#1"] = (b) => {
    const y = asked(b).year;
    return y === 2027 ? { result: 8 } : y === 2022 ? { result: 2 } : y === 2023 ? { fields: [[1, [[2, y]]]] } : { fields: [[2, [[1, 1]]], [4, 7], [1, year(y, 1)]] };
  };

  const data = await plugin.loadYear(2025);
  const sums = new Map();
  for (const [id, s] of table(1).flat()) sums.set(id, (sums.get(id) ?? 0) + s);
  assert.deepStrictEqual(new Map(data.games.map((g) => [g.appid, g.seconds])), new Map(data.games.map((g) => [g.appid, sums.get(g.appid)])));
  assert.strictEqual(data.games.length, ids.length + 1);
  assert(data.games.some((g) => g.appid === GONE));
  assert.strictEqual(data.seconds, [...sums.values()].reduce((a, b) => a + b));
  assert(data.games.every((g, i, l) => !i || l[i - 1].seconds >= g.seconds));
  assert.strictEqual(data.months.length, 12);
  assert.strictEqual(data.months[8].seconds, 0);
  assert.deepStrictEqual([data.streak.days, data.sessions, data.achievements, data.rare], [29, 640, 211, 17]);
  assert.strictEqual(data.games.find((g) => g.appid === ids[1]).fresh, true);
  assert.strictEqual(data.games.find((g) => g.appid === ids[1]).sessions, 11);

  // steamid as 64 bits, then the year
  const bytes = sent[0][1];
  assert.strictEqual(new DataView(bytes.buffer).getBigUint64(1, true), 76561197960287930n);
  assert.strictEqual(asked(bytes).year, 2025);

  assert.strictEqual(await plugin.loadYear(2027), undefined);
  assert.strictEqual(await plugin.loadYear(2023), null);
  await assert.rejects(plugin.loadYear(2022));
  const before = sent.length;
  await assert.rejects(plugin.loadYear(2022)); // failures are asked again, answers are kept
  await plugin.loadYear(2025);
  assert.strictEqual(sent.length, before + 1);

  answers["SaleFeature.GetUserYearAchievements#1"] = (b) => (assert.strictEqual(asked(b).ids.length, ids.length + 1), { fields: unlocked });
  known = [["A0", "40.1"], ["A1", "3.0"], ["A2", "0.0"], ["A9", "1.0"]].map(([internal_name, player_percent_unlocked]) => ({ internal_name, player_percent_unlocked, localized_name: internal_name }));
  globalThis.appStore.GetAppOverviewByAppID = (appid) => ({ appid });
  globalThis.SteamClient = { Apps: { GetMyAchievementsForApp: async () => ({ data: { rgAchievements: [{ strID: "A1", strImage: "picture" }] } }) } };
  const rare = await plugin.loadRarest(data);
  assert.deepStrictEqual(rare.map((a) => [a.appid, a.id, a.rarity, a.image]), [[1145360, "A1", 3, "picture"], [1145360, "A0", 40.1, undefined]]);

  // Older years only contain shares.
  const old = plugin.shape(2023, { total: { seconds: 1000 }, months: [{ start: Date.UTC(2023, 4) / 1000, stats: { seconds: 800 }, games: [{ appid: 1, stats: { seconds: 300, sessions: 2 } }], shares: [{ appid: 1, share: 1 }, { appid: 2, share: 2500 }] }], summary: [{ appid: 2, share: 9 }, { appid: 3, share: 1000 }] });
  assert.deepStrictEqual(old.months[4].games.map((g) => [g.appid, g.seconds]), [[1, 300], [2, 200]]);
  assert.deepStrictEqual(old.games.map((g) => [g.appid, g.seconds]), [[1, 300], [2, 200], [3, 100]]);

  // Games from other launchers come from Play log.
  const at = (...d) => new Date(...d).getTime(), EPIC = 2431462990, AGAIN = 2431462999;
  const log = { launchers: new Map([[AGAIN, "Epic Games"]]), sessions: [
    { a: AGAIN, n: "Rocket League", s: at(2025, 5, 1, 10), e: at(2025, 5, 1, 11) }, // added to Steam again, new number
    { a: EPIC, n: "Rocket League", s: at(2025, 0, 31, 23), e: at(2025, 1, 1, 2) }, // past the end of the month
    { a: 2670424265, n: "Escape from Tarkov", s: at(2025, 11, 31, 22), e: at(2026, 0, 1, 1) }, // past the end of the year
    { a: ids[0], n: "Steam game", s: at(2025, 5, 2, 10), e: at(2025, 5, 2, 20) }, // Steam has counted this one
  ] };
  const both = plugin.withLog(2025, data, log), H = 3600;
  assert.deepStrictEqual([both.others, both.seconds - data.seconds, both.sessions - data.sessions, both.steam.seconds], [6 * H, 6 * H, 3, data.seconds]);
  assert.deepStrictEqual([0, 1, 5, 11].map((m) => both.months[m].seconds - data.months[m].seconds), [H, 2 * H, H, 2 * H]);
  const league = both.games.filter((g) => g.name === "Rocket League");
  assert.deepStrictEqual(league.map((g) => [g.appid, g.seconds, g.sessions, g.launcher]), [[AGAIN, 4 * H, 2, "Epic Games"]]);
  assert.strictEqual(both.games.length, data.games.length + 2);
  assert(both.games.every((g, i, l) => !i || l[i - 1].seconds >= g.seconds));
  await plugin.loadRarest({ ...both, year: 2024 }); // Steam is only asked about its own games, see the check above

  const only = plugin.withLog(2026, null, log); // nothing on Steam in that year
  assert.deepStrictEqual([only.seconds, only.sessions, only.steam.seconds, only.months[0].games[0].launcher], [H, 0, 0, "Other launcher"]);
  assert.strictEqual(plugin.withLog(2024, null, log), null);
  assert.strictEqual(plugin.withLog(2025, data, null).seconds, data.seconds);

  assert.throws(() => plugin.decode(new Uint8Array([10, 5, 1]), {}), /too early/);
  console.log("ok");
})().catch((e) => (console.error(e), process.exit(1)));
