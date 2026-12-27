// Launcher: legt für installierte Spiele von Epic, Ubisoft, EA, Battlestate, Battle.net und Riot Verknüpfungen in Steam an.
// Von Hand geschrieben, kein Bauschritt. Läuft im SharedJSContext. Gesucht wird im Lua-Teil (backend).
const NAME = "launcher";
const api = window.MILLENNIUM_API;
const { createElement: h, useReducer, useEffect } = window.SP_REACT;
const [games, pictures, picture, icon, cover, details] = ["Games", "Pictures", "Picture", "Icon", "Cover", "Details"].map((f) => api.callable(NAME, f));

const LAUNCHERS = {
  epic: { name: "Epic Games", color: "#2f3640" },
  ubisoft: { name: "Ubisoft Connect", color: "#1b4f9c" },
  ea: { name: "EA app", color: "#b3262e" },
  battlestate: { name: "Battlestate Games", color: "#4a4a3a", hint: "Öffnet nur den Launcher, dort startest du selbst." },
  battlenet: { name: "Battle.net", color: "#12568f" },
  riot: { name: "Riot Games", color: "#a02a33" },
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (promise, ms) => Promise.race([promise, wait(ms).then(() => { throw new Error("keine Antwort"); })]);
const until = async (ok, ms) => {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await wait(100);
  return !!ok();
};

/* ---------- Zustand ---------- */

// Je Spiel und Steam-Konto: { id: Nummer der Verknüpfung, o: Startoptionen, fremd: selbst angelegt, art: Fassung der Bilder, s: einsortiert }
// oder { off: true }, wenn das Spiel nicht in der Bibliothek stehen soll.
let saved = {};
let found = null; // letztes Suchergebnis
let state = "Suche läuft noch.";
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

/* ---------- Verknüpfungen ---------- */

// Anführungszeichen in den Argumenten kommen als ' an, starten.js macht das rückgängig.
const options = (g) => `//B //Nologo "${found.starter}" "${g.target}" "${g.args.replaceAll('"', "'")}" "${g.dir}" ${g.minutes}`;

async function add(g) {
  // Von Hand angelegte Verknüpfungen bleiben, wie sie sind.
  const own = window.appStore.allApps.find((a) => a.BIsShortcut() && plain(a.display_name) === plain(g.name));
  if (own) return keep(g.key, { id: own.appid, fremd: true });
  const apps = window.SteamClient.Apps, o = options(g);
  const id = await within(apps.AddShortcut(g.name, found.host, "", ""), 10000);
  if (!id) throw new Error("Steam hat keine Verknüpfung angelegt");
  // Sofort merken: Bricht danach etwas ab, entsteht beim nächsten Mal keine zweite.
  await keep(g.key, { id });
  // Steam übernimmt die Angaben erst, wenn die Verknüpfung fertig ist.
  if (!(await until(() => overview(id), 10000))) throw new Error("Steam zeigt die Verknüpfung nicht an");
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

/* ---------- Sammlung ---------- */

const COLLECTION = "Andere Launcher";
/** Sortiert neue Spiele in eine eigene Sammlung, sonst gehen sie unter „Nicht kategorisiert“ unter. Jedes nur einmal:
 *  Wer es umsortiert oder die Sammlung löscht, behält seine Ordnung. */
async function collect() {
  const store = window.collectionStore;
  const fresh = found.games.filter((g) => entry(g.key)?.id && !entry(g.key).fremd && !entry(g.key).s && overview(entry(g.key).id));
  if (!fresh.length) return;
  const apps = fresh.map((g) => overview(entry(g.key).id));
  const old = store.GetUserCollectionsByName(COLLECTION)[0];
  if (old) old.AsDragDropCollection().AddApps(apps);
  else await within(store.NewUnsavedCollection(COLLECTION, undefined, apps).Save(), 10000);
  for (const g of fresh) await keep(g.key, { ...entry(g.key), s: true });
}

/* ---------- Bilder ---------- */

// Mit jeder neuen Fassung werden die Bilder einmal neu gesetzt.
const ART = 2;
// Arten in Steam: 0 Hochformat, 1 Kopfbild, 3 Querformat.
async function art(g) {
  const e = entry(g.key);
  if (!e?.id || e.fremd || e.art === ART) return;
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

/** Titelbild von der Webseite des Spiels: { img, logo, figure } oder null. */
async function ownCover(name) {
  const c = JSON.parse(await within(cover({ name }), 40000));
  const img = await load(c.data);
  return img && { ...c, img };
}

/** Füllt die Fläche mit dem Bild. at sagt, welcher Teil bleibt (0 links, 1 rechts), wenn es zu breit ist. */
function spread(x, img, w, height, at = 0.5) {
  const f = Math.max(w / img.naturalWidth, height / img.naturalHeight), iw = img.naturalWidth * f, ih = img.naturalHeight * f;
  x.drawImage(img, Math.min(0, Math.max(w - iw, w / 2 - iw * at)), (height - ih) / 2, iw, ih);
}

/** Zeichnet das Titelbild passend zum Format. Gibt zurück, ob der Name noch darauf gehört. */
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
  // Der Rest hat ein Logo im Bild: unscharf als Hintergrund, davor im Hochformat das ganze Bild.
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
    // Die Figur bleibt scharf, das Logo daneben verschwindet, weil Steam den Namen selbst darüber schreibt.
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
  // Den Bildtyp erkennt der Browser am Inhalt.
  await new Promise((r) => { img.onload = img.onerror = r; img.src = `data:image/png;base64,${data}`; });
  return img.naturalWidth ? img : null;
}

/** Bild für Spiele, die Steam nicht führt: das Titelbild ihrer Webseite, sonst eine Fläche in der Farbe des Launchers. */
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
    // Kleine Symbole würden beim Vergrößern unscharf.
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
    } while (font > 28 && lines.some((t) => x.measureText(t).width > w - 80));
    const step = (font + 4) * 1.15;
    const top = image ? height - (tall ? 120 : 50) - (lines.length - 1) * step : has ? height * (tall ? 0.68 : 0.72) : height / 2 - ((lines.length - 1) * step) / 2 + font / 3;
    lines.forEach((t, i) => x.fillText(t, w / 2, top + i * step));
    if (tall) {
      x.font = '400 30px "Motiva Sans", Arial, sans-serif';
      x.fillStyle = "rgba(255,255,255,.75)";
      x.fillText(l.name, w / 2, height - 48);
    }
  }
  return c.toDataURL("image/png").split(",")[1];
}

/* ---------- Spielseite ---------- */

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
.lp :focus-visible,.lp-big :focus-visible{outline:2px solid #fff;outline-offset:2px}
.lp-big{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.9);display:flex;align-items:center;justify-content:center;gap:12px;color:#fff;-webkit-app-region:no-drag}
.lp-big img{max-width:calc(100vw - 180px);max-height:calc(100vh - 80px);object-fit:contain}
.lp-big button{font-size:32px;width:56px;height:56px;border-radius:6px}
.lp-big button:hover{background:rgba(255,255,255,.15)}
[data-lp-weg]{display:none!important}
.lp-in{padding:10px 10px 24px;grid-template-columns:minmax(0,1fr)}
.lp-beside{order:99;padding:0;margin-top:20px;grid-template-columns:minmax(0,1fr)}
@media (max-width:1100px){.lp{grid-template-columns:minmax(0,1fr)}.lp-side{order:-1}.lp dl{grid-template-columns:repeat(auto-fill,minmax(170px,1fr))}.lp-links{display:flex;flex-wrap:wrap;gap:0 20px}}`;

const known = new Map(); // Name -> { at, data } oder laufende Anfrage
/** Angaben zu einem Spiel, eine Stunde lang gemerkt. */
function about(name) {
  const old = known.get(name);
  if (old && Date.now() - old.at < 3600000) return old.data;
  const data = within(details({ name }), 60000).then(JSON.parse);
  known.set(name, { at: Date.now(), data });
  data.catch(() => known.delete(name)); // nächstes Mal neu versuchen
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

// Steam-Seiten öffnen sich in Steam, alles andere im gewohnten Browser.
const open = (url) => {
  if (!/^https:\/\//.test(url)) return;
  if (/^https:\/\/(store\.steampowered|steamcommunity)\.com\//.test(url)) window.SteamClient.URL.ExecuteSteamURL(`steam://openurl/${url}`);
  else window.SteamClient.System.OpenInSystemBrowser(url);
};
const list = (l) => (Array.isArray(l) ? l : []); // leere Listen kommen aus Lua als {}

/** Ein Bild groß, mit den Pfeiltasten geht es weiter. */
function enlarge(doc, shots, at) {
  const img = el(doc, "img", { alt: "" });
  const show = (n) => {
    at = (n + shots.length) % shots.length;
    img.src = shots[at];
    img.alt = `Bild ${at + 1} von ${shots.length}`;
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
  const box = el(doc, "div", { class: "lp-big", role: "dialog", "aria-label": "Bilder", onclick: (e) => e.target === box && close() },
    el(doc, "button", { type: "button", "aria-label": "Vorheriges Bild", onclick: () => show(at - 1) }, "‹"), img,
    el(doc, "button", { type: "button", "aria-label": "Nächstes Bild", onclick: () => show(at + 1) }, "›"));
  doc.addEventListener("keydown", key, true);
  doc.body.append(box);
  show(at);
  box.lastChild.focus();
}

function build(doc, launcher, d) {
  const L = LAUNCHERS[launcher];
  const date = (t) => new Date(t * 1000).toLocaleDateString("de", { day: "numeric", month: "long", year: "numeric" });
  const block = (title, ...c) => el(doc, "section", {}, el(doc, "h2", {}, title), ...c);
  // Lädt ein Bild nicht, verschwindet sein Platz.
  const pic = (src, gone) => el(doc, "img", { src, alt: "", loading: "lazy", onerror: gone });
  const shots = list(d.shots).slice(0, 8);
  const news = list(d.news).slice(0, 4);
  const main = el(doc, "div", { class: "lp-main" },
    d.about && block("Über das Spiel", el(doc, "p", { class: "lp-about" }, d.about)),
    d.offline && el(doc, "p", { class: "lp-quiet" }, "Weitere Angaben lassen sich gerade nicht laden."),
    shots.length > 0 && block("Bilder", el(doc, "div", { class: "lp-shots" }, ...shots.map((s, i) => {
      const b = el(doc, "button", { type: "button", "aria-label": `Bild ${i + 1} vergrößern`, onclick: () => enlarge(doc, shots, i) },
        pic(s.replace(/\.jpg(\?|$)/, ".600x338.jpg$1"), () => b.remove()));
      return b;
    }))),
    news.length > 0 && block("Neuigkeiten", el(doc, "div", { class: "lp-news" }, ...news.map((n) => {
      const image = n.picture && el(doc, "div", {}, pic(n.picture, () => { image.remove(); item.classList.add("lp-plain"); }));
      const item = el(doc, "button", { type: "button", class: `lp-item${image ? "" : " lp-plain"}`, onclick: () => open(n.url) }, image,
        el(doc, "div", {}, el(doc, "strong", {}, n.title ?? ""), n.time && el(doc, "span", {}, date(n.time)), n.text && el(doc, "em", {}, n.text)));
      return item;
    }))));
  const makers = list(d.developers), publishers = list(d.publishers);
  const facts = [
    ["Launcher", L.name],
    ["Entwickler", makers.join(", ")],
    ["Publisher", publishers.join(", ") === makers.join(", ") ? "" : publishers.join(", ")],
    ["Erschienen", d.time ? date(d.time) : d.released],
    ["Bewertungen auf Steam", d.review && `${d.review.label}, ${d.review.percent} % von ${Number(d.review.count).toLocaleString("de")}`],
  ];
  const tags = list(d.tags).map((t) => window.appStore.GetLocalizationForStoreTag?.(t)).filter((t) => typeof t === "string" && t);
  const side = el(doc, "aside", { class: "lp-side" },
    el(doc, "dl", {}, ...facts.filter((f) => f[1]).map(([k, v]) => el(doc, "div", {}, el(doc, "dt", {}, k), el(doc, "dd", {}, v)))),
    L.hint && el(doc, "p", { class: "lp-quiet" }, L.hint),
    tags.length > 0 && el(doc, "div", { class: "lp-tags" }, ...tags.map((t) => el(doc, "span", {}, t))),
    list(d.links).length > 0 && el(doc, "div", { class: "lp-links" }, ...d.links.map(([name, url]) => el(doc, "button", { type: "button", onclick: () => open(url) }, name))));
  return [main, side];
}

/** Steams Hinweis, dass es zu diesem Spiel keine Angaben gibt. Seine Klassen sind nicht zu finden, sein Text schon. */
function notice(doc, panel) {
  const hidden = panel.querySelector("[data-lp-weg]");
  if (hidden) return hidden;
  const parts = (window.LocalizationManager?.LocalizeString?.("#AppDetails_Shortcut_Explanation") ?? "").split("%1$s").map((t) => t.trim()).filter(Boolean);
  if (!parts.length) return null;
  const texts = doc.createTreeWalker(panel, 4);
  while (texts.nextNode()) {
    const text = texts.currentNode.parentElement.textContent;
    if (parts.every((t) => text.includes(t))) return texts.currentNode.parentElement;
  }
  return null;
}

function attach(popup) {
  const win = popup.window, doc = win?.document;
  if (!doc || win.__launcher) return;
  const place = api.findClassModule((m) => m.AppDetailsOverviewPanel && m.InnerContainer);
  if (!place) return console.warn("[Launcher] Spielseite in dieser Steam-Version nicht gefunden");
  win.__launcher = true;
  doc.head.append(el(doc, "style", {}, PAGE_CSS));
  const draw = () => {
    const id = Number(/\/library\/app\/(\d+)/.exec(window.MainWindowBrowserManager?.m_lastLocation?.pathname ?? "")?.[1] ?? 0);
    const key = id && Object.keys(saved).find((k) => saved[k].id === id && k.startsWith(slot("")))?.slice(slot("").length);
    const panel = doc.querySelector(`.${place.AppDetailsOverviewPanel}`);
    const old = doc.querySelectorAll(".lp");
    const clear = () => {
      old.forEach((o) => o.remove());
      doc.querySelectorAll("[data-lp-weg]").forEach((n) => n.removeAttribute("data-lp-weg"));
    };
    // Steam verwendet Elemente für das nächste Spiel wieder, der Hinweis muss dort zurückkommen.
    if (!key || !panel) return clear();
    const name = overview(id)?.display_name ?? "";
    const note = notice(doc, panel);
    if (old.length && old[0].dataset.app === String(id) && (!note || note.hasAttribute("data-lp-weg"))
      && [...old].every((o) => o.__with.isConnected)) return;
    clear();
    const box = el(doc, "div", { class: "lp", "data-app": id });
    box.__with = note ?? panel;
    let beside;
    if (note) {
      // Der Inhalt kommt an die Stelle des Hinweises, die Fakten kommen in Steams Spalte mit Notizen und Screenshots.
      // Die linke und die rechte Spalte liegen drei Ebenen unter dem Panel. Steam füllt sie erst nach und nach.
      let place = note;
      while (place !== panel && place.parentElement?.parentElement?.parentElement !== panel) place = place.parentElement;
      if (place === panel) place = note;
      note.setAttribute("data-lp-weg", "");
      place.after(box);
      box.classList.add("lp-in");
      const column = place !== note && place.previousElementSibling;
      if (column) {
        beside = el(doc, "div", { class: "lp lp-beside", "data-app": id });
        beside.__with = column;
        column.append(beside);
      }
    } else panel.after(box);
    const launcher = key.split(":")[0];
    about(name).catch((e) => {
      console.warn("[Launcher] Angaben zu", name, e);
      return { offline: true };
    }).then((d) => {
      const [main, side] = build(doc, launcher, d);
      box.replaceChildren(main);
      (beside ?? box).append(side);
    });
  };
  // Steam ändert sein Fenster ständig, deshalb höchstens alle 50 ms nachsehen.
  let timer;
  new win.MutationObserver(() => (timer ??= setTimeout(() => { timer = undefined; draw(); }, 50))).observe(doc.body, { childList: true, subtree: true });
  draw();
}

function pages() {
  const desktop = (p) => (p?.m_strName ?? "").startsWith("SP Desktop_") && attach(p);
  for (const p of window.g_PopupManager.GetPopups()) desktop(p);
  // Beim Anlegen ist das Fenster noch leer, Steam füllt es kurz danach.
  window.g_PopupManager.AddPopupCreatedCallback((p) => setTimeout(() => desktop(p)));
}

/* ---------- Abgleich ---------- */

let queue = Promise.resolve();
/** Führt Änderungen nacheinander aus, damit nichts doppelt entsteht. */
const run = (job) => (queue = queue.then(async () => {
  busy = true;
  try {
    await job();
  } catch (e) {
    console.error("[Launcher]", e);
    say(`Das hat nicht geklappt: ${e?.message ?? e}`);
  }
  busy = false;
  listeners.forEach((f) => f());
}));

const missing = () => found.games.filter((g) => entry(g.key)?.id && !overview(entry(g.key).id));

async function sync() {
  say("Suche nach Spielen …");
  const { found: text, starter, host } = JSON.parse(await within(games(), 60000));
  found = { ...JSON.parse(text), starter, host };
  // Wer eine Verknüpfung in Steam löscht, will sie nicht beim nächsten Start wiederhaben. Kurz nach dem Start kennt
  // Steam seine Verknüpfungen aber vielleicht noch nicht, deshalb ein zweiter Blick.
  if (missing().length) await wait(20000);
  for (const g of missing()) await keep(g.key, { off: true });

  const problems = [];
  let added = 0;
  for (const g of found.games) {
    const e = entry(g.key);
    if (e?.off || e?.fremd) continue;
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
  // Deinstallierte Spiele verschwinden. Fehlt nur das Laufwerk oder ließ sich ein Launcher nicht lesen, bleiben sie.
  const here = new Set([...found.games.map((g) => g.key), ...found.away]);
  for (const key of Object.keys(saved).filter((k) => k.startsWith(slot(""))).map((k) => k.slice(slot("").length))) {
    if (here.has(key) || found.failed.includes(key.split(":")[0])) continue;
    if (!entry(key).fremd) await remove(key);
    await keep(key, null);
  }
  await collect().catch((error) => console.warn("[Launcher] Sammlung", error));
  const blurry = [];
  for (const g of found.games) {
    if (entry(g.key)?.art === ART || !entry(g.key)?.id || entry(g.key).fremd) continue;
    say(`Bilder für ${g.name} werden geladen …`);
    // Ohne Netz bleibt das graue Bild, beim nächsten Start klappt es dann.
    await art(g).catch((error) => { console.warn("[Launcher] Bilder", g.name, error); blurry.push(g.name); });
  }
  const parts = [added ? `${added} ${added === 1 ? "Spiel" : "Spiele"} hinzugefügt.` : "Alles auf dem neuesten Stand."];
  if (problems.length) parts.push(`Nicht hinzugefügt: ${problems.join(", ")}.`);
  if (blurry.length) parts.push(`Noch ohne Bild: ${blurry.join(", ")}.`);
  if (found.failed.length) parts.push(`Nicht lesbar: ${found.failed.map((l) => LAUNCHERS[l].name).join(", ")}.`);
  say(parts.join(" "));
}

const toggle = (g, on) => run(async () => {
  if (on) {
    await keep(g.key, null);
    await add(g);
    await collect().catch((e) => console.warn("[Launcher] Sammlung", e));
    say(`${g.name} ist in der Bibliothek.`);
    await art(g).catch((e) => console.warn("[Launcher] Bilder", g.name, e));
  } else {
    await remove(g.key);
    await keep(g.key, { off: true });
    say(`${g.name} ist aus der Bibliothek entfernt.`);
  }
});

/* ---------- Einstellungen ---------- */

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
    h("div", { className: "la-top" }, h("p", { role: "status" }, state), h("button", { type: "button", disabled: busy, onClick: () => run(sync) }, "Neu suchen")),
    found && Object.entries(LAUNCHERS).map(([id, l]) => {
      const list = found.games.filter((g) => g.launcher === id);
      return h("section", { key: id },
        h("h3", null, l.name, !list.length && h("span", null, found.failed.includes(id) ? "Nicht lesbar" : found.launchers[id] ? "Keine Spiele installiert" : "Nicht installiert")),
        !!list.length && l.hint && h("p", null, l.hint),
        list.map((g) => h("label", { key: g.key },
          h("input", { type: "checkbox", disabled: busy, checked: !!entry(g.key)?.id, onChange: (e) => toggle(g, e.target.checked) }), g.name)));
    }));
}

async function start() {
  (window.MILLENNIUM_SIDEBAR_NAVIGATION_PANELS ??= {})[NAME] = { title: "Launcher", content: h(Settings) };
  // Nicht darauf warten: Bis sich jemand anmeldet, kann es dauern, und das Plugin gilt sonst als kaputt.
  run(async () => {
    while (!(account() && account() !== "0" && window.appStore?.m_bIsInitialized)) await wait(1000);
    saved = (await within(api.pluginConfig.getAll(NAME), 15000)) ?? {};
    pages();
    await wait(3000);
    await sync();
  });
}

window.PLUGIN_LIST ??= {};
window.PLUGIN_LIST[NAME] = { ...window.PLUGIN_LIST[NAME], default: start };
await start();
window.PLUGIN_LIST[NAME].__millennium_internal_plugin_name_do_not_use_or_change__ = NAME;
