// Checks recording and weeks: node plugins/playlog/test/check.js
process.env.TZ = "Europe/Berlin";
const fs = require("fs"), path = require("path"), assert = require("assert");
const code = fs.readFileSync(path.join(__dirname, "../dist/index.js"), "utf8");
const stored = {};
let log;
global.App = { WaitForServicesInitialized: () => new Promise(() => {}) }; // the page itself is not needed
global.window = { SP_REACT: {} };
new Function("omnivapor", code)({ api: { pluginConfig: { set: async (_, k, v) => void (stored[k] = { ...v }) } }, register: (x) => (log = x) });
const MIN = 6e4, at = (...d) => new Date(...d).getTime();
const play = (app, from, to) => { for (let n = from; n <= to; n += MIN / 4) log.look([{ appid: app, display_name: `Game ${app}` }], n); };

// Two hours past midnight count for both days.
play(1, at(2026, 2, 3, 23, 0), at(2026, 2, 4, 1, 0));
log.look([], at(2026, 2, 4, 1, 0) + 15e3);
let days = log.week(log.monday(at(2026, 2, 4)));
assert.strictEqual(days[0].from, at(2026, 2, 2));
assert.deepStrictEqual(days.map((d) => d.total / MIN), [0, 60, 60, 0, 0, 0, 0]);
assert.strictEqual(Object.keys(stored).length, 1);
assert.strictEqual(Object.values(stored)[0].e, at(2026, 2, 4, 1, 0)); // the end is saved when the game quits

// A short restart goes on, a sleeping PC does not count.
play(2, at(2026, 2, 5, 10, 0), at(2026, 2, 5, 10, 30));
log.look([], at(2026, 2, 5, 10, 31));
play(2, at(2026, 2, 5, 10, 32), at(2026, 2, 5, 11, 0) + 30e3);
play(2, at(2026, 2, 5, 15, 0), at(2026, 2, 5, 15, 20));
const own = Object.values(log.all()).filter((s) => s.a === 2);
assert.deepStrictEqual(own.map((s) => (s.e - s.s) / MIN), [60.5, 20]);
assert.strictEqual(Object.values(stored).find((s) => s.a === 2).e, at(2026, 2, 5, 11, 0) + 30e3); // nothing is lost before the gap

// Two games at once, and the week in which the clocks change.
log.look([{ appid: 3, display_name: "A" }, { appid: 4, display_name: "B" }], at(2026, 2, 29, 20));
log.look([{ appid: 3, display_name: "A" }, { appid: 4, display_name: "B" }], at(2026, 2, 29, 20, 2));
days = log.week(log.monday(at(2026, 2, 29, 12)));
assert.strictEqual(days[6].from, at(2026, 2, 29));
assert.strictEqual(days[6].total / MIN, 4);
assert.strictEqual(log.monday(at(2026, 2, 30)), at(2026, 2, 30));
console.log("ok");
