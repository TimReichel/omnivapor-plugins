// Launcher: creates shortcuts in Steam for installed games from Epic, Ubisoft, EA, Battlestate, Battle.net and Riot.
// Written by hand, no build step. Runs in the SharedJSContext. The search happens in the Lua part (backend).
const NAME = "launcher";
const api = omnivapor.api;
const { createElement: h, useReducer, useEffect } = window.SP_REACT;
const [games, pictures, picture, icon, cover, details, versions, openLauncher] = ["Games", "Pictures", "Picture", "Icon", "Cover", "Details", "Updates", "Open"].map((f) => api.callable(NAME, f));

const LAUNCHERS = {
  epic: { name: "Epic Games", color: "#2f3640" },
  ubisoft: { name: "Ubisoft Connect", color: "#1b4f9c" },
  ea: { name: "EA app", color: "#b3262e" },
  battlestate: { name: "Battlestate Games", color: "#4a4a3a", hint: "Only opens the launcher, you start the game there yourself." },
  battlenet: { name: "Battle.net", color: "#12568f" },
  riot: { name: "Riot Games", color: "#a02a33" },
};

// The texts are in English in the code. Steam in German gets these.
const GERMAN = {
  "Only opens the launcher, you start the game there yourself.": "Öffnet nur den Launcher, dort startest du selbst.",
  "Still searching.": "Suche läuft noch.", "no answer": "keine Antwort",
  "Steam did not create a shortcut": "Steam hat keine Verknüpfung angelegt", "Steam does not show the shortcut": "Steam zeigt die Verknüpfung nicht an",
  "Other launchers": "Andere Launcher",
  "Picture {} of {}": "Bild {} von {}", "Pictures": "Bilder", "Previous picture": "Vorheriges Bild", "Next picture": "Nächstes Bild", "Enlarge picture {}": "Bild {} vergrößern",
  "About the game": "Über das Spiel", "More details cannot be loaded right now.": "Weitere Angaben lassen sich gerade nicht laden.", "News": "Neuigkeiten",
  "Developer": "Entwickler", "Released": "Erschienen", "Reviews on Steam": "Bewertungen auf Steam", "{}, {}% of {}": "{}, {} % von {}",
  "Website": "Webseite", "News and patch notes": "Neuigkeiten und Patchnotes", "Store page": "Shopseite", "Community hub": "Community-Hub",
  "That did not work: {}": "Das hat nicht geklappt: {}", "Searching for games …": "Suche nach Spielen …", "Loading pictures for {} …": "Bilder für {} werden geladen …",
  "1 game added.": "1 Spiel hinzugefügt.", "{} games added.": "{} Spiele hinzugefügt.", "Everything is up to date.": "Alles auf dem neuesten Stand.",
  "Not added: {}.": "Nicht hinzugefügt: {}.", "Still without a picture: {}.": "Noch ohne Bild: {}.", "Not readable: {}.": "Nicht lesbar: {}.",
  "{} is in the library.": "{} ist in der Bibliothek.", "{} was removed from the library.": "{} ist aus der Bibliothek entfernt.",
  "Updates": "Updates", "1 update": "1 Update", "{} updates": "{} Updates", "Update available": "Update verfügbar", "Probably out of date": "Wahrscheinlich veraltet",
  "Up to date": "Aktuell", "Probably up to date": "Wahrscheinlich aktuell", "Cannot be checked": "Nicht prüfbar", "Paused": "Pausiert", "In the queue": "In der Warteschlange",
  "Being updated": "Wird gerade aktualisiert", "Update failed": "Update fehlgeschlagen", "Updates are switched off": "Updates sind ausgeschaltet",
  "{} → {}": "{} → {}", "As of {}": "Stand {}",
  "Steam got an update on {}, your files are from {}": "Auf Steam kam am {} ein Update, deine Dateien sind vom {}",
  "No update on Steam since your files from {}": "Auf Steam kam seit deinen Dateien vom {} kein Update",
  "Last looked by the launcher on {}": "Zuletzt vom Launcher geprüft am {}", "{} does not tell others": "{} verrät es nur dem eigenen Launcher",
  "No answer from the server": "Der Server antwortet nicht", "Open {}": "{} öffnen", "Open downloads": "Downloads öffnen",
  "Checking …": "Wird geprüft …", "Checked at {}": "Geprüft um {}", "Check again": "Neu prüfen", "Close": "Schließen", "Every game is up to date.": "Alle Spiele sind aktuell.",
  "Not checked yet": "Noch nicht geprüft", "The check did not work: {}": "Die Prüfung hat nicht geklappt: {}", "{} did not open.": "{} ließ sich nicht öffnen.",
  "Search again": "Neu suchen", "Not readable": "Nicht lesbar", "No games installed": "Keine Spiele installiert", "Not installed": "Nicht installiert",
};
let language = "english"; // the Lua part knows "english" and "german"
const t = (text, ...values) => ((language === "german" && GERMAN[text]) || text).replace(/\{\}/g, () => values.shift());
const locale = () => (language === "german" ? "de" : "en");

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (promise, ms) => Promise.race([promise, wait(ms).then(() => { throw new Error(t("no answer")); })]);
const until = async (ok, ms) => {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await wait(100);
  return !!ok();
};

/* ---------- State ---------- */

// Per game and Steam account: { id: number of the shortcut, o: launch options, manual: created by hand, art: version of the pictures, s: sorted in }
// or { off: true } if the game should not be in the library.
let saved = {};
let found = null; // last search result
let state = "";
let busy = false;
const listeners = new Set();
const say = (text) => {
  state = text;
  listeners.forEach((f) => f());
};

const account = () => window.App?.m_CurrentUser?.strSteamID;
const slot = (key) => `${account()}|${key}`;
const entry = (key) => saved[slot(key)];
async function keep(key, value) {
  if (value) saved[slot(key)] = value;
  else delete saved[slot(key)];
  await within(value ? api.pluginConfig.set(NAME, slot(key), value) : api.pluginConfig.delete(NAME, slot(key)), 5000);
}

const overview = (id) => window.appStore.GetAppOverviewByAppID(id);
const plain = (s) => s.toLowerCase().replace(/[®™©\s\p{P}]/gu, "");

/* ---------- Shortcuts ---------- */

// Quotes in the arguments arrive as ', start.js undoes that.
const options = (g) => `//B //Nologo "${found.starter}" "${g.target}" "${g.args.replaceAll('"', "'")}" "${g.dir}" ${g.minutes}`;

async function add(g) {
  // Shortcuts created by hand stay as they are.
  const own = window.appStore.allApps.find((a) => a.BIsShortcut() && plain(a.display_name) === plain(g.name));
  if (own) return keep(g.key, { id: own.appid, manual: true });
  const apps = window.SteamClient.Apps, o = options(g);
  const id = await within(apps.AddShortcut(g.name, found.host, "", ""), 10000);
  if (!id) throw new Error(t("Steam did not create a shortcut"));
  // Remember right away: if something fails after this, there will be no second one next time.
  await keep(g.key, { id });
  // Steam only accepts the details once the shortcut is ready.
  if (!(await until(() => overview(id), 10000))) throw new Error(t("Steam does not show the shortcut"));
  await wait(500);
  await fill(g, id, o);
}

async function fill(g, id, o) {
  const apps = window.SteamClient.Apps;
  apps.SetShortcutName(id, g.name);
  apps.SetShortcutExe(id, `"${found.host}"`);
  apps.SetShortcutStartDir(id, `"${g.dir}"`);
  apps.SetShortcutLaunchOptions(id, o);
  if (g.icon) apps.SetShortcutIcon(id, g.icon);
  await wait(300);
  await keep(g.key, { ...entry(g.key), id, o });
}

async function remove(key) {
  const e = entry(key);
  if (e?.id && overview(e.id)) window.SteamClient.Apps.RemoveShortcut(e.id);
}

/* ---------- Collection ---------- */

const COLLECTION = "Other launchers";
/** Sorts new games into a collection of their own, otherwise they get lost under "Uncategorized". Each only once:
 *  whoever moves a game or deletes the collection keeps their own order. */
async function collect() {
  const store = window.collectionStore;
  const fresh = found.games.filter((g) => entry(g.key)?.id && !entry(g.key).manual && !entry(g.key).s && overview(entry(g.key).id));
  if (!fresh.length) return;
  const apps = fresh.map((g) => overview(entry(g.key).id));
  // The collection may be older than the current language of Steam.
  const old = [COLLECTION, GERMAN[COLLECTION]].flatMap((name) => store.GetUserCollectionsByName(name))[0];
  if (old) old.AsDragDropCollection().AddApps(apps);
  else await within(store.NewUnsavedCollection(t(COLLECTION), undefined, apps).Save(), 10000);
  for (const g of fresh) await keep(g.key, { ...entry(g.key), s: true });
}

/* ---------- Pictures ---------- */

// The pictures are set again once with every new version.
const ART = 2;
// Kinds in Steam: 0 portrait, 1 header image, 3 landscape.
async function art(g) {
  const e = entry(g.key);
  if (!e?.id || e.manual || e.art === ART) return;
  const set = (data, type, kind) => within(window.SteamClient.Apps.SetCustomArtworkForApp(e.id, data, type, kind), 10000);
  const urls = JSON.parse(await within(pictures({ name: g.name }), 40000));
  const image = urls.tall && urls.hero && urls.wide ? null : await ownCover(g.name);
  for (const [kind, name, w, height] of [[0, "tall", 600, 900], [1, "hero", 1920, 620], [3, "wide", 920, 430]]) {
    const url = urls[name];
    if (url) await set(JSON.parse(await within(picture({ url }), 40000)).data, /\.png(\?|$)/.test(url) ? "png" : "jpg", kind);
    else await set(await card(g, w, height, name === "hero", image), "png", kind);
  }
  await keep(g.key, { ...entry(g.key), art: ART });
}

/** Cover from the game's website: { img, logo, figure } or null. */
async function ownCover(name) {
  const c = JSON.parse(await within(cover({ language, name }), 40000));
  const img = await load(c.data);
  return img && { ...c, img };
}

/** Fills the area with the picture. at says which part stays (0 left, 1 right) if it is too wide. */
function spread(x, img, w, height, at = 0.5) {
  const f = Math.max(w / img.naturalWidth, height / img.naturalHeight), iw = img.naturalWidth * f, ih = img.naturalHeight * f;
  x.drawImage(img, Math.min(0, Math.max(w - iw, w / 2 - iw * at)), (height - ih) / 2, iw, ih);
}

/** Draws the cover to fit the format. Returns whether the name still has to go on it. */
function paint(x, c, w, height, bare) {
  x.imageSmoothingQuality = "high";
  const tall = height > w;
  if (!c.logo || (!bare && !tall)) {
    spread(x, c.img, w, height);
    return !c.logo;
  }
  if (tall && c.figure) {
    spread(x, c.img, w, height, c.figure);
    return true;
  }
  // The rest has a logo in the picture: blurred as the background, in portrait format with the whole picture in front.
  x.save();
  x.filter = "blur(90px)";
  x.translate(-w * 0.2, -height * 0.2);
  x.scale(1.4, 1.4);
  spread(x, c.img, w, height);
  x.restore();
  if (tall) {
    const ih = (w * c.img.naturalHeight) / c.img.naturalWidth;
    x.drawImage(c.img, 0, (height - ih) / 2, w, ih);
  } else if (c.figure) {
    // The figure stays sharp, the logo next to it disappears because Steam writes the name on top itself.
    const layer = document.createElement("canvas");
    layer.width = w;
    layer.height = height;
    const y = layer.getContext("2d");
    const f = Math.max(w / c.img.naturalWidth, height / c.img.naturalHeight);
    y.drawImage(c.img, 0, 0, c.img.naturalWidth * f, c.img.naturalHeight * f);
    const mask = y.createLinearGradient(w * (c.figure - 0.3), 0, w * (c.figure - 0.15), 0);
    mask.addColorStop(0, "transparent");
    mask.addColorStop(1, "#000");
    y.globalCompositeOperation = "destination-in";
    y.fillStyle = mask;
    y.fillRect(0, 0, w, height);
    x.drawImage(layer, 0, 0);
  }
  return false;
}

async function load(data) {
  if (!data) return null;
  const img = new Image();
  // The browser recognises the image type by the content.
  await new Promise((r) => { img.onload = img.onerror = r; img.src = `data:image/png;base64,${data}`; });
  return img.naturalWidth ? img : null;
}

/** Picture for games Steam does not have: the cover from their website, otherwise an area in the launcher's colour. */
async function card(g, w, height, bare, image) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = height;
  const x = c.getContext("2d"), l = LAUNCHERS[g.launcher];
  x.fillStyle = l.color;
  x.fillRect(0, 0, w, height);
  const shade = x.createLinearGradient(0, 0, 0, height);
  const named = !bare && (image ? paint(x, image, w, height, false) : true);
  if (image && bare) paint(x, image, w, height, true);
  shade.addColorStop(0, image ? "rgba(0,0,0,0)" : "rgba(0,0,0,.1)");
  if (image) shade.addColorStop(0.5, "rgba(0,0,0,.05)");
  shade.addColorStop(1, image && named ? "rgba(0,0,0,.85)" : image && !bare ? "rgba(0,0,0,.05)" : "rgba(0,0,0,.65)");
  x.fillStyle = shade;
  x.fillRect(0, 0, w, height);
  if (named) {
    const img = image ? null : await load((await within(icon({ path: g.icon }), 10000).then(JSON.parse).catch(() => ({}))).data);
    const tall = height > w, size = tall ? 260 : 170;
    // Small icons would get blurry when enlarged.
    const has = img?.naturalWidth >= 128;
    if (has) x.drawImage(img, (w - size) / 2, height * (tall ? 0.24 : 0.1), size, size);
    x.textAlign = "center";
    x.fillStyle = "#fff";
    let font = tall ? 72 : 64, lines;
    const words = g.name.split(" ");
    do {
      x.font = `700 ${font}px "Motiva Sans", Arial, sans-serif`;
      lines = [""];
      for (const word of words) {
        const next = `${lines.at(-1)} ${word}`.trim();
        if (lines.at(-1) && x.measureText(next).width > w - 80) lines.push(word);
        else lines[lines.length - 1] = next;
      }
      font -= 4;
    } while (font > 28 && lines.some((l) => x.measureText(l).width > w - 80));
    const step = (font + 4) * 1.15;
    const top = image ? height - (tall ? 120 : 50) - (lines.length - 1) * step : has ? height * (tall ? 0.68 : 0.72) : height / 2 - ((lines.length - 1) * step) / 2 + font / 3;
    lines.forEach((l, i) => x.fillText(l, w / 2, top + i * step));
    if (tall) {
      x.font = '400 30px "Motiva Sans", Arial, sans-serif';
      x.fillStyle = "rgba(255,255,255,.75)";
      x.fillText(l.name, w / 2, height - 48);
    }
  }
  return c.toDataURL("image/png").split(",")[1];
}

/* ---------- Updates ---------- */

let checked = null; // { at, games } of the last check
let checking = null;
let trouble = "";
const watchers = new Set();
const tell = () => watchers.forEach((f) => f());

/** Asks whether the games are up to date. Several calls at the same time share one check. */
function check() {
  checking ??= within(versions(), 120000).then(JSON.parse).then((r) => {
    checked = { at: Date.now(), games: list(r.games) };
    trouble = "";
  }).catch((e) => {
    console.warn("[Launcher] Updates", e);
    trouble = t("The check did not work: {}", e?.message ?? e);
  }).then(() => {
    checking = null;
    tell();
  });
  tell();
  return checking;
}

// Steam's own states in which an installed game waits for an update.
const STEAM = { 6: "Being updated", 7: "Being updated", 18: "Paused", 19: "In the queue", 20: "Update available", 21: "Updates are switched off", 39: "Update failed" };
function steamUpdates() {
  return window.appStore.allApps.flatMap((a) => {
    const mine = a.local_per_client_data;
    const note = a.installed && !a.BIsShortcut() && (STEAM[mine?.display_status] ?? (mine?.update_available_but_disabled_by_app ? "Update available" : ""));
    return note ? [{ id: a.appid, name: a.display_name, launcher: "steam", group: "update", text: t(note) }] : [];
  });
}

const DAY = 86400;
const day = (time) => new Date(time * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
/** Group and text for a result of the check. */
function judge(g) {
  const L = LAUNCHERS[g.launcher].name;
  const from = g.from && String(g.from), to = g.to && String(g.to);
  const step = from && to && from !== to ? t("{} → {}", from, to) : "";
  if (g.state === "update") return { group: "update", text: step };
  if (g.state === "likely") return { group: "likely", text: t("Steam got an update on {}, your files are from {}", day(g.to), day(g.from)) };
  if (g.state === "likelycurrent") return { group: "current", text: t("No update on Steam since your files from {}", day(g.from)), guess: true };
  if (g.state === "failed") return { group: "unknown", text: t("No answer from the server") };
  if (g.state !== "current") return { group: "unknown", text: t("{} does not tell others", L) };
  // What the launcher found out itself gets old when it is not opened.
  if (g.by === "launcher" && Date.now() / 1000 - g.at > 3 * DAY) return { group: "unknown", text: t("Last looked by the launcher on {}", day(g.at)) };
  return { group: "current", text: g.by === "launcher" ? t("As of {}", day(g.at)) : "" };
}

/** All games with their state, those from Steam only if they wait for an update. */
function overall() {
  const others = (checked?.games ?? []).filter((g) => LAUNCHERS[g.launcher] && !entry(g.key)?.off)
    .map((g) => ({ ...judge(g), name: g.name, launcher: g.launcher, id: entry(g.key)?.id }));
  const by = new Intl.Collator(locale(), { numeric: true });
  return [...steamUpdates(), ...others].sort((a, b) => by.compare(a.name, b.name));
}

const ARROW = "M8 2.5v7.5m-3.2-3L8 10.2 11.2 7M3 13.2h10";
function svg(doc, path) {
  const ns = "http://www.w3.org/2000/svg", s = doc.createElementNS(ns, "svg"), p = doc.createElementNS(ns, "path");
  for (const [k, v] of Object.entries({ viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "aria-hidden": "true" })) s.setAttribute(k, v);
  p.setAttribute("d", path);
  s.append(p);
  return s;
}

/** Button that opens the launcher, or Steam's downloads. */
function opener(doc, launcher) {
  if (launcher === "steam") return el(doc, "button", { type: "button", onclick: () => window.SteamClient.URL.ExecuteSteamURL("steam://open/downloads") }, t("Open downloads"));
  const L = LAUNCHERS[launcher].name;
  return el(doc, "button", {
    type: "button",
    onclick: async () => {
      const r = await within(openLauncher({ launcher }), 15000).then(JSON.parse).catch(() => ({}));
      trouble = r.ok ? "" : t("{} did not open.", L);
      tell();
    },
  }, t("Open {}", L));
}

const GROUPS = { update: "Update available", likely: "Probably out of date", unknown: "Cannot be checked", current: "Up to date" };

/** The overview as a window inside Steam's window. Returns a function that closes it. */
function showUpdates(doc, closed) {
  const before = doc.activeElement;
  const rows = el(doc, "div", { class: "lu-rows" }), info = el(doc, "span", { role: "status" });
  const again = el(doc, "button", { type: "button", onclick: () => check() }, t("Check again"));
  const draw = () => {
    info.textContent = checking ? t("Checking …") : trouble || (checked ? t("Checked at {}", new Date(checked.at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })) : t("Not checked yet"));
    again.disabled = !!checking;
    const all = overall(), top = rows.scrollTop;
    // The focus must not get lost when the list is built again.
    const focus = [...rows.querySelectorAll("button")].indexOf(doc.activeElement);
    rows.replaceChildren(...Object.entries(GROUPS).flatMap(([group, title]) => {
      const some = all.filter((g) => g.group === group);
      return some.length ? [el(doc, "section", { "data-group": group }, el(doc, "h3", {}, t(title), el(doc, "span", {}, String(some.length))), ...some.map((g) => row(g)))] : [];
    }));
    if (checked && !all.some((g) => g.group !== "current")) rows.prepend(el(doc, "p", { class: "lu-fine" }, t("Every game is up to date.")));
    rows.scrollTop = top;
    if (focus >= 0) rows.querySelectorAll("button")[focus]?.focus({ preventScroll: true });
  };
  const row = (g) => {
    const app = g.id && overview(g.id), src = app && window.appStore.GetIconURLForApp?.(app);
    const pic = src ? el(doc, "img", { src, alt: "", onerror: () => pic.replaceWith(el(doc, "i")) }) : el(doc, "i");
    const go = () => { close(); window.SteamClient.URL.ExecuteSteamURL(`steam://nav/games/details/${app.gameid}`); };
    const where = g.launcher === "steam" ? "Steam" : LAUNCHERS[g.launcher].name;
    return el(doc, "div", { class: "lu-row" }, pic,
      el(doc, "div", {}, app ? el(doc, "button", { type: "button", class: "lu-name", onclick: go }, g.name) : el(doc, "span", { class: "lu-name" }, g.name),
        el(doc, "div", { class: "lu-text" }, [where, g.guess && t("Probably up to date"), g.text].filter(Boolean).join(" · "))),
      g.group !== "current" && opener(doc, g.launcher));
  };
  const back = el(doc, "div", { class: "lu-back", onclick: () => close() });
  const box = el(doc, "div", { class: "lu", role: "dialog", "aria-modal": "true", "aria-label": t("Updates") },
    el(doc, "div", { class: "lu-head" }, el(doc, "h2", {}, t("Updates")), info, again,
      el(doc, "button", { type: "button", class: "lu-close", "aria-label": t("Close"), onclick: () => close() }, svg(doc, "m3.5 3.5 9 9m0-9-9 9"))), rows);
  // Steam listens for keys in the whole window.
  for (const type of ["keydown", "keyup", "keypress", "wheel", "contextmenu"]) box.addEventListener(type, (e) => {
    if (type === "keydown" && e.key === "Escape") close();
    e.stopPropagation();
  });
  const close = () => {
    watchers.delete(draw);
    box.remove();
    back.remove();
    before?.focus?.({ preventScroll: true });
    closed();
  };
  watchers.add(draw);
  doc.body.append(back, box);
  trouble = "";
  draw();
  again.focus();
  if (!checked || Date.now() - checked.at > 60000) check();
  return close;
}

/** Line on the game page if there is something new for the game. */
function hint(doc, key) {
  const g = checked?.games.find((x) => x.key === key), j = g && judge(g);
  if (j?.group !== "update" && j?.group !== "likely") return "";
  return el(doc, "div", { class: "lp-new" }, el(doc, "strong", {}, t(GROUPS[j.group])), j.text && el(doc, "span", {}, j.text), opener(doc, g.launcher));
}

/* ---------- Game page ---------- */

const PAGE_CSS = `
.lp{position:relative;z-index:1;padding:24px;display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:24px;align-items:start;color:#c9cdd3;font-size:14px;line-height:1.55;user-select:text}
.lp *{box-sizing:border-box}
.lp-main{display:grid;gap:28px;min-width:0}
.lp h2{font-size:16px;font-weight:600;color:#fff;margin:0 0 10px;line-height:1.3}
.lp p{margin:0;max-width:75ch}
.lp-about{font-size:16px}
.lp-shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.lp button,.lp-big button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
.lp-shots button{aspect-ratio:16/9;border-radius:4px;overflow:hidden;background:rgba(255,255,255,.06)}
.lp img{display:block;width:100%;height:100%;object-fit:cover}
.lp-shots button:hover img{filter:brightness(1.15)}
.lp-news{display:grid;gap:10px}
.lp .lp-item{display:grid;grid-template-columns:200px minmax(0,1fr);gap:16px;text-align:left;border-radius:6px;overflow:hidden;background:rgba(0,0,0,.22);width:100%}
.lp .lp-item:hover{background:rgba(255,255,255,.08)}
.lp .lp-plain{grid-template-columns:minmax(0,1fr)}
.lp-item>div:first-child:not(:last-child){aspect-ratio:16/9}
.lp-item>div:last-child{padding:12px 16px 12px 0}
.lp-plain>div:last-child{padding-left:16px}
.lp-item strong{display:block;color:#fff;font-weight:600;font-size:15px;line-height:1.35}
.lp-item span,.lp dt,.lp-quiet{color:#a3a9b2;font-size:13px}
.lp-item em{font-style:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:4px}
.lp-side{background:rgba(0,0,0,.22);border-radius:6px;padding:16px;display:grid;gap:14px}
.lp dl{margin:0;display:grid;gap:10px}
.lp dd{margin:0;color:#fff}
.lp-tags{display:flex;flex-wrap:wrap;gap:6px}
.lp-tags span{background:rgba(255,255,255,.09);border-radius:4px;padding:2px 8px;font-size:13px}
.lp-links{display:grid;gap:2px;border-top:1px solid rgba(255,255,255,.1);padding-top:10px}
.lp .lp-links button{text-align:left;padding:7px 8px;margin:0 -8px;border-radius:4px;color:#fff}
.lp .lp-links button:hover{background:rgba(255,255,255,.1)}
.lp-update:empty{display:none}
.lp-new{display:grid;gap:4px;border-left:3px solid #59bf40;padding-left:12px}
.lp-new strong{color:#fff;font-weight:600}
.lp-new span{color:#a3a9b2;font-size:13px;overflow-wrap:anywhere}
.lp .lp-new button,.lu button:not(.lu-name,.lu-close){color:#fff;background:rgba(255,255,255,.12);border-radius:4px;padding:7px 12px;justify-self:start}
.lp .lp-new button{margin-top:4px}
.lp .lp-new button:hover,.lu button:not(.lu-name,.lu-close):hover{background:rgba(255,255,255,.2)}
.lu-open{position:relative;display:flex;align-items:center;justify-content:center;width:32px;height:32px;margin-left:4px;flex:none;border-radius:2px;background:rgba(255,255,255,.07);color:#b8bcbf;cursor:pointer}
.lu-open:hover{background:rgba(255,255,255,.16);color:#fff}
.lu-open svg{width:18px;height:18px}
.lu-open b{position:absolute;top:-4px;right:-4px;min-width:16px;height:16px;padding:0 4px;box-sizing:border-box;border-radius:8px;background:#59bf40;color:#0c1408;font:700 11px/16px "Motiva Sans",Arial,sans-serif;text-align:center}
.lu,.lu *{box-sizing:border-box}
.lu-back{position:fixed;inset:0;z-index:8999;background:rgba(0,0,0,.55);-webkit-app-region:no-drag}
.lu{position:fixed;inset:0;z-index:9000;margin:auto;width:min(720px,calc(100vw - 48px));height:min(680px,calc(100vh - 64px));display:flex;flex-direction:column;background:#1d2026;color:#e8e9eb;border:1px solid rgba(255,255,255,.12);border-radius:8px;box-shadow:0 12px 40px rgba(0,0,0,.6);font-size:14px;line-height:1.4;-webkit-app-region:no-drag;user-select:none}
.lu button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;flex:none}
.lu button:disabled{opacity:.5;cursor:default}
.lu-head{display:flex;align-items:center;gap:12px;padding:14px 14px 12px 20px;border-bottom:1px solid rgba(255,255,255,.1)}
.lu h2{font-size:20px;font-weight:600;margin:0;color:#fff}
.lu-head span{margin-left:auto;color:#a9afb8;font-size:13px;text-align:right}
.lu-close{padding:8px;border-radius:5px}
.lu-close:hover{background:rgba(255,255,255,.1)!important}
.lu-close svg{display:block;width:16px;height:16px}
.lu-rows{flex:1;overflow-y:auto;padding:4px 20px 20px}
.lu h3{display:flex;gap:8px;margin:18px 0 4px;font-size:14px;font-weight:600;color:#fff}
.lu h3 span,.lu-text{color:#a9afb8;font-weight:400}
.lu-row{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:12px;align-items:center;padding:8px 0}
.lu-row>img,.lu-row>i{width:32px;height:32px;border-radius:4px;background:#2b3038;display:block}
.lu .lu-name{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;padding:0;font-weight:600;color:#fff}
.lu button.lu-name:hover{text-decoration:underline}
.lu-text{font-size:13px;overflow-wrap:anywhere}
.lu-fine{margin:0;padding:28px 0 8px;font-size:16px;color:#fff}
.lu-open:focus-visible,.lu :focus-visible{outline:2px solid #fff;outline-offset:2px}
.lp :focus-visible,.lp-big :focus-visible{outline:2px solid #fff;outline-offset:2px}
.lp-big{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.9);display:flex;align-items:center;justify-content:center;gap:12px;color:#fff;-webkit-app-region:no-drag}
.lp-big img{max-width:calc(100vw - 180px);max-height:calc(100vh - 80px);object-fit:contain}
.lp-big button{font-size:32px;width:56px;height:56px;border-radius:6px}
.lp-big button:hover{background:rgba(255,255,255,.15)}
[data-lp-hidden]{display:none!important}
.lp-in{padding:10px 10px 24px;grid-template-columns:minmax(0,1fr)}
.lp-beside{order:99;padding:0;margin-top:20px;grid-template-columns:minmax(0,1fr)}
@media (max-width:1100px){.lp{grid-template-columns:minmax(0,1fr)}.lp-side{order:-1}.lp dl{grid-template-columns:repeat(auto-fill,minmax(170px,1fr))}.lp-links{display:flex;flex-wrap:wrap;gap:0 20px}}`;

const known = new Map(); // name -> { at, data }
/** Details about a game, remembered for an hour. */
function about(name) {
  const old = known.get(name);
  if (old && Date.now() - old.at < 3600000) return old.data;
  const data = within(details({ language, name }), 60000).then(JSON.parse);
  known.set(name, { at: Date.now(), data });
  data.catch(() => known.delete(name)); // try again next time
  return data;
}

function el(doc, tag, props = {}, ...children) {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== undefined) e.setAttribute(k, v);
  }
  e.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return e;
}

// Steam pages open in Steam, everything else in the usual browser.
const open = (url) => {
  if (!/^https:\/\//.test(url)) return;
  if (/^https:\/\/(store\.steampowered|steamcommunity)\.com\//.test(url)) window.SteamClient.URL.ExecuteSteamURL(`steam://openurl/${url}`);
  else window.SteamClient.System.OpenInSystemBrowser(url);
};
const list = (l) => (Array.isArray(l) ? l : []); // empty lists arrive from Lua as {}

/** One picture enlarged, the arrow keys move on. */
function enlarge(doc, shots, at) {
  const img = el(doc, "img", { alt: "" });
  const show = (n) => {
    at = (n + shots.length) % shots.length;
    img.src = shots[at];
    img.alt = t("Picture {} of {}", at + 1, shots.length);
  };
  const before = doc.activeElement;
  const close = () => {
    box.remove();
    doc.removeEventListener("keydown", key, true);
    before?.focus?.({ preventScroll: true });
  };
  const key = (e) => {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") show(at - 1);
    else if (e.key === "ArrowRight") show(at + 1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const box = el(doc, "div", { class: "lp-big", role: "dialog", "aria-label": t("Pictures"), onclick: (e) => e.target === box && close() },
    el(doc, "button", { type: "button", "aria-label": t("Previous picture"), onclick: () => show(at - 1) }, "‹"), img,
    el(doc, "button", { type: "button", "aria-label": t("Next picture"), onclick: () => show(at + 1) }, "›"));
  doc.addEventListener("keydown", key, true);
  doc.body.append(box);
  show(at);
  box.lastChild.focus();
}

function build(doc, key, d) {
  const launcher = key.split(":")[0];
  const L = LAUNCHERS[launcher];
  const date = (time) => new Date(time * 1000).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
  const block = (title, ...c) => el(doc, "section", {}, el(doc, "h2", {}, title), ...c);
  // If a picture does not load, its place disappears.
  const pic = (src, gone) => el(doc, "img", { src, alt: "", loading: "lazy", onerror: gone });
  const shots = list(d.shots).slice(0, 8);
  const news = list(d.news).slice(0, 4);
  const main = el(doc, "div", { class: "lp-main" },
    d.about && block(t("About the game"), el(doc, "p", { class: "lp-about" }, d.about)),
    d.offline && el(doc, "p", { class: "lp-quiet" }, t("More details cannot be loaded right now.")),
    shots.length > 0 && block(t("Pictures"), el(doc, "div", { class: "lp-shots" }, ...shots.map((s, i) => {
      const b = el(doc, "button", { type: "button", "aria-label": t("Enlarge picture {}", i + 1), onclick: () => enlarge(doc, shots, i) },
        pic(s.replace(/\.jpg(\?|$)/, ".600x338.jpg$1"), () => b.remove()));
      return b;
    }))),
    news.length > 0 && block(t("News"), el(doc, "div", { class: "lp-news" }, ...news.map((n) => {
      const image = n.picture && el(doc, "div", {}, pic(n.picture, () => { image.remove(); item.classList.add("lp-plain"); }));
      const item = el(doc, "button", { type: "button", class: `lp-item${image ? "" : " lp-plain"}`, onclick: () => open(n.url) }, image,
        el(doc, "div", {}, el(doc, "strong", {}, n.title ?? ""), n.time && el(doc, "span", {}, date(n.time)), n.text && el(doc, "em", {}, n.text)));
      return item;
    }))));
  const makers = list(d.developers), publishers = list(d.publishers);
  const facts = [
    ["Launcher", L.name],
    [t("Developer"), makers.join(", ")],
    ["Publisher", publishers.join(", ") === makers.join(", ") ? "" : publishers.join(", ")],
    [t("Released"), d.time ? date(d.time) : d.released],
    [t("Reviews on Steam"), d.review && t("{}, {}% of {}", d.review.label, d.review.percent, Number(d.review.count).toLocaleString(locale()))],
  ];
  const tags = list(d.tags).map((id) => window.appStore.GetLocalizationForStoreTag?.(id)).filter((name) => typeof name === "string" && name);
  const side = el(doc, "aside", { class: "lp-side" },
    el(doc, "div", { class: "lp-update", "data-key": key }, hint(doc, key)),
    el(doc, "dl", {}, ...facts.filter((f) => f[1]).map(([k, v]) => el(doc, "div", {}, el(doc, "dt", {}, k), el(doc, "dd", {}, v)))),
    L.hint && el(doc, "p", { class: "lp-quiet" }, t(L.hint)),
    tags.length > 0 && el(doc, "div", { class: "lp-tags" }, ...tags.map((name) => el(doc, "span", {}, name))),
    list(d.links).length > 0 && el(doc, "div", { class: "lp-links" }, ...d.links.map(([name, url]) => el(doc, "button", { type: "button", onclick: () => open(url) }, t(name)))));
  return [main, side];
}

/** Steam's notice that there is no information about this game. Its classes cannot be found, but its text can. */
function notice(doc, panel) {
  const hidden = panel.querySelector("[data-lp-hidden]");
  if (hidden) return hidden;
  const parts = (window.LocalizationManager?.LocalizeString?.("#AppDetails_Shortcut_Explanation") ?? "").split("%1$s").map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return null;
  const texts = doc.createTreeWalker(panel, 4);
  while (texts.nextNode()) {
    const text = texts.currentNode.parentElement.textContent;
    if (parts.every((part) => text.includes(part))) return texts.currentNode.parentElement;
  }
  return null;
}

function attach(popup) {
  const win = popup.window, doc = win?.document;
  if (!doc || win.__launcher) return;
  win.__launcher = true;
  doc.head.append(el(doc, "style", {}, PAGE_CSS));
  const soon = [updatesButton(doc), gamePage(doc)].filter(Boolean);
  // Steam changes its window all the time, so look at most every 50 ms.
  let timer;
  new win.MutationObserver(() => (timer ??= setTimeout(() => { timer = undefined; soon.forEach((f) => f()); }, 50))).observe(doc.body, { childList: true, subtree: true });
  soon.forEach((f) => f());
}

/** Button for the overview of updates next to "Home", with the number of updates. */
function updatesButton(doc) {
  const home = api.findClassModule((m) => m.CollectionsButton);
  if (!home) return console.warn("[Launcher] Place for the updates button not found in this Steam version");
  let close = null;
  const toggle = () => (close ? close() : (close = showUpdates(doc, () => (close = null))));
  const count = () => {
    const button = doc.querySelector(".lu-open");
    if (!button) return;
    const n = overall().filter((g) => g.group === "update").length;
    if (button.dataset.count === String(n)) return;
    button.dataset.count = n;
    button.title = n === 1 ? t("1 update") : n ? t("{} updates", n) : t("Updates");
    button.setAttribute("aria-label", button.title);
    button.replaceChildren(svg(doc, ARROW), ...(n ? [el(doc, "b", {}, String(n))] : []));
  };
  const refresh = () => {
    count();
    for (const place of doc.querySelectorAll(".lp-update")) place.replaceChildren(hint(doc, place.dataset.key));
  };
  watchers.add(refresh);
  // Steam's own updates come and go without a check.
  const every = setInterval(count, 5000);
  doc.defaultView.addEventListener("unload", () => { watchers.delete(refresh); clearInterval(every); close?.(); });
  return () => {
    const place = doc.querySelector(`.${home.CollectionsButton}`);
    if (!place || place.parentElement.querySelector(":scope > .lu-open")) return;
    place.after(el(doc, "div", {
      class: "lu-open", role: "button", tabindex: "0", onclick: toggle,
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); toggle(); } },
    }));
    count();
  };
}

function gamePage(doc) {
  const place = api.findClassModule((m) => m.AppDetailsOverviewPanel && m.InnerContainer);
  if (!place) return console.warn("[Launcher] Game page not found in this Steam version");
  const draw = () => {
    const id = Number(/\/library\/app\/(\d+)/.exec(window.MainWindowBrowserManager?.m_lastLocation?.pathname ?? "")?.[1] ?? 0);
    const key = id && Object.keys(saved).find((k) => saved[k].id === id && k.startsWith(slot("")))?.slice(slot("").length);
    const panel = doc.querySelector(`.${place.AppDetailsOverviewPanel}`);
    const old = doc.querySelectorAll(".lp");
    const clear = () => {
      old.forEach((o) => o.remove());
      doc.querySelectorAll("[data-lp-hidden]").forEach((n) => n.removeAttribute("data-lp-hidden"));
    };
    // Steam reuses elements for the next game, the notice has to come back there.
    if (!key || !panel) return clear();
    const name = overview(id)?.display_name ?? "";
    const note = notice(doc, panel);
    if (old.length && old[0].dataset.app === String(id) && (!note || note.hasAttribute("data-lp-hidden"))
      && [...old].every((o) => o.__with.isConnected)) return;
    clear();
    const box = el(doc, "div", { class: "lp", "data-app": id });
    box.__with = note ?? panel;
    let beside;
    if (note) {
      // The content takes the place of the notice, the facts go into Steam's column with notes and screenshots.
      // The left and right columns are three levels below the panel. Steam fills them bit by bit.
      let place = note;
      while (place !== panel && place.parentElement?.parentElement?.parentElement !== panel) place = place.parentElement;
      if (place === panel) place = note;
      note.setAttribute("data-lp-hidden", "");
      place.after(box);
      box.classList.add("lp-in");
      const column = place !== note && place.previousElementSibling;
      if (column) {
        beside = el(doc, "div", { class: "lp lp-beside", "data-app": id });
        beside.__with = column;
        column.append(beside);
      }
    } else panel.after(box);
    about(name).catch((e) => {
      console.warn("[Launcher] Details about", name, e);
      return { offline: true };
    }).then((d) => {
      const [main, side] = build(doc, key, d);
      box.replaceChildren(main);
      (beside ?? box).append(side);
    });
  };
  return draw;
}

function pages() {
  const desktop = (p) => (p?.m_strName ?? "").startsWith("SP Desktop_") && attach(p);
  for (const p of window.g_PopupManager.GetPopups()) desktop(p);
  // The window is still empty when it is created, Steam fills it shortly after.
  window.g_PopupManager.AddPopupCreatedCallback((p) => setTimeout(() => desktop(p)));
}

/* ---------- Sync ---------- */

let queue = Promise.resolve();
/** Runs changes one after the other, so that nothing is created twice. */
const run = (job) => (queue = queue.then(async () => {
  busy = true;
  try {
    await job();
  } catch (e) {
    console.error("[Launcher]", e);
    say(t("That did not work: {}", e?.message ?? e));
  }
  busy = false;
  listeners.forEach((f) => f());
}));

const missing = () => found.games.filter((g) => entry(g.key)?.id && !overview(entry(g.key).id));

async function sync() {
  say(t("Searching for games …"));
  const { found: text, starter, host } = JSON.parse(await within(games(), 60000));
  found = { ...JSON.parse(text), starter, host };
  // Whoever deletes a shortcut in Steam does not want it back at the next start. But shortly after the start,
  // Steam may not know its shortcuts yet, hence a second look.
  if (missing().length) await wait(20000);
  for (const g of missing()) await keep(g.key, { off: true });

  const problems = [];
  let added = 0;
  for (const g of found.games) {
    const e = entry(g.key);
    if (e?.off || e?.manual) continue;
    try {
      if (!e) {
        await add(g);
        added++;
      } else if (e.o !== options(g)) await fill(g, e.id, options(g));
    } catch (error) {
      console.error("[Launcher]", g.name, error);
      problems.push(g.name);
    }
  }
  // Uninstalled games disappear. If only the drive is missing or a launcher could not be read, they stay.
  const here = new Set([...found.games.map((g) => g.key), ...found.away]);
  for (const key of Object.keys(saved).filter((k) => k.startsWith(slot(""))).map((k) => k.slice(slot("").length))) {
    if (here.has(key) || found.failed.includes(key.split(":")[0])) continue;
    if (!entry(key).manual) await remove(key);
    await keep(key, null);
  }
  await collect().catch((error) => console.warn("[Launcher] Collection", error));
  const blurry = [];
  for (const g of found.games) {
    if (entry(g.key)?.art === ART || !entry(g.key)?.id || entry(g.key).manual) continue;
    say(t("Loading pictures for {} …", g.name));
    // Without a network the grey picture stays, it will work at the next start.
    await art(g).catch((error) => { console.warn("[Launcher] Pictures", g.name, error); blurry.push(g.name); });
  }
  const parts = [added === 1 ? t("1 game added.") : added ? t("{} games added.", added) : t("Everything is up to date.")];
  if (problems.length) parts.push(t("Not added: {}.", problems.join(", ")));
  if (blurry.length) parts.push(t("Still without a picture: {}.", blurry.join(", ")));
  if (found.failed.length) parts.push(t("Not readable: {}.", found.failed.map((l) => LAUNCHERS[l].name).join(", ")));
  say(parts.join(" "));
}

const toggle = (g, on) => run(async () => {
  if (on) {
    await keep(g.key, null);
    await add(g);
    await collect().catch((e) => console.warn("[Launcher] Collection", e));
    say(t("{} is in the library.", g.name));
    await art(g).catch((e) => console.warn("[Launcher] Pictures", g.name, e));
  } else {
    await remove(g.key);
    await keep(g.key, { off: true });
    say(t("{} was removed from the library.", g.name));
  }
});

/* ---------- Settings ---------- */

const CSS = `
.la h3{font-size:14px;font-weight:600;color:#fff;margin:18px 0 4px;display:flex;justify-content:space-between}
.la h3 span,.la p{font-weight:400;color:#a9afb8}
.la p{margin:0;font-size:13px;line-height:1.5}
.la label{display:flex;align-items:center;gap:10px;padding:7px 8px;margin:0 -8px;border-radius:5px;cursor:pointer;font-size:14px}
.la label:hover{background:rgba(255,255,255,.06)}
.la input{width:18px;height:18px;margin:0;accent-color:#3d9bff;flex:none}
.la-top{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:36px}
.la button{font:inherit;font-size:14px;color:#fff;background:rgba(255,255,255,.12);border:0;border-radius:5px;padding:8px 14px;cursor:pointer;flex:none}
.la button:hover{background:rgba(255,255,255,.2)}
.la :disabled{opacity:.5;cursor:default}
.la :focus-visible{outline:2px solid #fff;outline-offset:2px}`;

function Settings() {
  const [, draw] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    listeners.add(draw);
    return () => listeners.delete(draw);
  }, []);
  return h("div", { className: "la" }, h("style", null, CSS),
    h("div", { className: "la-top" }, h("p", { role: "status" }, state || t("Still searching.")), h("button", { type: "button", disabled: busy, onClick: () => run(sync) }, t("Search again"))),
    found && Object.entries(LAUNCHERS).map(([id, l]) => {
      const list = found.games.filter((g) => g.launcher === id);
      return h("section", { key: id },
        h("h3", null, l.name, !list.length && h("span", null, found.failed.includes(id) ? t("Not readable") : found.launchers[id] ? t("No games installed") : t("Not installed"))),
        !!list.length && l.hint && h("p", null, t(l.hint)),
        list.map((g) => h("label", { key: g.key },
          h("input", { type: "checkbox", disabled: busy, checked: !!entry(g.key)?.id, onChange: (e) => toggle(g, e.target.checked) }), g.name)));
    }));
}

async function start() {
  if ((await within(window.SteamClient.Settings.GetCurrentLanguage(), 3000).catch(() => "")) === "german") language = "german";
  // Do not wait for this: it may take a while until someone signs in, and the plugin would count as broken.
  run(async () => {
    while (!(account() && account() !== "0" && window.appStore?.m_bIsInitialized)) await wait(1000);
    saved = (await within(api.pluginConfig.getAll(NAME), 15000)) ?? {};
    for (const e of Object.values(saved)) if (e.fremd) e.manual = true; // the name until version 1.1
    pages();
    await wait(3000);
    await sync();
    check();
    setInterval(check, 3 * 3600000);
  });
}

await start();
omnivapor.register({}, { title: "Launcher", content: h(Settings) });
