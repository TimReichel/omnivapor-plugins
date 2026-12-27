(() => {
  const NAME = "erfolge", ROUTE = "/sidecar-erfolge";
  const api = window.MILLENNIUM_API, React = window.SP_REACT;
  const { createElement: h, Fragment, useState, useEffect, useMemo, useReducer } = React;
  const self = ((window.PLUGIN_LIST ||= {})[NAME] ||= {});
  const descriptions = api.callable(NAME, "Descriptions");
  const store = "sidecar-erfolge";

  // Die Seite spricht dieselbe Sprache wie Steam. Deutsch und Englisch sind übersetzt.
  let language = "english";
  const texts = {
    title: ["Erfolge", "Achievements"],
    almost: ["Fast fertig", "Almost done"],
    started: ["Angefangen", "In progress"],
    untouched: ["Noch nichts", "Not started"],
    complete: ["Komplett", "Completed"],
    all: ["Alle", "All"],
    almostHint: ["Ab 75 % oder mit höchstens 3 offenen", "75% and up, or 3 or fewer to go"],
    search: ["Spiel suchen", "Search games"],
    sortPercent: ["Fortschritt", "Progress"],
    sortLeft: ["Wenigste offen", "Fewest left"],
    sortPlayed: ["Zuletzt gespielt", "Last played"],
    sortName: ["Name", "Name"],
    unlocked: ["freigeschaltet", "unlocked"],
    games: [(n) => (n === 1 ? "1 Spiel komplett" : `${n} Spiele komplett`), (n) => (n === 1 ? "1 game completed" : `${n} games completed`)],
    left: [(n) => (n === 1 ? "noch 1" : `noch ${n}`), (n) => `${n} to go`],
    loading: ["Fortschritt wird geladen", "Loading progress"],
    loadingGame: ["Achievements werden geladen", "Loading achievements"],
    incomplete: ["Steam hat nicht für alle Spiele geantwortet.", "Steam did not answer for all games."],
    retry: ["Nochmal versuchen", "Try again"],
    none: ["Hier passt gerade kein Spiel.", "No games match."],
    failed: ["Steam hat die Achievements nicht geliefert.", "Steam did not return the achievements."],
    back: ["Alle Spiele", "All games"],
    open: ["In der Bibliothek zeigen", "Show in library"],
    guides: ["Alle Guides", "All guides"],
    missing: ["Fehlt noch", "Still missing"],
    done: ["Schon geschafft", "Already unlocked"],
    easiest: ["Die häufigsten zuerst", "Most common first"],
    reveal: ["Versteckte aufdecken", "Reveal hidden"],
    hidden: ["Versteckt", "Hidden"],
    show: ["Beschreibung zeigen", "Show description"],
    noText: ["Steam hat dazu keine Beschreibung.", "Steam has no description for this one."],
    how: ["So geht's", "How to get it"],
    close: ["Schließen", "Close"],
    searching: ["Guides werden durchsucht", "Searching guides"],
    noTip: ["In den beliebtesten Guides steht dazu nichts.", "The most popular guides do not mention it."],
    tipFailed: ["Steam hat keine Guides geliefert.", "Steam did not return any guides."],
    openGuide: ["Guide öffnen", "Open guide"],
    searchGuides: ["In allen Guides suchen", "Search all guides"],
    players: [(p) => `${p} der Spieler`, (p) => `${p} of players`],
  };
  const t = (key) => texts[key][language === "german" ? 0 : 1];
  const locale = () => (language === "german" ? "de" : "en");
  const percent = (n) => `${n.toLocaleString(locale(), { maximumFractionDigits: n < 10 ? 1 : 0 })}${locale() === "de" ? "\u00a0" : ""}%`;

  // ---- Daten aus Steam

  const progressCache = () => window.appAchievementProgressCache;
  const progressOf = (appid) => progressCache()?.m_achievementProgress?.mapCache.get(appid);
  const ACHIEVEMENTS = 22; // Shop-Kategorie „Steam-Errungenschaften“
  const games = () => (window.appStore?.allApps ?? []).filter((a) => a.BHasStoreCategory?.(ACHIEVEMENTS));
  const isAlmost = (p) => p.unlocked > 0 && p.unlocked < p.total && (p.percentage >= 75 || (p.total - p.unlocked <= 3 && p.percentage >= 50));

  // Zu manchen Spielen kennt Steam keinen Fortschritt. Danach wird nur einmal gefragt.
  const unknown = new Set();
  /** Lässt Steam fehlenden oder veralteten Fortschritt nachladen. Liefert true, wenn eine Antwort ausblieb. */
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
      // Steam hält gescheiterte Anfragen sonst für laufend und fragt nie wieder.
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
    if (!target) throw new Error(`${method} fehlt in dieser Steam-Version`);
    const r = await target[method](progressCache().m_CMInterface.GetServiceTransport(), body);
    if (r.GetEResult() !== 1) throw new Error(`${method}: ${r.GetEResult()}`);
    return r.Body().toObject();
  }

  /** Alle Achievements eines Spiels, bei versteckten mit Beschreibung. */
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
      const local = await descriptions({ appid: String(appid), language }).catch((e) => (console.warn("[Erfolge]", e), {}));
      const known = typeof local === "string" ? JSON.parse(local) : local;
      for (const a of empty()) a.text = known?.[a.id] ?? "";
    }
    if (empty().length) {
      const d = await ask(playerService(), "GetGameAchievements", { appid, language }).catch((e) => (console.warn("[Erfolge]", e), {}));
      const known = new Map(d.achievements?.map((a) => [a.internal_name, a.localized_desc]));
      for (const a of empty()) a.text = known.get(a.id) ?? "";
    }
    return list;
  }

  // ---- Tipps aus Guides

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
   * Sucht in den Abschnitten eines Guides die Stelle zu einem Achievement.
   * Sie endet, wo das nächste Achievement beginnt. Reine Aufzählungen und beiläufige Nennungen zählen nicht.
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
        if (!byTitle && next.filter((n) => line.search(n) >= 0).length > 1) continue; // Aufzählung
        let end = Math.min(text.length, to + LIMIT);
        for (const n of next) {
          // Nur eine Überschrift beendet die Stelle, keine Erwähnung mitten im Satz.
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
  /** Die beliebtesten Achievement-Guides, erst in Steams Sprache, dann auf Englisch. */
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
    // Die gezielte Suche ist ein Zusatz, ohne sie bleiben die beliebtesten Guides.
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

  // ---- Oberfläche

  const saved = () => {
    try {
      return JSON.parse(localStorage.getItem(store)) ?? {};
    } catch {
      return {};
    }
  };
  const save = (change) => localStorage.setItem(store, JSON.stringify({ ...saved(), ...change }));
  // Bleibt erhalten, wenn man die Seite kurz verlässt.
  const view = { appid: null, scroll: 0, filter: "almost", sort: "percent", text: "", ...saved() };
  view.appid = null;

  const CSS = `
.erf{position:absolute;inset:0;overflow-y:auto;background:var(--rl-grund,#171d25);color:var(--rl-text,#dfe3e6);font-size:14px;line-height:1.45;user-select:text}
.erf *{box-sizing:border-box}
.erf-in{max-width:1080px;margin:0 auto;padding:28px 32px 64px}
.erf h1{margin:0;font-size:26px;font-weight:700;line-height:1.2;color:#fff}
.erf h2{margin:32px 0 4px;font-size:17px;font-weight:700;color:#fff}
.erf-dim{color:var(--rl-text-2,#a3adb8)}
.erf-num{font-variant-numeric:tabular-nums}
.erf-bar{height:6px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden}
.erf-bar>i{display:block;height:100%;border-radius:3px;background:var(--rl-akzent,#1a9fff)}
.erf button{font:inherit;color:inherit;border:0;background:rgba(255,255,255,.08);border-radius:8px;padding:7px 13px;cursor:pointer;white-space:nowrap}
.erf button:hover{background:rgba(255,255,255,.15)}
.erf button:focus-visible,.erf input:focus-visible,.erf select:focus-visible{outline:2px solid var(--rl-akzent,#1a9fff);outline-offset:2px}
.erf button.on{background:#fff;color:#14181d}
.erf button.link{background:none;padding:4px 0;color:var(--rl-text-2,#a3adb8);text-decoration:underline;text-underline-offset:3px}
.erf button.link:hover{color:#fff}
.erf-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:22px 0 6px}
.erf-tools input,.erf-tools select{font:inherit;color:#fff;background:rgba(255,255,255,.08);border:0;border-radius:8px;padding:7px 12px;min-width:0}
.erf-tools input{width:190px;margin-left:auto}
.erf-tools option{background:#1d232b;color:#fff}
.erf-tools input::placeholder{color:var(--rl-text-2,#a3adb8)}
.erf-game{display:grid!important;grid-template-columns:104px minmax(0,1fr) 190px 78px;gap:18px;align-items:center;width:100%;text-align:left;background:none!important;border-radius:10px!important;padding:9px 12px!important;margin:0 -12px;width:calc(100% + 24px)!important}
.erf-game:hover{background:rgba(255,255,255,.07)!important}
.erf-art{width:104px;height:49px;border-radius:6px;object-fit:cover;background:rgba(255,255,255,.06);display:block}
.erf-name{font-weight:600;font-size:15px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.erf-right{text-align:right}
.erf-head{display:flex;gap:20px;align-items:center;margin:18px 0 0}
.erf-head .erf-art{width:184px;height:86px;border-radius:8px}
.erf-head>div{flex:1;min-width:0}
.erf-row{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:16px;padding:14px 0;border-top:1px solid rgba(255,255,255,.08)}
.erf-row>img{width:52px;height:52px;border-radius:6px;background:rgba(255,255,255,.06)}
.erf-row .erf-name{white-space:normal}
.erf-tag{font-size:12px;font-weight:600;border:1px solid rgba(255,255,255,.28);border-radius:5px;padding:0 6px;margin-left:8px;color:var(--rl-text-2,#a3adb8);white-space:nowrap}
.erf-count{display:grid;grid-template-columns:minmax(0,220px) auto;gap:10px;align-items:center;margin-top:8px}
.erf-tips{grid-column:2/-1;background:rgba(255,255,255,.055);border-radius:10px;padding:14px 16px;max-width:760px}
.erf-tip+.erf-tip{margin-top:16px;padding-top:16px;border-top:1px solid rgba(255,255,255,.1)}
.erf-tip p{margin:4px 0 8px;white-space:pre-line;overflow-wrap:anywhere}
.erf-note{padding:36px 0}
@media (max-width:820px){.erf-in{padding:20px 20px 48px}.erf-game{grid-template-columns:84px minmax(0,1fr) 70px}.erf-game .erf-mid{display:none}.erf-art{width:84px;height:40px}.erf-tools input{margin-left:0;flex:1}}
`;

  const button = (label, onClick, props) => h("button", { type: "button", onClick, ...props }, label);
  const Bar = ({ value }) => h("div", { className: "erf-bar" }, h("i", { style: { width: `${Math.max(0, Math.min(100, value))}%` } }));
  const Art = ({ app }) => {
    const [tried, setTried] = useState(0);
    const sources = useMemo(() => window.appDetailsStore?.GetHeaderImages?.(app) ?? [], [app]);
    const src = sources[tried];
    return src ? h("img", { className: "erf-art", src, alt: "", loading: "lazy", onError: () => setTried(tried + 1) }) : h("div", { className: "erf-art" });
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
        .then((l) => on && setLost(l), (e) => console.error("[Erfolge]", e))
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
      h("div", { className: "erf-dim erf-num" }, `${sum.toLocaleString(locale())} ${t("unlocked")}, ${t("games")(all.filter((g) => filters.complete(g.p)).length)}`),
      h(
        "div",
        { className: "erf-tools" },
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
      h("div", { className: "erf-dim", style: { minHeight: 34, paddingTop: 4 } }, busy ? `${t("loading")} …` : view.filter === "almost" ? t("almostHint") : ""),
      shown.map(({ app, p }) =>
        h(
          "button",
          { key: app.appid, type: "button", className: "erf-game", onClick: () => open(app.appid) },
          h(Art, { app }),
          h("div", { className: "erf-name" }, app.display_name),
          h("div", { className: "erf-mid" }, h(Bar, { value: p.percentage }), h("div", { className: "erf-dim erf-num", style: { marginTop: 4 } }, `${p.unlocked} / ${p.total}`)),
          h("div", { className: "erf-right erf-num" }, h("div", null, percent(Math.floor(p.percentage))), p.unlocked < p.total && h("div", { className: "erf-dim" }, t("left")(p.total - p.unlocked))),
        ),
      ),
      !shown.length && !busy && h("div", { className: "erf-dim erf-note" }, t("none")),
      !busy && lost && h("div", { className: "erf-dim", style: { marginTop: 24 } }, t("incomplete"), " ", button(t("retry"), again, { className: "link" })),
    );
  }

  function Tips({ appid, achievement, names }) {
    const [state, setState] = useState(null);
    useEffect(() => {
      let on = true;
      loadTips(appid, achievement, names).then(
        (tips) => on && setState({ tips }),
        (e) => (console.warn("[Erfolge]", e), on && setState({ failed: true, tips: [] })),
      );
      return () => void (on = false);
    }, [appid, achievement.id]);
    return h(
      "div",
      { className: "erf-tips" },
      !state && `${t("searching")} …`,
      state?.tips.map((tip) =>
        h("div", { key: tip.id, className: "erf-tip" }, h("strong", null, tip.title), h("p", null, tip.text), button(t("openGuide"), () => openWeb(guideUrl(tip.id)))),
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
      { className: "erf-row" },
      h("img", { src: a.image, alt: "", loading: "lazy" }),
      h(
        "div",
        null,
        h("div", { className: "erf-name" }, a.name, a.hidden && h("span", { className: "erf-tag" }, t("hidden"))),
        covered ? button(t("show"), () => setShown(true), { className: "link" }) : h("div", { className: "erf-dim" }, a.text || t("noText")),
        !a.done && a.goal > 1 && h("div", { className: "erf-count erf-num" }, h(Bar, { value: (100 * a.now) / a.goal }), `${a.now.toLocaleString(locale())} / ${a.goal.toLocaleString(locale())}`),
      ),
      h(
        "div",
        { className: "erf-right" },
        !a.done && button(t(tips ? "close" : "how"), () => setTips(!tips), { "aria-expanded": tips }),
        h("div", { className: "erf-dim erf-num", style: { marginTop: 4 } }, day ?? t("players")(percent(a.rarity))),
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
      loadGame(appid).then((l) => on && setList(l), (e) => (console.error("[Erfolge]", e), on && setFailed(true)));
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
        { className: "erf-head" },
        h(Art, { app }),
        h(
          "div",
          null,
          h("h1", null, app.display_name),
          list && h("div", { className: "erf-dim erf-num", style: { margin: "4px 0 10px" } }, `${done.length} / ${list.length}, ${percent(Math.floor(share))}`),
          list && h(Bar, { value: share }),
        ),
      ),
      h(
        "div",
        { className: "erf-tools" },
        button(t("open"), () => api.Navigation.Navigate(`/library/app/${appid}`)),
        button(t("guides"), () => openWeb(searchUrl(appid))),
        open.some((a) => a.hidden) &&
          button(t("reveal"), () => (save({ reveal: !reveal }), setReveal(!reveal)), { className: reveal ? "on" : "", "aria-pressed": reveal }),
      ),
      failed && h("div", { className: "erf-note" }, t("failed"), " ", button(t("retry"), again)),
      !list && !failed && h("div", { className: "erf-dim erf-note" }, `${t("loadingGame")} …`),
      open.length > 0 && h(Fragment, null, h("h2", null, `${t("missing")} (${open.length})`), h("div", { className: "erf-dim", style: { marginBottom: 12 } }, t("easiest")), rows(open)),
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
      { className: "erf", ref: box },
      h("style", null, CSS),
      h("div", { className: "erf-in" }, appid ? h(Game, { key: appid, appid, back: () => go(null) }) : h(Games, { open: go })),
    );
  }

  /** Ergänzt im Menü unter „Bibliothek“ einen Eintrag. */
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
    window.MILLENNIUM_STEAM_FORCE_RERENDER?.();
  }

  const start = async () => {
    await App.WaitForServicesInitialized();
    language = (await SteamClient.Settings.GetCurrentLanguage().catch(() => null)) || language;
    api.routerHook.addRoute(ROUTE, Page);
    addMenuItem();
  };

  Object.assign(self, { default: start, findTip, Page, __millennium_internal_plugin_name_do_not_use_or_change__: NAME });
  start().catch((e) => console.error("[Erfolge]", e));
  window.MILLENNIUM_BACKEND_IPC?.postMessage(1, { pluginName: NAME });
})();
