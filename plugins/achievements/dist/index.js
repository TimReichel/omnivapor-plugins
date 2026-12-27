(() => {
  const NAME = "achievements", ROUTE = "/omnivapor-achievements";
  const api = omnivapor.api, React = window.SP_REACT;
  const { createElement: h, Fragment, useState, useEffect, useMemo, useReducer } = React;
  const descriptions = api.callable(NAME, "Descriptions");
  const store = "omnivapor-achievements";

  // The page speaks the same language as Steam. English and German are available.
  let language = "english";
  const texts = {
    title: ["Achievements", "Erfolge"],
    almost: ["Almost done", "Fast fertig"],
    started: ["In progress", "Angefangen"],
    untouched: ["Not started", "Noch nichts"],
    complete: ["Completed", "Komplett"],
    all: ["All", "Alle"],
    almostHint: ["75% and up, or 3 or fewer to go", "Ab 75 % oder mit höchstens 3 offenen"],
    search: ["Search games", "Spiel suchen"],
    sortPercent: ["Progress", "Fortschritt"],
    sortLeft: ["Fewest left", "Wenigste offen"],
    sortPlayed: ["Last played", "Zuletzt gespielt"],
    sortName: ["Name", "Name"],
    unlocked: ["unlocked", "freigeschaltet"],
    games: [(n) => (n === 1 ? "1 game completed" : `${n} games completed`), (n) => (n === 1 ? "1 Spiel komplett" : `${n} Spiele komplett`)],
    left: [(n) => `${n} to go`, (n) => (n === 1 ? "noch 1" : `noch ${n}`)],
    loading: ["Loading progress", "Fortschritt wird geladen"],
    loadingGame: ["Loading achievements", "Achievements werden geladen"],
    incomplete: ["Steam did not answer for all games.", "Steam hat nicht für alle Spiele geantwortet."],
    retry: ["Try again", "Nochmal versuchen"],
    none: ["No games match.", "Hier passt gerade kein Spiel."],
    failed: ["Steam did not return the achievements.", "Steam hat die Achievements nicht geliefert."],
    back: ["All games", "Alle Spiele"],
    open: ["Show in library", "In der Bibliothek zeigen"],
    guides: ["All guides", "Alle Guides"],
    missing: ["Still missing", "Fehlt noch"],
    done: ["Already unlocked", "Schon geschafft"],
    easiest: ["Most common first", "Die häufigsten zuerst"],
    reveal: ["Reveal hidden", "Versteckte aufdecken"],
    hidden: ["Hidden", "Versteckt"],
    show: ["Show description", "Beschreibung zeigen"],
    noText: ["Steam has no description for this one.", "Steam hat dazu keine Beschreibung."],
    how: ["How to get it", "So geht's"],
    close: ["Close", "Schließen"],
    searching: ["Searching guides", "Guides werden durchsucht"],
    noTip: ["The most popular guides do not mention it.", "In den beliebtesten Guides steht dazu nichts."],
    tipFailed: ["Steam did not return any guides.", "Steam hat keine Guides geliefert."],
    openGuide: ["Open guide", "Guide öffnen"],
    searchGuides: ["Search all guides", "In allen Guides suchen"],
    players: [(p) => `${p} of players`, (p) => `${p} der Spieler`],
  };
  const t = (key) => texts[key][language === "german" ? 1 : 0];
  const locale = () => (language === "german" ? "de" : "en");
  const percent = (n) => `${n.toLocaleString(locale(), { maximumFractionDigits: n < 10 ? 1 : 0 })}${locale() === "de" ? "\u00a0" : ""}%`;

  // ---- Data from Steam

  const progressCache = () => window.appAchievementProgressCache;
  const progressOf = (appid) => progressCache()?.m_achievementProgress?.mapCache.get(appid);
  const ACHIEVEMENTS = 22; // store category "Steam Achievements"
  const games = () => (window.appStore?.allApps ?? []).filter((a) => a.BHasStoreCategory?.(ACHIEVEMENTS));
  const isAlmost = (p) => p.unlocked > 0 && p.unlocked < p.total && (p.percentage >= 75 || (p.total - p.unlocked <= 3 && p.percentage >= 50));

  // Steam knows no progress for some games. They are only asked about once.
  const unknown = new Set();
  /** Makes Steam load missing or outdated progress. Returns true if an answer never came. */
  async function loadProgress(update, alive) {
    const cache = progressCache();
    if (!cache) return true;
    const stale = games().filter((a) => {
      const p = progressOf(a.appid);
      return p ? a.rt_last_time_played > p.cache_time : !unknown.has(a.appid);
    });
    let lost = false;
    for (let i = 0; i < stale.length && alive(); i += 100) {
      const part = stale.slice(i, i + 100);
      const waiting = () => part.filter((a) => cache.m_mapQueuedCacheMisses.has(a.appid));
      for (const a of part) cache.QueueCacheUpdate(a.appid);
      for (let n = 0; n < 60 && waiting().length; n++) await sleep(250);
      // Otherwise Steam believes that failed requests are still running and never asks again.
      const left = waiting();
      for (const a of left) cache.m_mapQueuedCacheMisses.delete(a.appid);
      if (left.length) lost = true;
      else for (const a of part) if (!progressOf(a.appid)) unknown.add(a.appid);
      update();
    }
    return lost;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const service = (...methods) =>
    api.findModuleExport((e) => {
      try {
        return !!e && methods.every((m) => typeof e[m] === "function");
      } catch {
        return false;
      }
    });
  const found = {};
  const guideService = () => (found.guides ??= service("QueryFiles", "GetSubSectionData"));
  const playerService = () => (found.player ??= service("GetGameAchievements", "GetAchievementsProgress"));
  async function ask(target, method, body) {
    if (!target) throw new Error(`${method} is missing in this Steam version`);
    const r = await target[method](progressCache().m_CMInterface.GetServiceTransport(), body);
    if (r.GetEResult() !== 1) throw new Error(`${method}: ${r.GetEResult()}`);
    return r.Body().toObject();
  }

  /** All achievements of a game, hidden ones with their description. */
  async function loadGame(appid) {
    const r = await SteamClient.Apps.GetMyAchievementsForApp(String(appid));
    if (r.result !== 1) throw new Error(`GetMyAchievementsForApp: ${r.result}`);
    const list = r.data.rgAchievements.map((a) => ({
      id: a.strID,
      name: a.strName,
      text: a.strDescription?.trim() ?? "",
      image: a.strImage,
      hidden: a.bHidden,
      done: a.bAchieved,
      when: a.rtUnlocked,
      rarity: a.flAchieved ?? 0,
      now: a.flCurrentProgress ?? 0,
      goal: a.flMaxProgress ?? 0,
    }));
    const empty = () => list.filter((a) => !a.text);
    if (empty().length) {
      const local = await descriptions({ appid: String(appid), language }).catch((e) => (console.warn("[Achievements]", e), {}));
      const known = typeof local === "string" ? JSON.parse(local) : local;
      for (const a of empty()) a.text = known?.[a.id] ?? "";
    }
    if (empty().length) {
      const d = await ask(playerService(), "GetGameAchievements", { appid, language }).catch((e) => (console.warn("[Achievements]", e), {}));
      const known = new Map(d.achievements?.map((a) => [a.internal_name, a.localized_desc]));
      for (const a of empty()) a.text = known.get(a.id) ?? "";
    }
    return list;
  }

  // ---- Tips from guides

  const plain = (s) =>
    (s ?? "")
      .replace(/\[(img|previewicon|previewyoutube|screenshot|looping_media)[^\]]*\][\s\S]*?\[\/\1\]/gi, " ")
      .replace(/\[(\/?(tr|p|h[1-6]|list|olist|table|quote)|\*|hr|br)[^\]]*\]/gi, "\n")
      .replace(/\[\/?(td|th)[^\]]*\]/gi, " ")
      .replace(/\[\/?[a-z][a-z0-9]*(=[^\]]*)?\]/gi, "")
      .replace(/\r/g, "")
      .replace(/[ \t\u00a0]+/g, " ")
      .replace(/ ?\n ?/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wordy = (name) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, name.length < 5 ? "gu" : "giu");

  const lineEnd = (text, from) => (text.indexOf("\n", from) + 1 || text.length + 1) - 1;

  /**
   * Finds the passage about an achievement in the sections of a guide.
   * It ends where the next achievement begins. Mere lists and passing mentions do not count.
   */
  function findTip(sections, achievement, others) {
    const LIMIT = 700;
    const name = achievement.name.trim();
    if (!name) return null;
    const own = wordy(name);
    const next = others.filter((o) => o.trim().length > 3 && !name.toLowerCase().includes(o.trim().toLowerCase())).map((o) => wordy(o.trim()));
    let best = null;
    for (const s of sections) {
      const title = plain(s.title), text = plain(s.text);
      const spots = [...text.matchAll(own)].slice(0, 20).map((m) => ({ from: m.index, to: m.index + m[0].length }));
      if (title.search(wordy(name)) >= 0) spots.push({ from: 0, to: 0, title: true });
      for (const { from, to, title: byTitle } of spots) {
        const line = text.slice(to, lineEnd(text, to));
        if (!byTitle && next.filter((n) => line.search(n) >= 0).length > 1) continue; // a list
        let end = Math.min(text.length, to + LIMIT);
        for (const n of next) {
          // Only a heading ends the passage, not a mention in the middle of a sentence.
          for (const m of text.slice(to, end).matchAll(n)) {
            const before = text.slice(0, to + m.index);
            if (/(^|\n)[^\p{L}\p{N}\n]*(\d+[^\p{L}\n]*)?$/u.test(before)) {
              end = to + m.index;
              break;
            }
          }
        }
        let tip = text.slice(to, end).replace(/^[\s:.,;"'»“”)\]–—-]+/, "");
        if (achievement.text && tip.toLowerCase().startsWith(achievement.text.toLowerCase())) tip = tip.slice(achievement.text.length).replace(/^[\s:.,;)\]–—-]+/, "");
        tip = tip.replace(/\n[^\p{L}\p{N}]*(\d+[^\p{L}\n]*)?$/u, "").trim();
        if (tip.length < 30) continue;
        const heading = byTitle || /(^|\n)[^\p{L}\n]*$/u.test(text.slice(0, from));
        const described = !!achievement.text && text.slice(from, to + 300).toLowerCase().includes(achievement.text.toLowerCase().slice(0, 40));
        const score = (heading ? 3 : 0) + (described ? 3 : 0) + Math.min(tip.length, 400) / 400;
        if (score < 3 || (best && best.score >= score)) continue;
        const cut = end < text.length && end === to + LIMIT;
        best = { score, text: cut ? tip.replace(/\s+\S*$/, "") + " …" : tip };
      }
    }
    return best;
  }

  const FILETYPE_GUIDE = 11, BY_VOTE = 0, BY_TEXT = 12;
  const guideLists = new Map(), guideTexts = new Map();
  const remember = (map, key, load) => {
    if (!map.has(key)) map.set(key, load().catch((e) => (map.delete(key), Promise.reject(e))));
    return map.get(key);
  };
  const query = async (appid, tags, more) =>
    (
      await ask(guideService(), "QueryFiles", {
        appid,
        filetype: FILETYPE_GUIDE,
        page: 1,
        requiredtags: tags,
        return_details: true,
        return_short_description: true,
        strip_description_bbcode: true,
        return_vote_data: true,
        cache_max_age_seconds: 86400,
        ...more,
      })
    ).publishedfiledetails ?? [];
  /** The most popular achievement guides, first in Steam's language, then in English. */
  const popularGuides = (appid) =>
    remember(guideLists, appid, async () => {
      const all = [];
      for (const lang of new Set([language, "english"])) all.push(...(await query(appid, [lang, "Achievements"], { query_type: BY_VOTE, numperpage: 5 })));
      return all;
    });
  const sectionsOf = (id) =>
    remember(guideTexts, id, async () => {
      const d = await ask(guideService(), "GetSubSectionData", { publishedfileid: id });
      return (d.sub_sections ?? []).sort((a, b) => a.sort_order - b.sort_order).map((s) => ({ title: s.title, text: s.description_text }));
    });

  async function loadTips(appid, achievement, names) {
    // The targeted search is an extra, without it the most popular guides remain.
    const [popular, direct] = await Promise.all([
      popularGuides(appid),
      query(appid, [], { query_type: BY_TEXT, search_text: achievement.name, numperpage: 5 }).catch(() => []),
    ]);
    const guides = [...new Map([...popular, ...direct].map((g) => [g.publishedfileid, g])).values()];
    const others = names.filter((n) => n !== achievement.name);
    const tips = await Promise.all(
      guides.map(async (g, rank) => {
        const tip = findTip(await sectionsOf(g.publishedfileid).catch(() => []), achievement, others);
        return tip && { ...tip, rank, id: g.publishedfileid, title: g.title };
      }),
    );
    return tips.filter(Boolean).sort((a, b) => Math.floor(b.score) - Math.floor(a.score) || a.rank - b.rank).slice(0, 3);
  }

  const openWeb = (url) => SteamClient.URL.ExecuteSteamURL(`steam://openurl/${url}`);
  const guideUrl = (id) => `https://steamcommunity.com/sharedfiles/filedetails/?id=${id}`;
  const searchUrl = (appid, name) => `https://steamcommunity.com/app/${appid}/guides/${name ? `?searchText=${encodeURIComponent(name)}` : ""}`;

  // ---- Interface

  // The second name is the one used until version 1.0.
  const saved = () => {
    try {
      return JSON.parse(localStorage.getItem(store) ?? localStorage.getItem("sidecar-erfolge")) ?? {};
    } catch {
      return {};
    }
  };
  const save = (change) => localStorage.setItem(store, JSON.stringify({ ...saved(), ...change }));
  // Kept when the page is left for a moment.
  const view = { appid: null, scroll: 0, filter: "almost", sort: "percent", text: "", ...saved() };
  view.appid = null;

  const CSS = `
.ach{position:absolute;inset:0;overflow-y:auto;background:var(--rl-ground,#171d25);color:var(--rl-text,#dfe3e6);font-size:14px;line-height:1.45;user-select:text}
.ach *{box-sizing:border-box}
.ach-in{max-width:1080px;margin:0 auto;padding:28px 32px 64px}
.ach h1{margin:0;font-size:26px;font-weight:700;line-height:1.2;color:#fff}
.ach h2{margin:32px 0 4px;font-size:17px;font-weight:700;color:#fff}
.ach-dim{color:var(--rl-text-2,#a3adb8)}
.ach-num{font-variant-numeric:tabular-nums}
.ach-bar{height:6px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden}
.ach-bar>i{display:block;height:100%;border-radius:3px;background:var(--rl-accent,#1a9fff)}
.ach button{font:inherit;color:inherit;border:0;background:rgba(255,255,255,.08);border-radius:8px;padding:7px 13px;cursor:pointer;white-space:nowrap}
.ach button:hover{background:rgba(255,255,255,.15)}
.ach button:focus-visible,.ach input:focus-visible,.ach select:focus-visible{outline:2px solid var(--rl-accent,#1a9fff);outline-offset:2px}
.ach button.on{background:#fff;color:#14181d}
.ach button.link{background:none;padding:4px 0;color:var(--rl-text-2,#a3adb8);text-decoration:underline;text-underline-offset:3px}
.ach button.link:hover{color:#fff}
.ach-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:22px 0 6px}
.ach-tools input,.ach-tools select{font:inherit;color:#fff;background:rgba(255,255,255,.08);border:0;border-radius:8px;padding:7px 12px;min-width:0}
.ach-tools input{width:190px;margin-left:auto}
.ach-tools option{background:#1d232b;color:#fff}
.ach-tools input::placeholder{color:var(--rl-text-2,#a3adb8)}
.ach-game{display:grid!important;grid-template-columns:104px minmax(0,1fr) 190px 78px;gap:18px;align-items:center;width:100%;text-align:left;background:none!important;border-radius:10px!important;padding:9px 12px!important;margin:0 -12px;width:calc(100% + 24px)!important}
.ach-game:hover{background:rgba(255,255,255,.07)!important}
.ach-art{width:104px;height:49px;border-radius:6px;object-fit:cover;background:rgba(255,255,255,.06);display:block}
.ach-name{font-weight:600;font-size:15px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ach-right{text-align:right}
.ach-head{display:flex;gap:20px;align-items:center;margin:18px 0 0}
.ach-head .ach-art{width:184px;height:86px;border-radius:8px}
.ach-head>div{flex:1;min-width:0}
.ach-row{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:16px;padding:14px 0;border-top:1px solid rgba(255,255,255,.08)}
.ach-row>img{width:52px;height:52px;border-radius:6px;background:rgba(255,255,255,.06)}
.ach-row .ach-name{white-space:normal}
.ach-tag{font-size:12px;font-weight:600;border:1px solid rgba(255,255,255,.28);border-radius:5px;padding:0 6px;margin-left:8px;color:var(--rl-text-2,#a3adb8);white-space:nowrap}
.ach-count{display:grid;grid-template-columns:minmax(0,220px) auto;gap:10px;align-items:center;margin-top:8px}
.ach-tips{grid-column:2/-1;background:rgba(255,255,255,.055);border-radius:10px;padding:14px 16px;max-width:760px}
.ach-tip+.ach-tip{margin-top:16px;padding-top:16px;border-top:1px solid rgba(255,255,255,.1)}
.ach-tip p{margin:4px 0 8px;white-space:pre-line;overflow-wrap:anywhere}
.ach-note{padding:36px 0}
@media (max-width:820px){.ach-in{padding:20px 20px 48px}.ach-game{grid-template-columns:84px minmax(0,1fr) 70px}.ach-game .ach-mid{display:none}.ach-art{width:84px;height:40px}.ach-tools input{margin-left:0;flex:1}}
`;

  const button = (label, onClick, props) => h("button", { type: "button", onClick, ...props }, label);
  const Bar = ({ value }) => h("div", { className: "ach-bar" }, h("i", { style: { width: `${Math.max(0, Math.min(100, value))}%` } }));
  const Art = ({ app }) => {
    const [tried, setTried] = useState(0);
    const sources = useMemo(() => window.appDetailsStore?.GetHeaderImages?.(app) ?? [], [app]);
    const src = sources[tried];
    return src ? h("img", { className: "ach-art", src, alt: "", loading: "lazy", onError: () => setTried(tried + 1) }) : h("div", { className: "ach-art" });
  };

  const filters = {
    almost: isAlmost,
    started: (p) => p.unlocked > 0 && p.unlocked < p.total,
    untouched: (p) => p.unlocked === 0,
    complete: (p) => p.unlocked >= p.total,
    all: () => true,
  };
  const byName = (a, b) => a.app.display_name.localeCompare(b.app.display_name, locale());
  const sorts = {
    percent: (a, b) => b.p.percentage - a.p.percentage || byName(a, b),
    left: (a, b) => a.p.total - a.p.unlocked - (b.p.total - b.p.unlocked) || byName(a, b),
    played: (a, b) => b.app.rt_last_time_played - a.app.rt_last_time_played || byName(a, b),
    name: byName,
  };

  function Games({ open }) {
    const [, update] = useReducer((n) => n + 1, 0);
    const [busy, setBusy] = useState(true);
    const [lost, setLost] = useState(false);
    const [round, again] = useReducer((n) => n + 1, 0);
    useEffect(() => {
      let on = true;
      setBusy(true);
      loadProgress(update, () => on)
        .then((l) => on && setLost(l), (e) => console.error("[Achievements]", e))
        .finally(() => on && setBusy(false));
      return () => void (on = false);
    }, [round]);
    const set = (change) => {
      Object.assign(view, change);
      if (!("text" in change)) save(change);
      update();
    };
    const all = games().map((app) => ({ app, p: progressOf(app.appid) })).filter((g) => g.p?.total > 0);
    const wanted = view.text.trim().toLowerCase();
    const shown = all
      .filter((g) => filters[view.filter](g.p) && g.app.display_name.toLowerCase().includes(wanted))
      .sort(sorts[view.sort]);
    const sum = all.reduce((n, g) => n + g.p.unlocked, 0);
    return h(
      Fragment,
      null,
      h("h1", null, t("title")),
      h("div", { className: "ach-dim ach-num" }, `${sum.toLocaleString(locale())} ${t("unlocked")}, ${t("games")(all.filter((g) => filters.complete(g.p)).length)}`),
      h(
        "div",
        { className: "ach-tools" },
        Object.keys(filters).map((k) =>
          button(`${t(k)} ${all.filter((g) => filters[k](g.p)).length}`, () => set({ filter: k }), { key: k, className: view.filter === k ? "on" : "", "aria-pressed": view.filter === k }),
        ),
        h("input", { type: "search", placeholder: t("search"), "aria-label": t("search"), value: view.text, onChange: (e) => set({ text: e.target.value }) }),
        h(
          "select",
          { value: view.sort, "aria-label": t("sortPercent"), onChange: (e) => set({ sort: e.target.value }) },
          [["percent", "sortPercent"], ["left", "sortLeft"], ["played", "sortPlayed"], ["name", "sortName"]].map(([k, label]) => h("option", { key: k, value: k }, t(label))),
        ),
      ),
      h("div", { className: "ach-dim", style: { minHeight: 34, paddingTop: 4 } }, busy ? `${t("loading")} …` : view.filter === "almost" ? t("almostHint") : ""),
      shown.map(({ app, p }) =>
        h(
          "button",
          { key: app.appid, type: "button", className: "ach-game", onClick: () => open(app.appid) },
          h(Art, { app }),
          h("div", { className: "ach-name" }, app.display_name),
          h("div", { className: "ach-mid" }, h(Bar, { value: p.percentage }), h("div", { className: "ach-dim ach-num", style: { marginTop: 4 } }, `${p.unlocked} / ${p.total}`)),
          h("div", { className: "ach-right ach-num" }, h("div", null, percent(Math.floor(p.percentage))), p.unlocked < p.total && h("div", { className: "ach-dim" }, t("left")(p.total - p.unlocked))),
        ),
      ),
      !shown.length && !busy && h("div", { className: "ach-dim ach-note" }, t("none")),
      !busy && lost && h("div", { className: "ach-dim", style: { marginTop: 24 } }, t("incomplete"), " ", button(t("retry"), again, { className: "link" })),
    );
  }

  function Tips({ appid, achievement, names }) {
    const [state, setState] = useState(null);
    useEffect(() => {
      let on = true;
      loadTips(appid, achievement, names).then(
        (tips) => on && setState({ tips }),
        (e) => (console.warn("[Achievements]", e), on && setState({ failed: true, tips: [] })),
      );
      return () => void (on = false);
    }, [appid, achievement.id]);
    return h(
      "div",
      { className: "ach-tips" },
      !state && `${t("searching")} …`,
      state?.tips.map((tip) =>
        h("div", { key: tip.id, className: "ach-tip" }, h("strong", null, tip.title), h("p", null, tip.text), button(t("openGuide"), () => openWeb(guideUrl(tip.id)))),
      ),
      state && !state.tips.length && h("div", { style: { marginBottom: 8 } }, t(state.failed ? "tipFailed" : "noTip")),
      state && h("div", { style: { marginTop: 8 } }, button(t("searchGuides"), () => openWeb(searchUrl(appid, achievement.name)), { className: "link" })),
    );
  }

  function Row({ appid, a, names, reveal }) {
    const [shown, setShown] = useState(false);
    const [tips, setTips] = useState(false);
    const covered = a.hidden && !a.done && !reveal && !shown;
    const day = a.done && a.when ? new Date(a.when * 1000).toLocaleDateString(locale(), { dateStyle: "medium" }) : null;
    return h(
      "div",
      { className: "ach-row" },
      h("img", { src: a.image, alt: "", loading: "lazy" }),
      h(
        "div",
        null,
        h("div", { className: "ach-name" }, a.name, a.hidden && h("span", { className: "ach-tag" }, t("hidden"))),
        covered ? button(t("show"), () => setShown(true), { className: "link" }) : h("div", { className: "ach-dim" }, a.text || t("noText")),
        !a.done && a.goal > 1 && h("div", { className: "ach-count ach-num" }, h(Bar, { value: (100 * a.now) / a.goal }), `${a.now.toLocaleString(locale())} / ${a.goal.toLocaleString(locale())}`),
      ),
      h(
        "div",
        { className: "ach-right" },
        !a.done && button(t(tips ? "close" : "how"), () => setTips(!tips), { "aria-expanded": tips }),
        h("div", { className: "ach-dim ach-num", style: { marginTop: 4 } }, day ?? t("players")(percent(a.rarity))),
      ),
      tips && h(Tips, { appid, achievement: a, names }),
    );
  }

  function Game({ appid, back }) {
    const [list, setList] = useState(null);
    const [failed, setFailed] = useState(false);
    const [reveal, setReveal] = useState(!!saved().reveal);
    const [round, again] = useReducer((n) => n + 1, 0);
    const app = window.appStore.GetAppOverviewByAppID(appid);
    useEffect(() => {
      let on = true;
      setFailed(false);
      loadGame(appid).then((l) => on && setList(l), (e) => (console.error("[Achievements]", e), on && setFailed(true)));
      return () => void (on = false);
    }, [appid, round]);
    useEffect(() => {
      const r = SteamClient.GameSessions?.RegisterForAchievementNotification?.((e) => e.unAppID === appid && again());
      return () => r?.unregister?.();
    }, [appid]);
    const names = useMemo(() => list?.map((a) => a.name) ?? [], [list]);
    const open = list?.filter((a) => !a.done).sort((a, b) => b.rarity - a.rarity) ?? [];
    const done = list?.filter((a) => a.done).sort((a, b) => b.when - a.when) ?? [];
    const rows = (l) => l.map((a) => h(Row, { key: a.id, appid, a, names, reveal }));
    const share = list?.length ? (100 * done.length) / list.length : 0;
    return h(
      Fragment,
      null,
      button(`‹ ${t("back")}`, back),
      h(
        "div",
        { className: "ach-head" },
        h(Art, { app }),
        h(
          "div",
          null,
          h("h1", null, app.display_name),
          list && h("div", { className: "ach-dim ach-num", style: { margin: "4px 0 10px" } }, `${done.length} / ${list.length}, ${percent(Math.floor(share))}`),
          list && h(Bar, { value: share }),
        ),
      ),
      h(
        "div",
        { className: "ach-tools" },
        button(t("open"), () => api.Navigation.Navigate(`/library/app/${appid}`)),
        button(t("guides"), () => openWeb(searchUrl(appid))),
        open.some((a) => a.hidden) &&
          button(t("reveal"), () => (save({ reveal: !reveal }), setReveal(!reveal)), { className: reveal ? "on" : "", "aria-pressed": reveal }),
      ),
      failed && h("div", { className: "ach-note" }, t("failed"), " ", button(t("retry"), again)),
      !list && !failed && h("div", { className: "ach-dim ach-note" }, `${t("loadingGame")} …`),
      open.length > 0 && h(Fragment, null, h("h2", null, `${t("missing")} (${open.length})`), h("div", { className: "ach-dim", style: { marginBottom: 12 } }, t("easiest")), rows(open)),
      done.length > 0 && h(Fragment, null, h("h2", { style: { marginBottom: 12 } }, `${t("done")} (${done.length})`), rows(done)),
    );
  }

  function Page() {
    const [appid, setAppid] = useState(view.appid);
    const box = React.useRef(null);
    React.useLayoutEffect(() => {
      if (box.current) box.current.scrollTop = appid ? 0 : view.scroll;
    }, [appid]);
    const go = (id) => {
      if (id) view.scroll = box.current?.scrollTop ?? 0;
      setAppid((view.appid = id));
    };
    return h(
      "div",
      { className: "ach", ref: box },
      h("style", null, CSS),
      h("div", { className: "ach-in" }, appid ? h(Game, { key: appid, appid, back: () => go(null) }) : h(Games, { open: go })),
    );
  }

  /** Adds an entry to the menu below "Library". */
  function addMenuItem() {
    const runtime = window.SP_JSX_FACTORY;
    const add = (args) => {
      const p = args[1];
      if (p?.title === "Library Supernav" && Array.isArray(p.menuItems) && !p.menuItems.some((i) => i.route === ROUTE)) {
        const at = p.menuItems.findIndex((i) => i.name === "Separator");
        const items = [...p.menuItems];
        items.splice(at < 0 ? items.length : at, 0, { name: t("title"), route: ROUTE });
        args[1] = { ...p, menuItems: items };
      }
    };
    for (const f of ["jsx", "jsxs"]) api.beforePatch(runtime, f, add);
    omnivapor.rerender();
  }

  const start = async () => {
    await App.WaitForServicesInitialized();
    language = (await SteamClient.Settings.GetCurrentLanguage().catch(() => null)) || language;
    api.routerHook.addRoute(ROUTE, Page);
    addMenuItem();
  };

  omnivapor.register({ findTip, Page });
  start().catch((e) => console.error("[Achievements]", e));
})();
