// Clean up: shows what takes up space and has not been played for long. Written by hand, no build step.
(() => {
  const ROUTE = "/omnivapor-cleanup";
  const api = omnivapor.api, React = window.SP_REACT;
  const { createElement: h, useState, useEffect, useReducer, useRef } = React;

  // The page speaks the same language as Steam. English and German are available.
  let german = false;
  const locale = () => (german ? "de" : "en");
  const texts = {
    title: ["Clean up", "Aufräumen"],
    free: [(a, b) => `${a} free of ${b}`, (a, b) => `${a} von ${b} frei`],
    games: [(n) => (n === "1" ? "1 game" : `${n} games`), (n) => (n === "1" ? "1 Spiel" : `${n} Spiele`)],
    onDrive: [(g, s) => `${g}, ${s}`, (g, s) => `${g}, ${s}`],
    show: ["Show", "Anzeigen"],
    all: ["All", "Alle"],
    never: ["Never played", "Nie gespielt"],
    half: ["Not for 6 months", "Seit 6 Monaten nicht"],
    year: ["Not for a year", "Seit einem Jahr nicht"],
    sort: ["Sort by", "Sortieren nach"],
    size: ["Size", "Größe"],
    last: ["Last played", "Zuletzt gespielt"],
    played: [(ago) => `Last played ${ago}`, (ago) => `Zuletzt gespielt ${ago}`],
    hours: [(n) => `${n} hrs in total`, (n) => `${n} Std. insgesamt`],
    done: ["Done in Backlog", "Im Backlog durch"],
    none: ["No installed game fits.", "Kein installiertes Spiel passt."],
    pick: ["Tick the games you want to remove.", "Hake die Spiele an, die weg sollen."],
    picked: [(g, s) => `${g} selected, frees up ${s}`, (g, s) => `${g} ausgewählt, macht ${s} frei`],
    remove: ["Uninstall", "Deinstallieren"],
    sure: [(g) => `Uninstall ${g}?`, (g) => `${g} deinstallieren?`],
    frees: [(s) => `This frees up ${s}. The games stay in your library and can be installed again.`, (s) => `Das macht ${s} frei. Die Spiele bleiben in deiner Bibliothek und lassen sich wieder installieren.`],
    cancel: ["Cancel", "Abbrechen"],
    clear: ["Clear selection", "Auswahl aufheben"],
    open: [(n) => `Show ${n}`, (n) => `${n} zeigen`],
    loading: ["Looking through your drives", "Deine Laufwerke werden durchgesehen"],
    failed: ["Steam did not return the drives.", "Steam hat die Laufwerke nicht geliefert."],
    retry: ["Try again", "Nochmal versuchen"],
    note: [
      "Saved games outside the game folder and in the Steam Cloud stay. Games from other launchers are not listed, because Steam does not know their size.",
      "Spielstände außerhalb des Spielordners und in der Steam Cloud bleiben. Spiele aus anderen Launchern fehlen hier, weil Steam ihre Größe nicht kennt.",
    ],
  };
  const t = (key, ...values) => {
    const text = texts[key][german ? 1 : 0];
    return typeof text === "function" ? text(...values) : text;
  };
  const number = (n, digits = 0) => n.toLocaleString(locale(), { maximumFractionDigits: digits });
  // Counted like Steam and Windows do: 1 GB is 1024 MB.
  const size = (bytes) => {
    const gb = bytes / 2 ** 30;
    return gb >= 1000 ? `${number(gb / 1024, 1)} TB` : gb >= 1 ? `${number(gb, gb < 10 ? 1 : 0)} GB` : `${number(Math.ceil(bytes / 2 ** 20))} MB`;
  };
  /** "yesterday", "3 weeks ago" */
  const ago = (seconds) => {
    const midnight = (d) => new Date(d).setHours(0, 0, 0, 0);
    const days = Math.max(0, Math.round((midnight(Date.now()) - midnight(seconds * 1000)) / 864e5));
    const [n, unit] = days < 14 ? [days, "day"] : days < 60 ? [Math.floor(days / 7), "week"] : days < 730 ? [Math.floor(days / 30.5), "month"] : [Math.floor(days / 365), "year"];
    return new Intl.RelativeTimeFormat(locale(), { numeric: "auto" }).format(-n, unit);
  };

  const overview = (appid) => window.appStore.GetAppOverviewByAppID(appid);
  const bytes = (n) => Number(n) || 0;

  /** Steam's folders with the games in them. Tools and the redistributables are left out. */
  async function load() {
    const folders = await window.SteamClient.InstallFolder.GetInstallFolders();
    if (!Array.isArray(folders)) throw new Error("GetInstallFolders returned nothing");
    // A mark from the Backlog plugin helps to decide. Without that plugin there is none.
    const marks = (await api.pluginConfig.getAll("backlog").catch(() => null)) ?? {};
    return folders.map((f) => ({
      index: f.nFolderIndex,
      name: f.strUserLabel || f.strDriveName || f.strFolderPath,
      path: f.strFolderPath,
      total: bytes(f.nCapacity),
      free: bytes(f.nFreeSpace),
      games: (f.vecApps ?? []).flatMap((a) => {
        const app = overview(a.nAppID);
        if (app?.app_type !== 1 && app?.app_type !== 8) return []; // games and demos
        return [{
          appid: a.nAppID, folder: f.nFolderIndex, app, name: app.display_name,
          size: bytes(a.nUsedSize), // with DLC and workshop
          last: app.rt_last_time_played || 0, minutes: app.minutes_playtime_forever || 0, done: marks[a.nAppID]?.s === "done",
        }];
      }),
    }));
  }

  const DAY = 86400;
  const FILTERS = {
    all: () => true,
    never: (g) => !g.last && !g.minutes,
    half: (g) => g.last < Date.now() / 1000 - 182 * DAY,
    year: (g) => g.last < Date.now() / 1000 - 365 * DAY,
  };
  const SORTS = { size: (a, b) => b.size - a.size, last: (a, b) => a.last - b.last || b.size - a.size };

  const CSS = `
.cu{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--rl-ground,#171d25);color:var(--rl-text,#dfe3e6);font-size:14px;line-height:1.45;--dim:var(--rl-text-2,#a3adb8);--mark:var(--rl-accent,#1a9fff)}
.cu *{box-sizing:border-box}
.cu-scroll{flex:1;min-height:0;overflow-y:auto}
.cu-in{max-width:1000px;margin:0 auto;padding:24px 32px 40px}
.cu h1{margin:0;font-size:20px;font-weight:700;color:#fff}
.cu-dim{color:var(--dim)}
.cu-num{font-variant-numeric:tabular-nums}
.cu button{font:inherit;color:inherit;border:0;background:rgba(255,255,255,.1);border-radius:8px;padding:7px 13px;cursor:pointer;white-space:nowrap}
.cu button:hover{background:rgba(255,255,255,.18)}
.cu :is(button,input):focus-visible{outline:2px solid #fff;outline-offset:2px}
.cu button.on{background:#fff;color:#14181d}
.cu-drives{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:20px 32px;margin:20px 0 32px}
.cu-drive b{display:block;color:#fff;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cu-bar{display:flex;height:8px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden;margin:8px 0}
.cu-bar i{display:block;background:rgba(255,255,255,.32)}
.cu-bar i.own{background:var(--mark)}
.cu-tools{display:flex;flex-wrap:wrap;gap:12px 32px;margin-bottom:12px}
.cu-group{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.cu-group>span{margin-right:4px}
.cu-game{display:grid;grid-template-columns:18px 104px minmax(0,1fr) auto;gap:16px;align-items:center;margin:0 -12px;padding:9px 12px;border-radius:10px;cursor:pointer}
.cu-game:hover{background:rgba(255,255,255,.06)}
.cu-game.on{background:rgba(255,255,255,.1)}
.cu-game input{width:18px;height:18px;margin:0;accent-color:var(--mark);cursor:pointer}
.cu-head{width:104px;height:49px;border-radius:6px;object-fit:cover;background:rgba(255,255,255,.06);display:block}
.cu .cu-name{display:block;max-width:100%;padding:0;background:none;border-radius:3px;font-weight:600;font-size:15px;color:#fff;overflow:hidden;text-overflow:ellipsis;text-align:left}
.cu .cu-name:hover{background:none;text-decoration:underline}
.cu-size{font-size:16px;font-weight:600;color:#fff}
.cu-empty{padding:56px 0;text-align:center}
.cu-note{margin:32px 0 0;max-width:70ch}
.cu-foot{border-top:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05)}
.cu-foot>div{max-width:1000px;margin:0 auto;padding:12px 32px;min-height:59px;display:flex;align-items:center;gap:12px}
.cu-foot span{flex:1}
.cu-back{position:absolute;inset:0;z-index:1;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6)}
.cu-ask{width:min(480px,calc(100% - 48px));max-height:calc(100% - 48px);display:flex;flex-direction:column;gap:14px;padding:22px 24px;border-radius:10px;background:#1d2026;color:#e8e9eb;border:1px solid rgba(255,255,255,.12);box-shadow:0 16px 56px rgba(0,0,0,.65)}
.cu-ask :is(h2,p,ul){margin:0;padding:0}
.cu-ask h2{font-size:18px;font-weight:700;color:#fff}
.cu-ask ul{list-style:none;overflow-y:auto;min-height:0}
.cu-ask li{display:flex;justify-content:space-between;gap:16px;padding:4px 0}
.cu-does{display:flex;justify-content:flex-end;gap:8px}
.cu .cu-go{background:#c23b32;color:#fff;font-weight:600}
.cu .cu-go:hover{background:#d44a40}
`;

  const button = (label, onClick, props) => h("button", { type: "button", onClick, ...props }, label);

  /** Shows the first picture that loads. */
  function Picture({ app }) {
    const [tried, setTried] = useState(0);
    const src = [...(window.appDetailsStore?.GetHeaderImages?.(app) ?? [])].filter(Boolean)[tried];
    return src ? h("img", { className: "cu-head", src, alt: "", loading: "lazy", onError: () => setTried(tried + 1) }) : h("div", { className: "cu-head" });
  }

  function Group({ label, value, options, pick }) {
    return h("div", { className: "cu-group", role: "group", "aria-label": label }, h("span", { className: "cu-dim" }, label),
      options.map((o) => button(t(o), () => pick(o), { key: o, className: value === o ? "on" : "", "aria-pressed": value === o })));
  }

  function Drive({ drive }) {
    const own = drive.games.reduce((n, g) => n + g.size, 0), other = Math.max(0, drive.total - drive.free - own);
    const part = (n) => ({ width: `${drive.total ? (100 * n) / drive.total : 0}%` });
    return h("div", { className: "cu-drive" },
      h("b", { title: drive.path }, drive.name),
      h("div", { className: "cu-bar", "aria-hidden": true }, h("i", { className: "own", style: part(own) }), h("i", { style: part(other) })),
      h("div", { className: "cu-num" }, t("free", size(drive.free), size(drive.total))),
      h("div", { className: "cu-dim cu-num" }, t("onDrive", t("games", number(drive.games.length)), size(own))));
  }

  /** The question before anything is removed. Steam itself does not ask any more after this call. */
  function Question({ games, close }) {
    const box = useRef(null);
    useEffect(() => {
      const before = box.current.ownerDocument.activeElement;
      box.current.querySelector("button").focus();
      return () => before?.focus?.({ preventScroll: true });
    }, []);
    const remove = () => {
      // "0" is this PC, true: the user has confirmed it.
      window.SteamClient.Installs.OpenUninstallWizard(games.map((g) => g.appid), "0", true);
      close(true);
    };
    const key = (e) => {
      e.stopPropagation(); // Steam listens for keys in the whole window
      if (e.key === "Escape") close(false);
      if (e.key !== "Tab") return;
      // Only the two buttons can be reached.
      e.preventDefault();
      const [a, b] = box.current.querySelectorAll("button");
      (box.current.ownerDocument.activeElement === a ? b : a).focus();
    };
    const title = t("sure", games.length === 1 ? games[0].name : t("games", number(games.length)));
    return h("div", { className: "cu-back", onClick: (e) => e.target === e.currentTarget && close(false) },
      h("div", { className: "cu-ask", role: "alertdialog", "aria-modal": true, "aria-label": title, ref: box, onKeyDown: key },
        h("h2", null, title),
        games.length > 1 && h("ul", null, games.map((g) => h("li", { key: `${g.folder} ${g.appid}` }, h("span", null, g.name), h("span", { className: "cu-dim cu-num" }, size(g.size))))),
        h("p", null, t("frees", size(games.reduce((n, g) => n + g.size, 0)))),
        h("div", { className: "cu-does" }, button(t("cancel"), () => close(false)), button(t("remove"), remove, { className: "cu-go" }))));
  }

  // Kept when the page is left for a moment.
  let kept = { filter: "all", sort: "size" };

  function Page() {
    const [state, setState] = useState(null);
    const [{ filter, sort }, setView] = useState(kept);
    const [picked, setPicked] = useState(() => new Set());
    const [asked, ask] = useState(null); // the games the question is about
    const [round, again] = useReducer((n) => n + 1, 0);
    const alive = useRef(true);
    const view = (part) => setView((kept = { filter, sort, ...part }));

    const reload = () => load().then(
      (drives) => alive.current && setState({ drives }),
      (e) => (console.error("[Clean up]", e), alive.current && setState((old) => (old?.drives ? old : { failed: true }))),
    );
    useEffect(() => {
      alive.current = true;
      reload();
      // Steam uninstalls in its own time. Whatever is gone disappears from the list.
      const timer = setInterval(reload, 5000);
      return () => { alive.current = false; clearInterval(timer); };
    }, [round]);

    const drives = state?.drives ?? [];
    const games = drives.flatMap((d) => d.games);
    const list = games.filter(FILTERS[filter]).sort(SORTS[sort]);
    // Only what is visible counts, so that nothing is removed that you cannot see.
    const chosen = list.filter((g) => picked.has(g.appid));
    const toggle = (appid) => setPicked((old) => {
      const next = new Set(old);
      if (!next.delete(appid)) next.add(appid);
      return next;
    });

    const row = (g) => h("label", { key: `${g.folder} ${g.appid}`, className: `cu-game${picked.has(g.appid) ? " on" : ""}`, "data-app": g.appid },
      h("input", { type: "checkbox", checked: picked.has(g.appid), onChange: () => toggle(g.appid), "aria-label": g.name }),
      h(Picture, { app: g.app }),
      h("div", { style: { minWidth: 0 } },
        button(g.name, (e) => { e.preventDefault(); api.Navigation.Navigate(`/library/app/${g.appid}`); }, { className: "cu-name", "aria-label": t("open", g.name) }),
        h("div", { className: "cu-dim cu-num" }, [
          g.last ? t("played", ago(g.last)) : g.minutes ? "" : t("never"),
          g.minutes > 0 && t("hours", number(g.minutes / 60, g.minutes < 600 ? 1 : 0)),
          g.done && t("done"),
          drives.length > 1 && drives.find((d) => d.index === g.folder)?.name,
        ].filter(Boolean).join(" · "))),
      h("div", { className: "cu-size cu-num" }, size(g.size)));

    return h("div", { className: "cu" }, h("style", null, CSS),
      h("div", { className: "cu-scroll" }, h("div", { className: "cu-in" },
        h("h1", null, t("title")),
        !state && h("div", { className: "cu-empty cu-dim" }, `${t("loading")} …`),
        state?.failed && h("div", { className: "cu-empty" }, t("failed"), " ", button(t("retry"), () => { setState(null); again(); })),
        state?.drives && h(React.Fragment, null,
          h("div", { className: "cu-drives" }, drives.map((d) => h(Drive, { key: d.index, drive: d }))),
          h("div", { className: "cu-tools" },
            h(Group, { label: t("show"), value: filter, options: Object.keys(FILTERS), pick: (f) => view({ filter: f }) }),
            h(Group, { label: t("sort"), value: sort, options: Object.keys(SORTS), pick: (s) => view({ sort: s }) })),
          list.map(row),
          !list.length && h("div", { className: "cu-empty cu-dim" }, t("none")),
          h("p", { className: "cu-note cu-dim" }, t("note"))))),
      state?.drives && h("div", { className: "cu-foot" }, h("div", null,
        h("span", { role: "status", className: chosen.length ? "cu-num" : "cu-dim" }, chosen.length ? t("picked", t("games", number(chosen.length)), size(chosen.reduce((n, g) => n + g.size, 0))) : t("pick")),
        chosen.length > 0 && button(t("clear"), () => setPicked(new Set())),
        chosen.length > 0 && button(t("remove"), () => ask(chosen), { className: "cu-go" }))),
      asked && h(Question, { games: asked, close: (done) => { ask(null); if (done) setPicked(new Set()); } }));
  }

  const start = async () => {
    await App.WaitForServicesInitialized();
    german = (await SteamClient.Settings.GetCurrentLanguage().catch(() => null)) === "german";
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

  omnivapor.register({ load, Page });
  start().catch((e) => console.error("[Clean up]", e));
})();
