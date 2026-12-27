// Search: Ctrl+K finds games, collections and Steam pages. Written by hand, no build step.
// Runs in the SharedJSContext and draws into Steam's main window.
const api = omnivapor.api;

// The texts are in English in the code. Steam in German gets these.
const GERMAN = {
  "Search": "Suche", "Search games, collections and pages": "Spiele, Sammlungen und Seiten suchen",
  "Play": "Spielen", "Show": "Zeigen", "Open": "Öffnen", "Show game": "Spiel zeigen", "Not installed": "Nicht installiert", "Collection": "Sammlung",
  "Recently played": "Zuletzt gespielt", "Results": "Treffer", "Search the store for “{}”": "Im Shop nach „{}“ suchen", "Store": "Shop",
  "Library": "Bibliothek", "Downloads": "Downloads", "Settings": "Einstellungen", "Friends": "Freunde", "Screenshots": "Screenshots",
  "Big Picture": "Big Picture", "Steam page": "Steam-Seite", "Playing": "Läuft",
};
let german = false;
const t = (text, value) => ((german && GERMAN[text]) || text).replace("{}", () => value);

const icon = (inner) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">${inner}</svg>`;
const SEARCH_ICON = icon('<circle cx="7" cy="7" r="4.6"/><path d="m10.6 10.6 3.4 3.4"/>');
const PAGE_ICON = icon('<path d="M3 8h9M8.5 4l4 4-4 4"/>');
const LIST_ICON = icon('<path d="M2.5 4h11M2.5 8h11M2.5 12h11"/>');

const CSS = `
.qs-back{position:fixed;inset:0;z-index:9100;background:rgba(0,0,0,.5);-webkit-app-region:no-drag}
.qs,.qs *{box-sizing:border-box}
.qs{position:fixed;z-index:9101;top:12vh;left:0;right:0;margin:0 auto;width:min(640px,calc(100vw - 48px));background:#1d2026;color:#e8e9eb;border:1px solid rgba(255,255,255,.12);border-radius:10px;box-shadow:0 16px 56px rgba(0,0,0,.65);font-size:14px;line-height:1.4;overflow:hidden;-webkit-app-region:no-drag;user-select:none}
.qs svg{width:18px;height:18px;flex:none;color:#a9afb8}
.qs-field{display:flex;align-items:center;gap:12px;padding:0 18px;border-bottom:1px solid rgba(255,255,255,.1)}
.qs-field input{flex:1;min-width:0;height:54px;font:inherit;font-size:18px;color:#fff;background:none;border:0;outline:0;user-select:text}
.qs-field input::placeholder{color:#8d939c}
.qs-title{padding:10px 18px 2px;color:#a9afb8;font-size:13px}
.qs-list{max-height:min(440px,60vh);overflow-y:auto;padding:6px 8px 8px}
.qs-row{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:12px;align-items:center;padding:7px 10px;border-radius:6px;cursor:pointer}
.qs-row[aria-selected=true]{background:#343943}
.qs-row>img,.qs-row>i{width:32px;height:32px;border-radius:4px;background:#2b3038;display:flex;align-items:center;justify-content:center}
.qs-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fff;font-weight:600}
.qs-dim{color:#a9afb8;white-space:nowrap}
.qs-foot{display:flex;gap:18px;padding:9px 18px;border-top:1px solid rgba(255,255,255,.1);color:#a9afb8;font-size:13px}
.qs-foot b{font-weight:600;color:#e8e9eb;margin-right:5px}
.qs-open{display:flex;align-items:center;justify-content:center;width:32px;height:32px;margin-left:4px;flex:none;border-radius:2px;background:rgba(255,255,255,.07);color:#b8bcbf;cursor:pointer}
.qs-open:hover{background:rgba(255,255,255,.16);color:#fff}
.qs-open:focus-visible{outline:2px solid #fff;outline-offset:2px}
.qs-open svg{width:18px;height:18px}
`;

/* ---------- Matching ---------- */

const words = (text) => text.normalize("NFD").replace(/[\u0300-\u036f'’™®©]/g, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const ROMAN = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9" };
const initials = (list) => list.map((w) => (/^\d/.test(w) ? w : w[0])).join("");

/** What a name is compared with. "Grand Theft Auto V" is also found as "gta5". */
function index(name) {
  const w = words(name), numbers = w.map((x) => ROMAN[x] ?? x);
  return { words: [...new Set([...w, ...numbers])], text: w.join(" "), numbered: numbers.join(" "), short: [initials(w), initials(numbers)] };
}

/** Whether a and the start of b differ by at most one letter that is wrong, missing, extra or swapped. */
function almost(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i === a.length) return true;
  const rest = (x, y) => y.startsWith(x);
  return rest(a.slice(i + 1), b.slice(i + 1)) || rest(a.slice(i + 1), b.slice(i)) || rest(a.slice(i), b.slice(i + 1))
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a.slice(i + 2), b.slice(i + 2)));
}

/** 0 if the name does not fit, otherwise higher for better matches. */
function score(query, entry) {
  const q = words(query);
  if (!q.length) return 0;
  const text = q.join(" "), tight = q.join("");
  if (entry.text === text || entry.numbered === text) return 6;
  if (entry.text.startsWith(text) || entry.numbered.startsWith(text)) return 5;
  if (tight.length > 1 && entry.short.some((s) => s.startsWith(tight))) return 4;
  if (q.every((x) => entry.words.some((w) => w.startsWith(x)))) return 3;
  if (entry.text.includes(text) || entry.text.replaceAll(" ", "").includes(tight)) return 2;
  if (q.every((x) => entry.words.some((w) => w.startsWith(x) || (x.length > 3 && almost(x, w))))) return 1;
  return 0;
}

/* ---------- What can be found ---------- */

const isShortcut = (a) => a.app_type === 1073741824;
const isGame = (a) => a.app_type === 1 || isShortcut(a); // games and ones added by hand
const isThere = (a) => isShortcut(a) || !!a.installed; // Steam does not know whether shortcuts are installed
const run = (url) => window.SteamClient.URL.ExecuteSteamURL(url);
const showGame = (app) => api.Navigation.Navigate(`/library/app/${app.appid}`);

const PAGES = [
  ["Library", () => api.Navigation.Navigate("/library/home")],
  ["Downloads", () => run("steam://open/downloads")],
  ["Store", () => run("steam://store")],
  ["Friends", () => run("steam://open/friends")],
  ["Screenshots", () => run("steam://open/screenshots")],
  ["Settings", () => run("steam://open/settings")],
  ["Big Picture", () => run("steam://open/bigpicture")],
];

/** Everything that can be found, collected anew each time the search opens. */
function collect() {
  const all = (window.appStore?.allApps ?? []).filter(isGame).map((app) => ({ kind: "game", app, name: app.display_name, last: app.rt_last_time_played ?? 0, there: isThere(app) }));
  for (const c of window.collectionStore?.userCollections ?? []) {
    if (c.displayName) all.push({ kind: "collection", name: c.displayName, go: () => api.Navigation.Navigate(`/library/collection/${c.id}`) });
  }
  for (const [name, go] of PAGES) {
    all.push({ kind: "page", name: t(name), go });
  }
  for (const e of all) e.index = index(e.name ?? "");
  return all;
}

function find(all, query) {
  if (!query.trim()) return all.filter((e) => e.last).sort((a, b) => b.last - a.last).slice(0, 8);
  const found = [];
  for (const e of all) {
    const s = score(query, e.index);
    // Installed games first, then what was played last.
    if (s) found.push([s + (e.there ? 0.5 : 0), e]);
  }
  found.sort(([a, x], [b, y]) => b - a || (y.last ?? 0) - (x.last ?? 0) || x.name.localeCompare(y.name));
  const list = found.slice(0, 30).map(([, e]) => e);
  const term = query.trim();
  list.push({ kind: "store", name: t("Search the store for “{}”", term), go: () => run(`steam://openurl/https://store.steampowered.com/search/?term=${encodeURIComponent(term)}`) });
  return list;
}

/** Enter: installed games start, everything else opens. Nothing gets installed by accident. */
function choose(entry, show) {
  if (entry.kind !== "game") entry.go();
  else if (show || !entry.there) showGame(entry.app);
  else run(`steam://rungameid/${entry.app.gameid || entry.app.appid}`);
}

/* ---------- Interface ---------- */

function el(doc, tag, props = {}, ...children) {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "html") e.innerHTML = v; // only for the fixed icons above
    else if (v !== undefined) e.setAttribute(k, v);
  }
  e.append(...children);
  return e;
}

function attach(popup) {
  const win = popup.window, doc = win?.document;
  if (!doc || win.__search) return;
  win.__search = true;
  doc.head.append(el(doc, "style", { "data-search-style": "" }, CSS));

  let shown = null;
  const close = () => {
    if (!shown) return;
    const s = shown;
    shown = null;
    s.back.remove();
    s.node.remove();
    s.before?.focus?.({ preventScroll: true });
  };

  const open = () => {
    if (shown) return shown.input.select();
    const all = collect();
    let list = [], at = 0;
    const input = el(doc, "input", {
      type: "text", role: "combobox", "aria-expanded": "true", "aria-controls": "qs-list", "aria-autocomplete": "list", spellcheck: "false",
      placeholder: t("Search games, collections and pages"), "aria-label": t("Search"), oninput: () => draw(),
    });
    const heading = el(doc, "div", { class: "qs-title" });
    const rows = el(doc, "div", { class: "qs-list", role: "listbox", id: "qs-list", "aria-label": t("Results") });
    const foot = el(doc, "div", { class: "qs-foot" });

    const pick = (show) => {
      const e = list[at];
      if (!e) return;
      close();
      choose(e, show);
    };
    const mark = (n, scroll = true) => {
      if (!list.length) return foot.replaceChildren();
      at = (n + list.length) % list.length;
      [...rows.children].forEach((r, i) => r.setAttribute("aria-selected", String(i === at)));
      input.setAttribute("aria-activedescendant", `qs-${at}`);
      if (scroll) rows.children[at].scrollIntoView({ block: "nearest" });
      const e = list[at], key = (k, text) => el(doc, "span", {}, el(doc, "b", {}, k), text);
      const starts = e.kind === "game" && e.there;
      foot.replaceChildren(key("Enter", t(starts ? "Play" : e.kind === "game" ? "Show game" : "Open")), ...(starts ? [key(german ? "Umschalt+Enter" : "Shift+Enter", t("Show game"))] : []));
    };
    const row = (e, i) => {
      const src = e.app && window.appStore.GetIconURLForApp?.(e.app);
      const blank = () => el(doc, "i", { html: e.kind === "game" ? "" : e.kind === "store" ? SEARCH_ICON : e.kind === "collection" ? LIST_ICON : PAGE_ICON });
      const pic = src ? el(doc, "img", { src, alt: "", onerror: () => pic.replaceWith(blank()) }) : blank();
      const what = e.kind === "game" ? (e.there ? "" : t("Not installed")) : e.kind === "collection" ? t("Collection") : e.kind === "page" ? t("Steam page") : "";
      return el(doc, "div", {
        class: "qs-row", role: "option", id: `qs-${i}`, onclick: (ev) => { at = i; pick(ev.shiftKey); }, onmousemove: () => at !== i && mark(i, false),
      }, pic, el(doc, "div", { class: "qs-name" }, e.name), el(doc, "div", { class: "qs-dim" }, what));
    };
    const draw = () => {
      list = find(all, input.value);
      heading.textContent = input.value.trim() || !list.length ? "" : t("Recently played");
      heading.style.display = heading.textContent ? "" : "none";
      rows.replaceChildren(...list.map(row));
      rows.scrollTop = 0;
      mark(0);
    };

    const back = el(doc, "div", { class: "qs-back", onclick: close });
    const node = el(doc, "div", { class: "qs", role: "dialog", "aria-modal": "true", "aria-label": t("Search") },
      el(doc, "div", { class: "qs-field" }, el(doc, "span", { html: SEARCH_ICON, style: "display:flex" }), input), heading, rows, foot);
    // Steam listens for keys in the whole window. What is typed here should not get there.
    for (const type of ["keydown", "keyup", "keypress", "wheel", "contextmenu"]) {
      node.addEventListener(type, (e) => {
        e.stopPropagation();
        if (type !== "keydown" || e.isComposing) return;
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (step) mark(at + step);
        else if (e.key === "Enter") pick(e.shiftKey);
        else if (e.key === "Escape") close();
        else if (e.key !== "Tab") return; // there is nothing else to go to
        e.preventDefault();
      });
    }
    shown = { back, node, input, before: doc.activeElement };
    doc.body.append(back, node);
    draw();
    input.focus();
  };

  win.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k") return;
    e.preventDefault();
    e.stopPropagation();
    if (shown) close();
    else open();
  }, true);

  /* Button next to "Home" */
  const home = (api.findClassModule((m) => m.CollectionsButton) ?? {}).CollectionsButton;
  if (!home) return console.warn("[Search] Not found in this Steam version: place for the button. Ctrl+K works without it.");
  const drawButton = () => {
    const place = doc.querySelector(`.${home}`);
    if (!place || place.parentElement.querySelector(":scope > .qs-open")) return;
    const label = `${t("Search")} (${german ? "Strg" : "Ctrl"}+K)`;
    place.after(el(doc, "div", {
      class: "qs-open", role: "button", tabindex: "0", title: label, "aria-label": label, html: SEARCH_ICON, onclick: open,
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); open(); } },
    }));
  };
  // Steam changes its window all the time, so look at most every 50 ms.
  let timer;
  new win.MutationObserver(() => (timer ??= setTimeout(() => { timer = undefined; drawButton(); }, 50))).observe(doc.body, { childList: true, subtree: true });
  drawButton();
}

german = (await Promise.race([window.SteamClient.Settings.GetCurrentLanguage(), new Promise((r) => setTimeout(r, 3000))]).catch(() => "")) === "german";
const desktop = (p) => (p?.m_strName ?? p?.window?.name ?? "").startsWith("SP Desktop_") && attach(p);
for (const p of window.g_PopupManager.GetPopups()) desktop(p);
// The window is still empty when it is created, Steam fills it shortly after.
window.g_PopupManager.AddPopupCreatedCallback((p) => setTimeout(() => desktop(p)));
omnivapor.register({ index, score });
