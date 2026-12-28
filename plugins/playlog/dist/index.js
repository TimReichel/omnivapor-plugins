// Play log: notes when you played what. Written by hand, no build step.
(() => {
  const NAME = "playlog", ROUTE = "/omnivapor-playlog";
  const api = omnivapor.api, React = window.SP_REACT;
  const { createElement: h, useState, useEffect, useReducer } = React;

  // The page speaks the same language as Steam. English and German are available.
  let german = false;
  const locale = () => (german ? "de" : "en");
  const texts = {
    title: ["Play log", "Spieltagebuch"],
    earlier: ["Earlier week", "Frühere Woche"],
    later: ["Later week", "Spätere Woche"],
    now: ["This week", "Diese Woche"],
    before: ["Last week", "Letzte Woche"],
    minutes: [(m) => `${m} min`, (m) => `${m} Min.`],
    hours: [(h, m) => `${h} h ${m} min`, (h, m) => `${h} Std. ${m} Min.`],
    even: [(h) => `${h} h`, (h) => `${h} Std.`],
    more: [(d) => `${d} more than the week before`, (d) => `${d} mehr als in der Woche davor`],
    less: [(d) => `${d} less than the week before`, (d) => `${d} weniger als in der Woche davor`],
    games: ["Games", "Spiele"],
    days: ["Day by day", "Tag für Tag"],
    running: ["still running", "läuft noch"],
    today: ["Today", "Heute"],
    yesterday: ["Yesterday", "Gestern"],
    empty: ["Nothing played in this week.", "In dieser Woche wurde nichts gespielt."],
    fresh: ["The log starts now. Play something and it appears here.", "Das Tagebuch beginnt jetzt. Sobald du etwas spielst, steht es hier."],
    unsaved: ["Not saved. Is Omnivapor still running?", "Nicht gespeichert. Läuft Omnivapor noch?"],
    note: [
      (d) => `Recorded since ${d}, while Steam and Omnivapor are running. Everything stays on this PC.`,
      (d) => `Aufgezeichnet seit ${d}, solange Steam und Omnivapor laufen. Alles bleibt auf diesem PC.`,
    ],
  };
  const t = (key, ...values) => {
    const text = texts[key][german ? 1 : 0];
    return typeof text === "function" ? text(...values) : text;
  };
  const time = (ms) => {
    const m = Math.max(1, Math.round(ms / 6e4));
    return m < 60 ? t("minutes", m) : m % 60 ? t("hours", Math.floor(m / 60), m % 60) : t("even", m / 60);
  };
  const clock = (ms) => new Date(ms).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" });
  const date = (ms, options) => new Date(ms).toLocaleDateString(locale(), options);

  /* ---------- Recording ---------- */

  // One entry per session: { a: app number, n: name, s: start, e: end }, times in milliseconds.
  // The key is "<start>-<app>". The end moves on while the game runs, so a crash costs a minute at most.
  let sessions = {};
  let problem = false;
  const listeners = new Set();
  const changed = () => listeners.forEach((f) => f());

  const EVERY = 15e3; // how often to look which games run
  const SAVE = 60e3;
  const GAP = 3 * 60e3; // after a longer gap the PC slept, or the game was started again later
  const saved = new Map();

  const within = (promise, ms = 5000) =>
    Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error("Omnivapor does not answer")), ms))]);

  function save(key) {
    saved.set(key, sessions[key].e);
    within(api.pluginConfig.set(NAME, key, sessions[key])).then(() => (problem = false), (e) => {
      console.error("[Play log] not saved:", e);
      saved.delete(key); // so that the next look tries again
      problem = true;
    });
  }

  // Games, demos and ones added by hand. Programs such as Wallpaper Engine run all day and would only get in the way.
  const isGame = (a) => a?.app_type === 1 || a?.app_type === 8 || a?.app_type === 1073741824;

  let open = new Map(); // app number -> key of its session
  /** Moves the sessions of the running games on. `apps`: [{ appid, display_name }] */
  function look(apps, now = Date.now()) {
    const next = new Map();
    for (const { appid, display_name } of apps) {
      let key = open.get(appid);
      // Quickly started again, or Steam's interface was reloaded in between: the session goes on.
      key ??= Object.keys(sessions).find((k) => sessions[k].a === appid && now - sessions[k].e < GAP && now >= sessions[k].e);
      if (!key || now - sessions[key].e >= GAP || now < sessions[key].s) {
        if (key && saved.get(key) !== sessions[key].e) save(key); // the last minute before the gap
        key = `${now}-${appid}`;
        sessions[key] = { a: appid, n: display_name, s: now, e: now };
      }
      sessions[key].e = Math.max(sessions[key].e, now);
      next.set(appid, key);
      if (now - (saved.get(key) ?? 0) >= SAVE) save(key);
    }
    for (const [appid, key] of open) if (!next.has(appid) && saved.get(key) !== sessions[key].e) save(key);
    const moved = next.size || open.size;
    open = next;
    if (moved) changed();
  }

  /* ---------- Weeks ---------- */

  const midnight = (ms) => new Date(ms).setHours(0, 0, 0, 0);
  // Through the calendar and not with 24 hours, because of daylight saving time.
  const plusDays = (ms, n) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
  /** Monday, midnight */
  const monday = (ms) => plusDays(midnight(ms), -((new Date(ms).getDay() + 6) % 7));

  /** The seven days of a week with their sessions. Whatever runs past midnight counts for both days. */
  function week(start) {
    return Array.from({ length: 7 }, (_, i) => {
      const from = plusDays(start, i), to = plusDays(start, i + 1);
      const list = Object.entries(sessions).filter(([, s]) => s.s < to && s.e > from)
        .map(([key, s]) => ({ key, appid: s.a, name: s.n, start: Math.max(s.s, from), end: Math.min(s.e, to), running: open.get(s.a) === key && s.e <= to }))
        .sort((a, b) => b.start - a.start);
      return { from, list, total: sum(list) };
    });
  }
  const sum = (list) => list.reduce((n, s) => n + s.end - s.start, 0);

  /* ---------- Page ---------- */

  const CSS = `
.pl{position:absolute;inset:0;overflow-y:auto;background:var(--rl-ground,#171d25);color:var(--rl-text,#dfe3e6);font-size:14px;line-height:1.45;--dim:var(--rl-text-2,#a3adb8);--mark:var(--rl-accent,#1a9fff)}
.pl *{box-sizing:border-box}
.pl-in{max-width:880px;margin:0 auto;padding:24px 32px 56px}
.pl :is(h1,h2,h3,p){margin:0}
.pl h1{font-size:20px;font-weight:700;color:#fff}
.pl h2{font-size:19px;font-weight:700;color:#fff;margin:44px 0 12px}
.pl h3{font-size:14px;font-weight:600;color:#fff;display:flex;justify-content:space-between;padding:0 0 6px;border-bottom:1px solid rgba(255,255,255,.14)}
.pl-dim{color:var(--dim)}
.pl-num{font-variant-numeric:tabular-nums}
.pl button{font:inherit;color:inherit;border:0;background:rgba(255,255,255,.1);border-radius:8px;padding:7px 13px;cursor:pointer}
.pl button:hover:enabled{background:rgba(255,255,255,.18)}
.pl button:disabled{opacity:.35;cursor:default}
.pl button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.pl-top{display:flex;justify-content:space-between;align-items:center;gap:16px}
.pl-steps{display:flex;gap:6px}
.pl-sum{margin:32px 0 0;font-size:15px}
.pl-sum strong{display:block;font-size:44px;line-height:1.15;font-weight:800;color:#fff;letter-spacing:-.01em}
.pl-chart{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;margin-top:28px;text-align:center}
.pl-chart>div>span:first-child{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:170px;border-bottom:1px solid rgba(255,255,255,.2)}
.pl-chart i{display:block;width:min(100%,56px);border-radius:4px 4px 0 0;background:var(--mark)}
.pl-chart b{font-weight:600;font-size:13px;color:#fff;margin-bottom:5px;white-space:nowrap}
.pl-chart .day{display:block;margin-top:8px;color:var(--dim)}
.pl-chart .now .day{color:#fff;font-weight:600}
.pl .pl-game{display:grid;grid-template-columns:104px minmax(0,1fr) auto;gap:18px;align-items:center;width:calc(100% + 24px);margin:0 -12px;padding:8px 12px;text-align:left;background:none;border-radius:10px}
.pl .pl-game:hover:enabled{background:rgba(255,255,255,.07)}
.pl .pl-game:disabled{opacity:1}
.pl-head{width:104px;height:49px;border-radius:6px;object-fit:cover;background:rgba(255,255,255,.06);display:block}
.pl-name{font-weight:600;font-size:15px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pl-day{margin-bottom:24px}
.pl-line{display:grid;grid-template-columns:150px minmax(0,1fr) auto;gap:16px;padding:7px 0}
.pl-line span:nth-child(2){color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pl-empty{padding:64px 0;text-align:center}
.pl-bad{color:#ff9d8a;margin-top:12px}
.pl .pl-note{margin-top:40px}
`;

  const overview = (appid) => window.appStore?.GetAppOverviewByAppID?.(appid) ?? null;

  /** Shows the first picture that loads. */
  function Picture({ app }) {
    const [tried, setTried] = useState(0);
    const src = [...((app && window.appDetailsStore?.GetHeaderImages?.(app)) ?? [])].filter(Boolean)[tried];
    return src ? h("img", { className: "pl-head", src, alt: "", loading: "lazy", onError: () => setTried(tried + 1) }) : h("div", { className: "pl-head" });
  }

  function Page() {
    const [, update] = useReducer((n) => n + 1, 0);
    useEffect(() => (listeners.add(update), () => void listeners.delete(update)), []);
    const [back, setBack] = useState(0); // weeks before the current one

    const now = Date.now(), start = plusDays(monday(now), -7 * back);
    const days = week(start), total = days.reduce((n, d) => n + d.total, 0);
    const first = Object.values(sessions).reduce((n, s) => Math.min(n, s.s), Infinity);
    const before = week(plusDays(start, -7)).reduce((n, d) => n + d.total, 0), gap = total - before;
    // In the running week, a comparison with a whole one would be unfair.
    const compare = back > 0 && before > 0 && first <= plusDays(start, -7) && Math.abs(gap) >= 6e4;
    const most = Math.max(...days.map((d) => d.total));
    const games = new Map();
    for (const s of days.flatMap((d) => d.list)) {
      const g = games.get(s.appid) ?? games.set(s.appid, { appid: s.appid, name: s.name, total: 0 }).get(s.appid);
      g.total += s.end - s.start;
    }
    const span = `${date(start, { day: "numeric", month: "short" })} – ${date(plusDays(start, 6), { day: "numeric", month: "short", year: "numeric" })}`;
    const day = (ms) => (ms === midnight(now) ? t("today") : ms === plusDays(midnight(now), -1) ? t("yesterday") : date(ms, { weekday: "long", day: "numeric", month: "long" }));
    const step = (label, sign, n, disabled) => h("button", { type: "button", "aria-label": label, title: label, disabled, onClick: () => setBack(back + n) }, sign);

    return h("div", { className: "pl" }, h("style", null, CSS), h("div", { className: "pl-in" },
      h("div", { className: "pl-top" }, h("h1", null, t("title")),
        h("div", { className: "pl-steps" }, step(t("earlier"), "‹", 1, first >= start), step(t("later"), "›", -1, back === 0))),
      problem && h("div", { className: "pl-bad", role: "status" }, t("unsaved")),
      first === Infinity ? h("div", { className: "pl-empty pl-dim" }, t("fresh")) : h(React.Fragment, null,
        h("div", { className: "pl-sum" },
          h("div", null, back === 0 ? `${t("now")}, ${span}` : back === 1 ? `${t("before")}, ${span}` : span),
          h("strong", { className: "pl-num" }, total ? time(total) : t("minutes", 0)),
          compare && h("div", { className: "pl-dim" }, t(gap < 0 ? "less" : "more", time(Math.abs(gap))))),
        h("div", { className: "pl-chart" }, days.map((d) => h("div", { key: d.from, className: d.from === midnight(now) ? "now" : "" },
          h("span", null, d.total > 0 && h("b", { className: "pl-num" }, time(d.total)), d.total > 0 && h("i", { style: { height: `${Math.max(1, (80 * d.total) / most)}%` } })),
          h("span", { className: "day" }, date(d.from, { weekday: "short" }))))),
        !total && h("div", { className: "pl-empty pl-dim" }, t("empty")),
        total > 0 && h("section", null, h("h2", null, t("games")),
          [...games.values()].sort((a, b) => b.total - a.total).map((g) => {
            const app = overview(g.appid);
            return h("button", { key: g.appid, type: "button", className: "pl-game", disabled: !app, onClick: () => api.Navigation.Navigate(`/library/app/${g.appid}`) },
              h(Picture, { app }), h("div", { className: "pl-name" }, app?.display_name ?? g.name), h("div", { className: "pl-num" }, time(g.total)));
          })),
        total > 0 && h("section", null, h("h2", null, t("days")),
          days.filter((d) => d.list.length).reverse().map((d) => h("div", { key: d.from, className: "pl-day" },
            h("h3", null, day(d.from), h("span", { className: "pl-num" }, time(d.total))),
            d.list.map((s) => h("div", { key: s.key, className: "pl-line" },
              h("span", { className: "pl-num pl-dim" }, `${clock(s.start)} – ${s.running ? t("running") : clock(s.end)}`),
              h("span", null, overview(s.appid)?.display_name ?? s.name),
              h("span", { className: "pl-num" }, time(s.end - s.start))))))),
        h("p", { className: "pl-note pl-dim" }, t("note", date(first, { day: "numeric", month: "long", year: "numeric" }))))));
  }

  const start = async () => {
    await App.WaitForServicesInitialized();
    german = (await SteamClient.Settings.GetCurrentLanguage().catch(() => null)) === "german";
    sessions = (await within(api.pluginConfig.getAll(NAME), 15000)) ?? {};
    const tick = () => look([...(window.SteamUIStore?.RunningApps ?? [])].filter(isGame));
    if (!window.SteamUIStore?.RunningApps) console.warn("[Play log] Not found in this Steam version: running games");
    tick();
    setInterval(tick, EVERY);
    api.routerHook.addRoute(ROUTE, Page);
    addMenuItem({ name: t("title"), route: ROUTE });
  };

  /** Adds an entry to the menu below "Library". */
  function addMenuItem(item) {
    watchElements((args) => {
      const p = args[1];
      if (p?.title !== "Library Supernav" || !Array.isArray(p.menuItems) || p.menuItems.some((i) => i.route === item.route)) return;
      const at = p.menuItems.findIndex((i) => i.name === "Separator");
      const items = [...p.menuItems];
      items.splice(at < 0 ? items.length : at, 0, item);
      args[1] = { ...p, menuItems: items };
    });
    omnivapor.rerender();
  }

  /**
   * Runs `look` before every element that Steam creates. While Omnivapor redraws parts of Steam, it can put back
   * an older version of these functions, and the hook is gone. So check now and then whether it is still there.
   */
  function watchElements(look) {
    const runtime = window.SP_JSX_FACTORY, probe = {};
    let alive = false;
    const hook = (args) => {
      if (args[1] === probe) alive = true;
      else look(args);
    };
    const check = () => {
      for (const f of ["jsx", "jsxs"]) {
        alive = false;
        runtime[f]("a", probe);
        if (!alive) api.beforePatch(runtime, f, hook);
      }
    };
    check();
    setInterval(check, 500);
  }

  omnivapor.register({ look, week, monday, all: () => sessions, Page });
  start().catch((e) => console.error("[Play log]", e));
})();
