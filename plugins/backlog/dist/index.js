// Backlog: mark games as "to play", "playing" or "done", with notes of your own.
// Written by hand, no build step. Runs in the SharedJSContext and draws into Steam's main window.
// Big Picture has its own part at the end, because everything there has to work with a controller.
const NAME = "backlog";
const api = omnivapor.api;

// The texts are in English in the code. Steam in German gets these.
const GERMAN = {
  "To play": "Offen", "Playing": "Dabei", "Done": "Durch", "Not marked": "Nicht markiert", "No status": "Ohne Status",
  "Not saved. Is Omnivapor still running?": "Nicht gespeichert. Läuft Omnivapor noch?",
  "Status": "Status", "Note": "Notiz", "A note, for example where you stopped": "Notiz, zum Beispiel wo du aufgehört hast",
  "Show all": "Alle anzeigen", "Search for a game or note": "Spiel oder Notiz suchen", "Search": "Suchen",
  "Not in your library": "Nicht in deiner Bibliothek", "{} hrs played": "{} Std. gespielt", "Never played": "Nie gespielt",
  "Add a note": "Notiz hinzufügen", "Show {} more": "Weitere {} anzeigen", "Nothing found.": "Nichts gefunden.",
  "Every game has a status.": "Alle Spiele haben einen Status.",
  "No game is marked “{}” yet. You can sort games in under “No status”.": "Noch kein Spiel ist „{}“. Unter „Ohne Status“ kannst du Spiele einsortieren.",
  "Close": "Schließen",
  "Today": "Heute", "Change status": "Status ändern", "Show game": "Spiel zeigen", "Previous tab": "Tab zurück", "Next tab": "Tab vor",
  "What should I play today?": "Was spiele ich heute?", "Selection": "Auswahl", "Anything": "Egal", "Continue": "Weiterspielen", "Start new": "Neu anfangen",
  "Installed only": "Nur installierte", "Play": "Spielen", "Install": "Installieren", "Something else": "Etwas anderes",
  "Last played {}": "Zuletzt gespielt {}", "Not in your backlog yet": "Noch nicht im Backlog",
  "Nothing suitable is installed.": "Davon ist nichts installiert.", "There is no game to suggest yet.": "Es gibt noch kein Spiel zum Vorschlagen.",
};
let german = false;
const t = (text, value) => ((german && GERMAN[text]) || text).replace("{}", () => value);
const locale = () => (german ? "de" : "en");

const icon = (inner) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${inner}</svg>`;
const STATES = {
  open: { label: "To play", color: "#6cb4ff", icon: icon('<circle cx="8" cy="8" r="6"/>') },
  playing: { label: "Playing", color: "#f2b63c", icon: icon('<circle cx="8" cy="8" r="6"/><path d="M8 4.5a3.5 3.5 0 0 1 0 7z" fill="currentColor" stroke="none"/>') },
  done: { label: "Done", color: "#74cf7c", icon: icon('<circle cx="8" cy="8" r="7" fill="currentColor" stroke="none"/><path d="M4.8 8.3 7 10.5l4.2-4.6" stroke="#14171b"/>') },
};
const NONE = { label: "Not marked", color: "currentColor", icon: icon('<circle cx="8" cy="8" r="6" stroke-dasharray="2.6 2.1"/>') };
const DICE_ICON = icon('<rect x="2" y="2" width="12" height="12" rx="2.5"/><path d="M5.5 5.5h.01M10.5 5.5h.01M8 8h.01M5.5 10.5h.01M10.5 10.5h.01" stroke-linecap="round"/>');
const LIST_ICON = icon('<path d="M2 4h1.6M2 8h1.6M2 12h1.6M6 4h8M6 8h8M6 12h8"/>');

const image = (svg, color) => `url("data:image/svg+xml,${encodeURIComponent(svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ').replaceAll("currentColor", color))}")`;

const CSS = `
.bl-item{order:2;cursor:pointer;border-radius:4px}
.bl-item svg{width:24px;height:24px}
.bl-item:focus-visible,.bl button:focus-visible,.bl input:focus-visible,.bl textarea:focus-visible,.bl-open:focus-visible{outline:2px solid #fff;outline-offset:2px}
.bl,.bl *{box-sizing:border-box}
.bl{position:fixed;z-index:9000;background:#1d2026;color:#e8e9eb;border:1px solid rgba(255,255,255,.12);border-radius:8px;box-shadow:0 12px 40px rgba(0,0,0,.6);font-size:14px;line-height:1.4;-webkit-app-region:no-drag;user-select:none}
.bl button{font:inherit;color:inherit;background:none;border:0;border-radius:5px;padding:7px 10px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap}
.bl button:hover{background:rgba(255,255,255,.1)}
.bl svg{width:16px;height:16px;flex:none}
.bl input,.bl textarea{font:inherit;color:#fff;background:#111317;border:1px solid rgba(255,255,255,.14);border-radius:5px;padding:8px 10px;width:100%;user-select:text}
.bl textarea{resize:none;display:block}
.bl ::placeholder{color:#8d939c}
.bl-states{display:flex;gap:4px;background:#111317;border-radius:6px;padding:3px}
.bl-states button{flex:1;padding:6px 8px;color:#a9afb8}
.bl-states svg{color:var(--c)}
.bl-states [aria-pressed=true]{background:#343943;color:#fff}
.bl-pop{width:320px;padding:12px;display:grid;gap:10px}
.bl-foot{display:flex;justify-content:space-between;align-items:center;min-height:34px;color:#a9afb8}
.bl-foot button{margin-right:-6px;color:#e8e9eb}
.bl-back{position:fixed;inset:0;z-index:8999;background:rgba(0,0,0,.55);-webkit-app-region:no-drag}
.bl-all{inset:0;margin:auto;width:min(860px,calc(100vw - 48px));height:min(720px,calc(100vh - 64px));display:flex;flex-direction:column}
.bl-head{display:flex;align-items:center;justify-content:space-between;padding:14px 14px 10px 20px}
.bl-head h2{font-size:20px;font-weight:600;margin:0;color:#fff}
.bl-tools{display:flex;gap:12px;padding:0 20px 12px;border-bottom:1px solid rgba(255,255,255,.1)}
.bl-tabs{display:flex;gap:2px;flex:none}
.bl-tabs button{color:#a9afb8}
.bl-tabs svg{color:var(--c)}
.bl-tabs [aria-selected=true]{background:#343943;color:#fff}
.bl-count{color:#a9afb8;font-variant-numeric:tabular-nums}
.bl-rows{flex:1;overflow-y:auto;padding:6px 12px 12px}
.bl-row{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:8px;border-radius:6px}
.bl-row:hover{background:rgba(255,255,255,.04)}
.bl-row>img,.bl-row>i{width:32px;height:32px;border-radius:4px;background:#2b3038;display:block}
.bl .bl-name{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;text-align:left;padding:0;border-radius:3px;font-weight:600;color:#fff}
.bl .bl-name:hover{background:none;text-decoration:underline}
.bl-time{color:#a9afb8;font-size:13px}
.bl-note{grid-column:2/-1}
.bl .bl-note button{white-space:pre-wrap;overflow-wrap:anywhere;text-align:left;justify-content:start;padding:2px 6px;margin-left:-6px;color:#c9cdd3}
.bl .bl-note .bl-add{color:#8d939c}
.bl-empty{padding:48px 20px;text-align:center;color:#a9afb8}
.bl-bad{color:#ff9d8a}
.bl-today{inset:0;margin:auto;width:min(480px,calc(100vw - 48px));height:fit-content;max-height:calc(100vh - 64px);overflow-y:auto}
.bl-pick{padding:0 20px 20px;display:grid;gap:14px}
.bl-game{display:grid;gap:4px}
.bl-art{aspect-ratio:460/215;border-radius:6px;overflow:hidden;background:#2b3038;margin-bottom:8px;display:flex;align-items:center;justify-content:center;color:#5d6570}
.bl-art img{width:100%;height:100%;object-fit:cover;display:block}
.bl .bl-art svg{width:48px;height:48px}
.bl-game .bl-name{font-size:20px;line-height:1.3}
.bl-why{display:flex;align-items:center;gap:6px;color:#a9afb8}
.bl-why svg{color:var(--c)}
.bl-said{margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere;color:#c9cdd3;max-height:8.4em;overflow-y:auto}
.bl-does{display:flex;gap:8px}
.bl-does button{flex:1;padding:10px;background:rgba(255,255,255,.1)}
.bl-does button:hover{background:rgba(255,255,255,.18)}
.bl .bl-go{background:#2f7d3b;color:#fff;font-weight:600}
.bl .bl-go:hover{background:#37924a}
.bl [hidden]{display:none}
.bl-only{display:flex;align-items:center;gap:8px;cursor:pointer;color:#c9cdd3}
.bl .bl-only input{width:16px;height:16px;margin:0;accent-color:#6cb4ff}
.bl-open{display:flex;align-items:center;justify-content:center;width:32px;height:32px;margin-left:4px;flex:none;border-radius:2px;background:rgba(255,255,255,.07);color:#b8bcbf;cursor:pointer}
.bl-open:hover{background:rgba(255,255,255,.16);color:#fff}
.bl-open svg{width:18px;height:18px}
[data-backlog]{position:relative}
[data-backlog]::after{content:"";position:absolute;right:8px;top:50%;width:12px;height:12px;margin-top:-6px;background:center/contain no-repeat}
${Object.entries(STATES).map(([k, s]) => `[data-backlog=${k}]::after{background-image:${image(s.icon, s.color)}}`).join("\n")}
`;

/* ---------- Data ---------- */

// One entry per game: { s: status, n: note, name: title, t: changed }. The key is the app number.
let entries = {};
// Until 1.0, the statuses were stored in German.
const BEFORE = { offen: "open", dabei: "playing", durch: "done" };
const listeners = new Set();
let problem = "";

// If Omnivapor stops answering, that should be noticed instead of waiting forever.
const within = (promise, ms = 5000) =>
  Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error("Omnivapor does not answer")), ms))]);

const overview = (id) => window.appStore?.GetAppOverviewByAppID?.(id) ?? null;
const title = (id) => overview(id)?.display_name || entries[id]?.name || `App ${id}`;
const changed = () => listeners.forEach((f) => f());

// Saves one after the other, so that the last of several quick changes wins.
let queue = Promise.resolve();
function change(id, part) {
  const old = entries[id] ?? {};
  const next = { ...old, ...part, name: title(id), t: Date.now() };
  if ((old.s ?? "") === (next.s ?? "") && (old.n ?? "") === (next.n ?? "")) return;
  if (!next.s) delete next.s;
  if (!next.n?.trim()) delete next.n;
  const keep = next.s || next.n;
  if (keep) entries[id] = next;
  else delete entries[id];
  changed();
  queue = queue
    .then(() => within(keep ? api.pluginConfig.set(NAME, String(id), next) : api.pluginConfig.delete(NAME, String(id))))
    .then(() => (problem = ""), (e) => {
      console.error("[Backlog] not saved:", e);
      problem = "Not saved. Is Omnivapor still running?";
    })
    .then(changed);
}

/** All games by status, sorted by name. */
function groups() {
  const g = { open: [], playing: [], done: [], none: [] };
  for (const [id, e] of Object.entries(entries)) (g[e.s] ?? g.none).push(Number(id));
  for (const a of window.appStore?.allApps ?? []) if (isGame(a) && !entries[a.appid]) g.none.push(a.appid);
  const by = new Intl.Collator(locale(), { numeric: true });
  for (const l of Object.values(g)) l.sort((a, b) => by.compare(title(a), title(b)));
  return g;
}

/** "12 hrs played" */
function played(id) {
  const app = overview(id), hours = (app?.minutes_playtime_forever ?? 0) / 60;
  return !app ? t("Not in your library") : hours > 0 ? t("{} hrs played", hours.toLocaleString(locale(), { maximumFractionDigits: hours < 10 ? 1 : 0 })) : t("Never played");
}

/* ---------- Suggestion ---------- */

const isGame = (a) => a.app_type === 1 || a.app_type === 1073741824; // games and ones added by hand
const isThere = (a) => a.app_type === 1073741824 || !!a.installed; // Steam does not know whether shortcuts are installed

/** Number between 0 and 1 that is always the same for the same text. */
function chance(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (((h ^ (h >>> 16)) >>> 0) + 1) / 4294967298;
}

// Whoever still plays at 2 a.m. is not in a new day yet.
const today = () => new Date(Date.now() - 5 * 3600000).toDateString();

/** Games to suggest today, the best one first. The order stays the same all day.
 *  kind: "any", "playing" or "open". Started and installed games come first more often. */
function suggestions(kind, installed) {
  const marked = Object.keys(entries).map(Number).filter((id) => overview(id) && (entries[id].s === "playing" || entries[id].s === "open"));
  let ids = marked.filter((id) => kind === "any" || entries[id].s === kind);
  // Without a backlog, the games that were never played help.
  if (!marked.length && kind !== "playing") {
    ids = (window.appStore?.allApps ?? []).filter((a) => isGame(a) && !entries[a.appid]?.s && !a.minutes_playtime_forever).map((a) => a.appid);
  }
  const day = today();
  const rank = new Map(ids.map((id) => {
    const weight = (entries[id]?.s === "playing" ? 3 : 1) * (isThere(overview(id)) ? 2 : 1);
    return [id, chance(`${day}|${id}`) ** (1 / weight)];
  }));
  return ids.filter((id) => !installed || isThere(overview(id))).sort((a, b) => rank.get(b) - rank.get(a));
}

/** "yesterday", "3 weeks ago" */
function ago(seconds) {
  const midnight = (d) => new Date(d).setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((midnight(Date.now()) - midnight(seconds * 1000)) / 86400000));
  const [n, unit] = days < 14 ? [days, "day"] : days < 60 ? [Math.floor(days / 7), "week"] : days < 730 ? [Math.floor(days / 30.5), "month"] : [Math.floor(days / 365), "year"];
  return new Intl.RelativeTimeFormat(locale(), { numeric: "auto" }).format(-n, unit);
}

/* ---------- Building blocks ---------- */

function el(doc, tag, props = {}, ...children) {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "html") e.innerHTML = v; // only for the fixed icons above
    else if (k === "color") e.style.setProperty("--c", v);
    else if (k === "value") e.value = v;
    else if (v !== undefined) e.setAttribute(k, v);
  }
  e.append(...children);
  return e;
}

/** Button with an icon and a text. */
function button(doc, svg, text, props) {
  const b = el(doc, "button", { type: "button", ...props, html: svg });
  b.append(text);
  return b;
}

/** The three statuses to switch between. Clicking the active one takes it back. */
function states(doc, id) {
  const now = entries[id]?.s;
  return el(doc, "div", { class: "bl-states", role: "group", "aria-label": t("Status") },
    ...Object.entries(STATES).map(([k, s]) =>
      button(doc, s.icon, t(s.label), {
        "data-state": k, color: s.color, "aria-pressed": String(now === k),
        onclick: () => change(id, { s: entries[id]?.s === k ? "" : k }),
      })));
}

/** Note field that saves by itself while typing. */
function noteField(doc, id, rows) {
  let timer;
  const area = el(doc, "textarea", { rows, placeholder: t("A note, for example where you stopped"), "aria-label": t("Note"), value: entries[id]?.n ?? "" });
  area.flush = () => {
    clearTimeout(timer);
    timer = undefined;
    change(id, { n: area.value });
  };
  area.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(area.flush, 500);
  });
  area.addEventListener("blur", area.flush);
  return area;
}

// Steam listens for keys in the whole window. What is typed into our fields should not get there.
function guard(node, close) {
  for (const type of ["keydown", "keyup", "keypress", "wheel", "contextmenu"]) {
    node.addEventListener(type, (e) => {
      if (type === "keydown" && e.key === "Escape") close();
      e.stopPropagation();
    });
  }
  return node;
}

/* ---------- Main window ---------- */

function attach(popup) {
  const win = popup.window, doc = win?.document;
  if (!doc || win.__backlog) return;
  win.__backlog = true;
  doc.head.append(el(doc, "style", { "data-backlog-style": "" }, CSS));

  const find = (key) => api.findClassModule((m) => m[key]) ?? {};
  const play = find("GameStatsSection"), list = find("GameListEntryContainer"), home = find("CollectionsButton");
  const missing = [[play, "game page"], [list, "game list"], [home, "overview button"]].filter(([m]) => !Object.keys(m).length).map(([, n]) => n);
  if (missing.length) console.warn("[Backlog] Not found in this Steam version:", missing.join(", "));

  const current = () => {
    const m = /\/library\/app\/(\d+)/.exec(window.MainWindowBrowserManager?.m_lastLocation?.pathname ?? "");
    return m ? Number(m[1]) : 0;
  };

  /* The small window below the display on the game page */
  let pop = null;
  const closePop = () => {
    if (!pop) return;
    const p = pop;
    pop = null;
    p.area.flush();
    p.node.remove();
    listeners.delete(p.update);
  };
  const openPop = (anchor, id) => {
    closePop();
    const area = noteField(doc, id, 5);
    const info = el(doc, "span", { role: "status" });
    const node = guard(el(doc, "div", { class: "bl bl-pop", role: "dialog", "aria-label": `Backlog: ${title(id)}` }), () => {
      closePop();
      anchor.focus();
    });
    const update = () => {
      // Only recolour, do not replace: otherwise a click that is just leaving the note field would get lost.
      for (const b of node.querySelectorAll("[data-state]")) b.setAttribute("aria-pressed", String(entries[id]?.s === b.dataset.state));
      info.textContent = problem;
      info.className = problem ? "bl-bad" : "";
    };
    node.append(states(doc, id), area,
      el(doc, "div", { class: "bl-foot" }, info, el(doc, "button", { type: "button", onclick: () => openAll() }, t("Show all"))));
    pop = { node, area, id, anchor, update };
    listeners.add(update);
    update();
    doc.body.append(node);
    const a = anchor.getBoundingClientRect(), r = node.getBoundingClientRect();
    node.style.left = `${Math.max(8, Math.min(a.left, win.innerWidth - r.width - 8))}px`;
    node.style.top = `${a.bottom + 8 + r.height > win.innerHeight ? Math.max(8, a.top - r.height - 8) : a.bottom + 8}px`;
    node.querySelector("button").focus({ preventScroll: true });
  };
  doc.addEventListener("pointerdown", (e) => {
    if (pop && !pop.node.contains(e.target) && !e.target.closest?.(".bl-item")) closePop();
  }, true);

  const showGame = (id) => window.SteamClient.URL.ExecuteSteamURL(`steam://nav/games/details/${overview(id)?.gameid || id}`);

  /* What should I play today? */
  let day = null;
  let kind = "any", installed = false;
  const closeToday = () => {
    if (!day) return;
    const d = day;
    day = null;
    listeners.delete(d.update);
    d.node.remove();
    d.back.remove();
  };
  const openToday = () => {
    closePop();
    closeAll();
    closeToday();
    let id = 0, shown = "";
    const back = el(doc, "div", { class: "bl-back", onclick: () => closeToday() });
    const game = el(doc, "div", { class: "bl-game", "aria-live": "polite" });
    const kinds = el(doc, "div", { class: "bl-states", role: "group", "aria-label": t("Selection") },
      ...[["any", "Anything"], ["playing", "Continue"], ["open", "Start new"]].map(([k, label]) => el(doc, "button", {
        type: "button", "data-kind": k, onclick: () => { kind = k; id = 0; draw(); },
      }, t(label))));
    const only = el(doc, "input", { type: "checkbox", onchange: () => { installed = only.checked; draw(); } });
    only.checked = installed;
    const play = el(doc, "button", {
      type: "button", class: "bl-go",
      onclick: () => {
        const app = overview(id);
        closeToday();
        // For games that are not installed, Steam asks where to install them.
        if (app) window.SteamClient.URL.ExecuteSteamURL(`steam://rungameid/${app.gameid || app.appid}`);
      },
    });
    const other = el(doc, "button", {
      type: "button",
      onclick: () => {
        const ids = suggestions(kind, installed);
        id = ids[(ids.indexOf(id) + 1) % ids.length];
        draw();
      },
    }, t("Something else"));
    const art = (app) => {
      const box = el(doc, "div", { class: "bl-art", html: DICE_ICON });
      const urls = [...(window.appDetailsStore?.GetHeaderImages?.(app) ?? [])];
      const img = el(doc, "img", { alt: "", onload: () => box.replaceChildren(img), onerror: () => next() });
      const next = () => { const src = urls.shift(); if (src) img.src = src; };
      next();
      return box;
    };
    const draw = () => {
      const ids = suggestions(kind, installed);
      if (!ids.includes(id)) id = ids[0] ?? 0;
      for (const b of kinds.children) b.setAttribute("aria-pressed", String(b.dataset.kind === kind));
      play.hidden = !id;
      other.hidden = ids.length < 2;
      const e = entries[id], app = id ? overview(id) : null;
      if (app) play.textContent = t(isThere(app) ? "Play" : "Install");
      // Only redraw what changed, otherwise the picture would flicker.
      const key = `${id}|${e?.s}|${e?.n}|${kind}|${installed}`;
      if (key === shown) return;
      shown = key;
      if (!app) {
        const text = installed && suggestions(kind, false).length ? t("Nothing suitable is installed.")
          : kind === "any" ? t("There is no game to suggest yet.")
          : t("No game is marked “{}” yet. You can sort games in under “No status”.", t(STATES[kind].label));
        return game.replaceChildren(el(doc, "div", { class: "bl-empty" }, text));
      }
      const s = STATES[e?.s] ?? NONE;
      const last = app.rt_last_time_played;
      const why = [t(e?.s ? s.label : "Not in your backlog yet"), last ? t("Last played {}", ago(last)) : app.minutes_playtime_forever ? "" : t("Never played")];
      game.replaceChildren(art(app),
        el(doc, "div", {}, el(doc, "button", { type: "button", class: "bl-name", onclick: () => { closeToday(); showGame(id); } }, title(id))),
        el(doc, "div", { class: "bl-why", color: s.color }, el(doc, "span", { html: s.icon, style: "display:flex" }), why.filter(Boolean).join(" · ")),
        ...(e?.n ? [el(doc, "div", { class: "bl-said" }, e.n)] : []));
    };
    const name = t("What should I play today?");
    const node = guard(el(doc, "div", { class: "bl bl-today", role: "dialog", "aria-modal": "true", "aria-label": name },
      el(doc, "div", { class: "bl-head" }, el(doc, "h2", {}, name),
        button(doc, icon('<path d="m3.5 3.5 9 9m0-9-9 9"/>'), "", { "aria-label": t("Close"), onclick: () => closeToday() })),
      el(doc, "div", { class: "bl-pick" }, kinds, game, el(doc, "div", { class: "bl-does" }, play, other),
        el(doc, "label", { class: "bl-only" }, only, t("Installed only")))), () => closeToday());
    day = { node, back, update: draw };
    listeners.add(draw);
    draw();
    doc.body.append(back, node);
    (play.hidden ? kinds.firstChild : play).focus();
  };

  /* Overview of all games */
  let all = null;
  let tab = "open";
  const closeAll = () => {
    if (!all) return;
    const a = all;
    all = null;
    listeners.delete(a.update);
    for (const type of ["pointerup", "pointercancel"]) win.removeEventListener(type, a.release, true);
    a.node.querySelectorAll("textarea").forEach((t) => t.flush());
    a.node.remove();
    a.back.remove();
  };
  const openAll = () => {
    closePop();
    closeToday();
    closeAll();
    let query = "", limit = 100;
    const back = el(doc, "div", { class: "bl-back", onclick: () => closeAll() });
    const tabs = el(doc, "div", { class: "bl-tabs", role: "tablist" });
    const rows = el(doc, "div", { class: "bl-rows" });
    const info = el(doc, "span", { class: "bl-bad", role: "status" });
    const search = el(doc, "input", {
      type: "text", placeholder: t("Search for a game or note"), "aria-label": t("Search"),
      oninput: () => { query = search.value.trim().toLocaleLowerCase(); limit = 100; draw(); },
    });
    const go = (id) => {
      closeAll();
      showGame(id);
    };
    const row = (id) => {
      const app = overview(id), src = app && window.appStore.GetIconURLForApp?.(app);
      const pic = src ? el(doc, "img", { src, alt: "", loading: "lazy", onerror: () => pic.replaceWith(el(doc, "i")) }) : el(doc, "i");
      const text = entries[id]?.n;
      const note = el(doc, "div", { class: "bl-note" });
      note.append(el(doc, "button", {
        type: "button", class: text ? "" : "bl-add",
        onclick: () => {
          const area = noteField(doc, id, 3);
          area.addEventListener("blur", () => setTimeout(() => all && draw()));
          note.replaceChildren(area);
          area.focus();
        },
      }, text || t("Add a note")));
      return el(doc, "div", { class: "bl-row", "data-app": id }, pic,
        el(doc, "div", {}, el(doc, "button", { type: "button", class: "bl-name", onclick: () => go(id) }, title(id)), el(doc, "div", { class: "bl-time" }, played(id))),
        states(doc, id), note);
    };
    // The list stands still between press and release, otherwise the click would hit nothing.
    let pressed = false;
    const release = () => { if (pressed) { pressed = false; setTimeout(() => all && draw()); } };
    const draw = () => {
      info.textContent = problem;
      if (pressed) return;
      // The list must not be rebuilt while someone is writing a note.
      if (doc.activeElement?.tagName === "TEXTAREA" && rows.contains(doc.activeElement)) return;
      const g = groups();
      tabs.replaceChildren(...["open", "playing", "done", "none"].map((k) => {
        const s = STATES[k] ?? { ...NONE, label: "No status" };
        const b = button(doc, s.icon, t(s.label), {
          role: "tab", "data-tab": k, color: s.color, "aria-selected": String(tab === k),
          onclick: () => { tab = k; limit = 100; rows.scrollTop = 0; draw(); tabs.querySelector(`[data-tab=${k}]`).focus(); },
        });
        b.append(el(doc, "span", { class: "bl-count" }, String(g[k].length)));
        return b;
      }));
      const hits = g[tab].filter((id) => !query || `${title(id)}\n${entries[id]?.n ?? ""}`.toLocaleLowerCase().includes(query));
      const top = rows.scrollTop;
      rows.replaceChildren(...hits.slice(0, limit).map(row));
      if (hits.length > limit) {
        rows.append(el(doc, "button", { type: "button", onclick: () => { limit += 200; draw(); } }, t("Show {} more", hits.length - limit)));
      }
      if (!hits.length) {
        rows.append(el(doc, "div", { class: "bl-empty" }, query ? t("Nothing found.") : tab === "none" ? t("Every game has a status.") : t("No game is marked “{}” yet. You can sort games in under “No status”.", t(STATES[tab].label))));
      }
      rows.scrollTop = top;
    };
    const node = guard(el(doc, "div", { class: "bl bl-all", role: "dialog", "aria-modal": "true", "aria-label": "Backlog" },
      el(doc, "div", { class: "bl-head" }, el(doc, "h2", {}, "Backlog"), info,
        button(doc, icon('<path d="m3.5 3.5 9 9m0-9-9 9"/>'), "", { "aria-label": t("Close"), onclick: () => closeAll() })),
      el(doc, "div", { class: "bl-tools" }, tabs, search), rows), () => closeAll());
    // The first time nothing is marked yet, then only the list without a status helps.
    if (!Object.values(entries).some((e) => e.s)) tab = "none";
    node.addEventListener("pointerdown", () => { pressed = true; });
    for (const type of ["pointerup", "pointercancel"]) win.addEventListener(type, release, true);
    all = { node, back, update: draw, release };
    listeners.add(draw);
    doc.body.append(back, node);
    draw();
    search.focus();
  };

  /* Display on the game page. Steam has two bars there: the normal one and one that stays at the top when scrolling. */
  const newItem = () => {
    const open = () => (pop ? closePop() : openPop(item, current()));
    const item = el(doc, "div", {
      class: `bl-item ${play.GameStat}`, role: "button", tabindex: "0", "aria-haspopup": "dialog", onclick: open,
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); open(); } },
    },
      el(doc, "div", { class: play.GameStatIcon }),
      el(doc, "div", { class: play.GameStatRight }, el(doc, "div", { class: play.PlayBarLabel }, "Backlog"), el(doc, "div", { class: play.PlayBarDetailLabel })));
    return item;
  };
  const drawItems = (id) => {
    if (!play.GameStatsSection) return;
    const e = entries[id], s = STATES[e?.s] ?? NONE;
    const key = `${id}|${e?.s ?? ""}|${e?.n ?? ""}`;
    for (const section of doc.querySelectorAll(`.${play.GameStatsSection}`)) {
      let item = section.querySelector(":scope > .bl-item");
      if (!id) {
        item?.remove();
        continue;
      }
      if (!item) section.append((item = newItem()));
      if (item.dataset.key === key) continue;
      item.dataset.key = key;
      item.children[0].innerHTML = s.icon;
      item.children[0].style.color = s === NONE ? "" : s.color;
      item.children[1].children[1].textContent = t(s.label) + (e?.n ? ` · ${t("Note")}` : "");
      if (e?.n) item.title = e.n;
      else item.removeAttribute("title");
    }
  };

  /* Marks in the game list. Which game a row shows is only known from React's data. */
  const rowApp = (node) => {
    let f = node[Object.keys(node).find((k) => k.startsWith("__reactFiber$"))];
    for (let i = 0; f && i < 12; i++, f = f.return) {
      const id = f.memoizedProps?.appid;
      if (typeof id === "number") return id;
    }
    return 0;
  };
  const drawRows = () => {
    if (!list.GameListEntryContainer) return;
    for (const node of doc.querySelectorAll(`.${list.GameListEntryContainer}`)) {
      const s = entries[rowApp(node)]?.s;
      if (node.dataset.backlog === s) continue;
      if (s) node.dataset.backlog = s;
      else delete node.dataset.backlog;
    }
  };

  /* Buttons for the overview and the suggestion next to "Home" */
  const drawOpen = () => {
    const place = home.CollectionsButton && doc.querySelector(`.${home.CollectionsButton}`);
    if (!place || place.parentElement.querySelector(":scope > .bl-open")) return;
    const opener = (label, html, open) => el(doc, "div", {
      class: "bl-open", role: "button", tabindex: "0", title: label, "aria-label": label, html, onclick: open,
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); open(); } },
    });
    place.after(opener("Backlog", LIST_ICON, () => openAll()), opener(t("What should I play today?"), DICE_ICON, () => openToday()));
  };

  const draw = () => {
    const id = current();
    if (pop && (pop.id !== id || !pop.anchor.isConnected)) closePop();
    drawItems(id);
    drawRows();
    drawOpen();
  };
  // Steam changes its window all the time, so look at most every 50 ms.
  let timer;
  const soon = () => (timer ??= setTimeout(() => { timer = undefined; draw(); }, 50));
  new win.MutationObserver(soon).observe(doc.body, { childList: true, subtree: true });
  listeners.add(draw);
  win.addEventListener("unload", () => { closePop(); listeners.delete(draw); });
  draw();
}

/* ---------- Big Picture ---------- */

const BIG_CSS = `
.blb,.blb *{box-sizing:border-box}
.blb svg{width:20px;height:20px;flex:none}
.blb-button{display:flex;align-items:center;gap:10px;height:48px;padding:0 16px;margin-right:10px;border-radius:2px;background:rgba(255,255,255,.1);color:#fff;font-size:16px;white-space:nowrap;cursor:pointer}
.blb-button svg,.blb-tab svg,.blb-state svg,.blb-why svg{color:var(--c)}
.blb-button.gpfocus,.blb-tab.gpfocus,.blb-state.gpfocus,.blb-do.gpfocus{background:#fff;color:#14171b}
.blb-page{position:absolute;inset:0;display:flex;flex-direction:column;padding:calc(var(--basicui-header-height,40px) + 16px) 36px var(--gamepadui-current-footer-height,42px);background:#14171c;color:#e8e9eb;font-size:16px;line-height:1.4}
.blb-page h1{margin:0;font-size:26px;font-weight:700;line-height:1.2;color:#fff}
.blb-tabs{display:flex;gap:8px;margin:14px 0 12px;flex:none}
.blb-tab,.blb-state,.blb-do{display:flex;align-items:center;justify-content:center;gap:9px;padding:9px 16px;border-radius:20px;background:rgba(255,255,255,.07);color:#c9cdd3;cursor:pointer;white-space:nowrap}
.blb-tab.on{background:rgba(255,255,255,.24);color:#fff}
.blb-tab.gpfocus.on{background:#fff;color:#14171b}
.blb-count{font-variant-numeric:tabular-nums;opacity:.75}
.blb-list{flex:1;min-height:0;overflow-y:auto;margin:0 -12px;padding:4px 12px 24px;scroll-padding:24px 0}
.blb-row{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:2px 16px;align-items:center;padding:11px 14px;border-radius:6px;cursor:pointer}
.blb-row.gpfocus{background:rgba(255,255,255,.14)}
.blb-row>img,.blb-row>i{width:40px;height:40px;border-radius:4px;background:#2b3038;display:block}
.blb-name{font-weight:600;font-size:18px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.blb-dim{color:#a9afb8}
.blb-text{color:#c9cdd3;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.blb-row .blb-text{grid-column:2/-1}
.blb-empty{padding:56px 0;text-align:center;color:#a9afb8}
.blb-bad{color:#ff9d8a}
.blb-states{display:flex;gap:10px;margin:16px 0 18px}
.blb-state,.blb-do{flex:1;padding:13px 16px;border-radius:4px;background:rgba(255,255,255,.1);color:#fff}
.blb-state.on{background:rgba(255,255,255,.26)}
.blb-state.gpfocus{background:#fff;color:#14171b}
.blb-today{display:grid;grid-template-columns:minmax(0,520px) minmax(0,1fr);gap:32px;align-items:center}
.blb-art{aspect-ratio:460/215;border-radius:6px;overflow:hidden;background:#2b3038;display:flex;align-items:center;justify-content:center;color:#5d6570}
.blb-art img{width:100%;height:100%;object-fit:cover;display:block}
.blb-art svg{width:56px;height:56px}
.blb-today .blb-name{font-size:28px;white-space:normal}
.blb-why{display:flex;align-items:center;gap:8px;color:#a9afb8;margin:6px 0 10px}
.blb-does{display:flex;gap:10px;margin-top:18px}
.blb-do{flex:none;min-width:150px}
.blb-do.go{background:#2f7d3b;font-weight:600}
.blb-do.go.gpfocus{background:#fff}
`;

function bigPicture() {
  const React = window.SP_REACT, F = api.Focusable;
  const { createElement: h, useState, useEffect, useReducer, useMemo } = React;
  const B = api.GamepadButton;
  const ROUTE = "/omnivapor-backlog";
  const missing = [["Focusable", F], ["showModal", api.showModal], ["ModalRoot", api.ModalRoot], ["TextField", api.TextField]].filter(([, x]) => !x).map(([n]) => n);
  if (missing.length) return console.warn("[Backlog] Not in Big Picture, missing in this Steam version:", missing.join(", "));

  const Icon = ({ svg }) => h("span", { style: { display: "flex" }, dangerouslySetInnerHTML: { __html: svg } }); // only for the fixed icons above
  const useEntries = () => {
    const [, update] = useReducer((n) => n + 1, 0);
    useEffect(() => (listeners.add(update), () => void listeners.delete(update)), []);
  };
  const show = (id) => api.Navigation.Navigate(`/library/app/${id}`);

  /* Status and note of one game */
  // Steam's text field has one line and brings the on-screen keyboard. Line breaks from the desktop are kept as a sign.
  const oneLine = (text) => text.replace(/\n/g, " ↵ ");
  const manyLines = (text) => text.replace(/ ?↵ ?/g, "\n");
  function Dialog({ id, all, closeModal }) {
    useEntries();
    const [note, setNote] = useState(() => oneLine(entries[id]?.n ?? ""));
    const latest = React.useRef(null);
    const flush = () => {
      if (latest.current === null) return;
      change(id, { n: manyLines(latest.current) });
      latest.current = null;
    };
    useEffect(() => {
      const timer = setTimeout(flush, 500);
      return () => clearTimeout(timer);
    }, [note]);
    useEffect(() => flush, []);
    return h(api.ModalRoot, { closeModal, onCancel: closeModal, onEscKeypress: closeModal },
      h("div", { className: "blb", "data-app": id },
        h("style", null, BIG_CSS),
        h("div", { className: "blb-name", style: { fontSize: 22 } }, title(id)),
        h(F, { className: "blb-states", "flow-children": "row" },
          Object.entries(STATES).map(([k, s]) => h(F, {
            key: k, className: `blb-state${entries[id]?.s === k ? " on" : ""}`, style: { "--c": s.color }, role: "button", "aria-pressed": entries[id]?.s === k, "data-state": k,
            onActivate: () => change(id, { s: entries[id]?.s === k ? "" : k }),
          }, h(Icon, { svg: s.icon }), t(s.label)))),
        h(api.TextField, { label: t("Note"), value: note, onChange: (e) => { latest.current = e.target.value; setNote(e.target.value); } }),
        problem && h("div", { className: "blb-bad", role: "status" }, t(problem)),
        h(F, { className: "blb-does", "flow-children": "row" },
          all && h(F, { className: "blb-do", role: "button", onActivate: () => { closeModal(); api.Navigation.Navigate(ROUTE); } }, t("Show all")),
          h(F, { className: "blb-do", role: "button", onActivate: closeModal }, t("Close")))));
  }
  const edit = (id, all, win) => api.showModal(h(Dialog, { id, all }), win, { strTitle: "Backlog" });

  /* Button on the game page, next to the controller settings */
  function GameButton({ id }) {
    useEntries();
    const e = entries[id], s = STATES[e?.s] ?? NONE;
    const label = t(s.label) + (e?.n ? ` · ${t("Note")}` : "");
    return h(F, {
      className: "blb blb-button", style: { "--c": s.color }, role: "button", "aria-label": `Backlog: ${label}`, onOKActionDescription: "Backlog",
      onActivate: (ev) => edit(id, true, ev?.currentTarget?.ownerDocument?.defaultView),
    }, h("style", null, BIG_CSS), h(Icon, { svg: s === NONE ? LIST_ICON : s.icon }), s === NONE && !e?.n ? "Backlog" : label);
  }

  /* Page with all games */
  const Art = ({ app, header }) => {
    const [tried, setTried] = useState(0);
    const urls = useMemo(() => (header ? window.appDetailsStore?.GetHeaderImages?.(app) : [window.appStore?.GetIconURLForApp?.(app)])?.filter(Boolean) ?? [], [app]);
    const src = app && urls[tried];
    const img = src && h("img", { src, alt: "", loading: "lazy", onError: () => setTried(tried + 1) });
    return header ? h("div", { className: "blb-art" }, img || h(Icon, { svg: DICE_ICON })) : img || h("i");
  };
  function Today() {
    const [kind, setKind] = useState("any");
    const [installed, setInstalled] = useState(false);
    const [chosen, setChosen] = useState(0);
    const ids = suggestions(kind, installed);
    const id = ids.includes(chosen) ? chosen : ids[0];
    const app = id ? overview(id) : null, e = entries[id], s = STATES[e?.s] ?? NONE;
    const pill = (label, on, onActivate) => h(F, { key: label, className: `blb-tab${on ? " on" : ""}`, role: "button", "aria-pressed": on, onActivate }, t(label));
    const last = app?.rt_last_time_played;
    const empty = installed && suggestions(kind, false).length ? t("Nothing suitable is installed.")
      : kind === "any" ? t("There is no game to suggest yet.")
      : t("No game is marked “{}” yet. You can sort games in under “No status”.", t(STATES[kind].label));
    return h(React.Fragment, null,
      app ? h("div", { className: "blb-today" }, h(Art, { key: id, app, header: true }),
        h("div", null,
          h("div", { className: "blb-name" }, title(id)),
          h("div", { className: "blb-why", style: { "--c": s.color } }, h(Icon, { svg: s.icon }),
            [t(e?.s ? s.label : "Not in your backlog yet"), last ? t("Last played {}", ago(last)) : app.minutes_playtime_forever ? "" : t("Never played")].filter(Boolean).join(" · ")),
          e?.n && h("div", { className: "blb-text", style: { WebkitLineClamp: 5 } }, e.n),
          h(F, { className: "blb-does", "flow-children": "row" },
            // For games that are not installed, Steam asks where to install them.
            h(F, { className: "blb-do go", role: "button", autoFocus: true, onActivate: () => window.SteamClient.URL.ExecuteSteamURL(`steam://rungameid/${app.gameid || app.appid}`) }, t(isThere(app) ? "Play" : "Install")),
            ids.length > 1 && h(F, { className: "blb-do", role: "button", onActivate: () => setChosen(ids[(ids.indexOf(id) + 1) % ids.length]) }, t("Something else")),
            h(F, { className: "blb-do", role: "button", onActivate: () => show(id) }, t("Show game")))))
        : h(F, { className: "blb-empty", focusable: true, noFocusRing: true, autoFocus: true }, empty),
      h(F, { className: "blb-tabs", style: { marginTop: 28 }, "flow-children": "row" },
        [["any", "Anything"], ["playing", "Continue"], ["open", "Start new"]].map(([k, label]) => pill(label, kind === k, () => setKind(k))),
        pill("Installed only", installed, () => setInstalled(!installed))));
  }
  const TABS = ["today", "open", "playing", "done", "none"];
  let kept = ""; // the last tab, for coming back from a game
  function Page() {
    useEntries();
    const [tab, setTab] = useState(() => kept || ["open", "playing", "done", "none"].find((k) => groups()[k].length) || "none");
    const [limit, setLimit] = useState(100);
    const g = groups();
    const go = (k) => { kept = k; setLimit(100); setTab(k); };
    const step = (n) => go(TABS[(TABS.indexOf(tab) + n + TABS.length) % TABS.length]);
    const row = (id, i) => {
      const e = entries[id];
      return h(F, {
        key: id, className: "blb-row", role: "button", "data-app": id, autoFocus: i === 0,
        onActivate: () => show(id), onOKActionDescription: t("Show game"),
        onSecondaryButton: (ev) => edit(id, false, ev?.currentTarget?.ownerDocument?.defaultView), onSecondaryActionDescription: t("Change status"),
      }, h(Art, { app: overview(id) }), h("div", { className: "blb-name" }, title(id)), h("div", { className: "blb-dim" }, played(id)),
        e?.n && h("div", { className: "blb-text" }, e.n));
    };
    return h(F, {
      className: "blb blb-page",
      onButtonDown: (ev) => {
        const n = { [B.BUMPER_LEFT]: -1, [B.BUMPER_RIGHT]: 1 }[ev.detail.button];
        if (n) { ev.stopPropagation(); step(n); }
      },
      actionDescriptionMap: { [B.BUMPER_LEFT]: t("Previous tab"), [B.BUMPER_RIGHT]: t("Next tab") },
    },
      h("style", null, BIG_CSS),
      h("h1", null, "Backlog"),
      h(F, { className: "blb-tabs", role: "tablist", "flow-children": "row" }, TABS.map((k) => {
        const s = k === "today" ? { label: "Today", color: "currentColor", icon: DICE_ICON } : STATES[k] ?? { ...NONE, label: "No status" };
        return h(F, { key: k, className: `blb-tab${tab === k ? " on" : ""}`, style: { "--c": s.color }, role: "tab", "data-tab": k, "aria-selected": tab === k, onActivate: () => go(k) },
          h(Icon, { svg: s.icon }), t(s.label), g[k] && h("span", { className: "blb-count" }, g[k].length));
      })),
      problem && h("div", { className: "blb-bad", role: "status" }, t(problem)),
      h(F, { key: tab, className: "blb-list", "flow-children": "column" },
        tab === "today" ? h(Today) : g[tab].slice(0, limit).map(row),
        g[tab]?.length > limit && h(F, { className: "blb-do", role: "button", onActivate: () => setLimit(limit + 200) }, t("Show {} more", g[tab].length - limit)),
        g[tab]?.length === 0 && h(F, { className: "blb-empty", focusable: true, noFocusRing: true, autoFocus: true }, tab === "none" ? t("Every game has a status.") : t("No game is marked “{}” yet. You can sort games in under “No status”.", t(STATES[tab].label)))));
  }

  /* Hook into the game page and the Steam menu. Both exist in Big Picture only. */
  const buttons = (api.findClassModule((m) => m.AppButtons) ?? {}).AppButtons;
  if (!buttons) console.warn("[Backlog] Not found in this Steam version: buttons of the game page in Big Picture");
  const add = (args) => {
    const p = args[1];
    if (buttons && p?.className === buttons && Array.isArray(p.children) && !p.children.some((c) => c?.key === "backlog")) {
      const id = p.children.find((c) => c?.props?.overview)?.props.overview.appid;
      if (id) args[1] = { ...p, children: [h(GameButton, { key: "backlog", id }), ...p.children] };
    } else if (p?.role === "menu") args[1] = withMenuItem(p, { key: "backlog", route: ROUTE, label: "Backlog", icon: h(Icon, { svg: LIST_ICON.replace("<svg ", '<svg width="100%" height="100%" ') }) });
  };
  watchElements(add);
  api.routerHook.addRoute(ROUTE, Page);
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

/** Adds an entry below "Library" to the Steam menu of Big Picture. It looks and works like the one of the library. */
function withMenuItem(menu, { key, ...item }) {
  const add = (list) => {
    const at = Array.isArray(list) ? list.findIndex((i) => i?.key === "library") : -1;
    if (at < 0 || list.some((i) => i?.key === key)) return null;
    const { type, props } = list[at];
    return [...list.slice(0, at + 1), window.SP_REACT.createElement(type, { ...props, active: "if-within-route", ...item, key }), ...list.slice(at + 1)];
  };
  const { children } = menu;
  const whole = add(children);
  if (whole) return { ...menu, children: whole };
  return Array.isArray(children) ? { ...menu, children: children.map((c) => add(c) ?? c) } : menu;
}

async function start() {
  german = (await within(window.SteamClient.Settings.GetCurrentLanguage(), 3000).catch(() => "")) === "german";
  entries = (await within(api.pluginConfig.getAll(NAME), 15000)) ?? {};
  for (const e of Object.values(entries)) e.s = BEFORE[e.s] ?? e.s;
  const desktop = (p) => (p?.m_strName ?? p?.window?.name ?? "").startsWith("SP Desktop_") && attach(p);
  for (const p of window.g_PopupManager.GetPopups()) desktop(p);
  // The window is still empty when it is created, Steam fills it shortly after.
  window.g_PopupManager.AddPopupCreatedCallback((p) => setTimeout(() => desktop(p)));
  try {
    bigPicture();
  } catch (e) {
    console.error("[Backlog] Big Picture:", e); // the desktop part works without it
  }
}

await start();
omnivapor.register();
