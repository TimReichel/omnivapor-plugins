// Recap: looks back at a year of playing. Written by hand, no build step.
(() => {
  const NAME = "recap", ROUTE = "/omnivapor-recap";
  const api = omnivapor.api, React = window.SP_REACT;
  const { createElement: h, Fragment, useState, useEffect, useMemo, useReducer } = React;

  // The page speaks the same language as Steam. English and German are available.
  let language = "english";
  const german = () => language === "german";
  const locale = () => (german() ? "de" : "en");
  const number = (n, digits = 0) => n.toLocaleString(locale(), { maximumFractionDigits: digits });
  const texts = {
    title: ["Recap", "Rückblick"],
    year: ["Year", "Jahr"],
    hours: [(n) => (n === "1" ? "1 hour" : `${n} hours`), (n) => (n === "1" ? "1 Stunde" : `${n} Stunden`)],
    minutes: [(n) => `${n} min`, (n) => `${n} Min.`],
    short: [(n) => `${n} h`, (n) => `${n} Std.`],
    inGames: [(n) => (n === "1" ? "in 1 game" : `in ${n} games`), (n) => (n === "1" ? "in 1 Spiel" : `in ${n} Spielen`)],
    more: [(n, y) => `${n} more than in ${y}`, (n, y) => `${n} mehr als ${y}`],
    less: [(n, y) => `${n} less than in ${y}`, (n, y) => `${n} weniger als ${y}`],
    before: [(n, y) => `${n} in ${y}`, (n, y) => `${n} im Jahr ${y}`],
    onSteam: ["on Steam", "auf Steam"],
    beforeOnSteam: [(n, y) => `${n} on Steam in ${y}`, (n, y) => `${n} auf Steam im Jahr ${y}`],
    others: [(n) => `${n} of it in games from other launchers`, (n) => `${n} davon in Spielen aus anderen Launchern`],
    other: ["Other launcher", "Anderer Launcher"],
    perDay: ["on average per day", "im Schnitt pro Tag"],
    sessions: ["game starts", "Spielstarts"],
    streak: ["days in a row", "Tage am Stück"],
    unlocked: ["achievements", "Achievements"],
    rare: [(n) => `${n} of them rare`, (n) => `${n} davon selten`],
    byMonth: ["Month by month", "Monat für Monat"],
    pickMonth: ["Pick a month to see what you played.", "Wähle einen Monat, um zu sehen, was du gespielt hast."],
    most: [(y) => `Most played in ${y}`, (y) => `Am meisten gespielt ${y}`],
    mostMonth: [(m) => `Played in ${m}`, (m) => `Gespielt im ${m}`],
    whole: ["Whole year", "Ganzes Jahr"],
    all: [(n) => `Show all ${n} games`, (n) => `Alle ${n} Spiele zeigen`],
    fewer: ["Show fewer", "Weniger zeigen"],
    starts: [(n) => (n === "1" ? "1 start" : `${n} starts`), (n) => (n === "1" ? "1 Start" : `${n} Starts`)],
    unknown: [(n) => (n === "1" ? "1 game that is no longer in your library" : `${n} games that are no longer in your library`), (n) => (n === "1" ? "1 Spiel, das nicht mehr in deiner Bibliothek ist" : `${n} Spiele, die nicht mehr in deiner Bibliothek sind`)],
    rarest: ["Rarest achievements", "Seltenste Achievements"],
    players: [(p) => `${p} of players`, (p) => `${p} der Spieler`],
    loadingRare: ["Looking through your achievements", "Deine Achievements werden durchgesehen"],
    noRare: ["Steam returned no achievements for this year.", "Steam hat für dieses Jahr keine Achievements geliefert."],
    fresh: [(n) => (n === "1" ? "1 game played for the first time" : `${n} games played for the first time`), (n) => (n === "1" ? "1 Spiel zum ersten Mal gespielt" : `${n} Spiele zum ersten Mal gespielt`)],
    loading: ["Loading your year", "Dein Jahr wird geladen"],
    empty: [(y) => `Steam has no playtime for ${y}.`, (y) => `Steam hat für ${y} keine Spielzeit.`],
    failed: ["Steam did not return the year.", "Steam hat das Jahr nicht geliefert."],
    retry: ["Try again", "Nochmal versuchen"],
    note: [
      "The numbers for Steam games come from Steam. Steam stops counting around the middle of December, so the last days of the year are missing. Time spent offline may be missing too.",
      "Die Zahlen zu Steam-Spielen kommen von Steam. Steam zählt nur bis etwa Mitte Dezember, die letzten Tage des Jahres fehlen also. Offline gespielte Zeit kann ebenfalls fehlen.",
    ],
    logged: [
      (d) => `Games from other launchers are counted by the plugin Play log${d ? `, since ${d}` : ""}. The days in a row and the achievements only cover Steam.`,
      (d) => `Spiele aus anderen Launchern zählt das Plugin Play log${d ? `, seit dem ${d}` : ""}. Die Tage am Stück und die Achievements gelten nur für Steam.`,
    ],
    unlogged: [
      "Games from other launchers are missing. Switch on the plugin Play log to count them from then on.",
      "Spiele aus anderen Launchern fehlen. Schalte das Plugin Play log ein, dann zählen sie ab diesem Zeitpunkt mit.",
    ],
  };
  const t = (key, ...values) => {
    const text = texts[key][german() ? 1 : 0];
    return typeof text === "function" ? text(...values) : text;
  };
  const percent = (n) => `${number(n, n < 10 ? 1 : 0)}${german() ? "\u00a0" : ""}%`;
  const time = (seconds) => {
    if (seconds < 3600) return t("minutes", number(Math.max(1, Math.round(seconds / 60))));
    return t("short", number(seconds / 3600, seconds < 36000 ? 1 : 0));
  };
  const hours = (seconds) => t("hours", number(Math.round(seconds / 3600)));
  // Steam's months and days begin at midnight UTC.
  const date = (stamp, options) => new Date(stamp * 1000).toLocaleDateString(locale(), { timeZone: "UTC", ...options });

  // ---- Steam's service for the year in review
  // The client has no message classes for it, so the few needed fields are read here.
  // Numbers are Steam's field numbers: [name, nested fields, repeated].

  const PLAY = { 1: ["seconds"], 20: ["sessions"] };
  const GAME = { 1: ["appid"], 2: ["stats", PLAY] };
  const FIELDS = {
    3: ["play", {
      1: ["total", PLAY],
      2: ["games", GAME, true],
      3: ["streak", { 1: ["days"], 2: ["start"] }],
      5: ["months", { 1: ["start"], 2: ["stats", PLAY], 4: ["games", GAME, true], 6: ["shares", { 1: ["appid"], 3: ["share"] }, true] }, true],
      6: ["summary", { 1: ["appid"], 2: ["fresh"], 13: ["share"], 14: ["sessions"] }, true],
      10: ["sums", { 2: ["achievements"], 3: ["games"], 4: ["rare"] }],
    }],
  };
  const UNLOCKED = { 1: ["appid"], 2: ["list", { 3: ["id", "text"], 4: ["when"] }, true] };

  /** Reads a protobuf message. Fields that are not listed are skipped. */
  function decode(bytes, fields) {
    const out = {};
    let at = 0;
    const varint = () => {
      let value = 0, factor = 1, byte;
      do {
        if (at >= bytes.length) throw new Error("message ends too early");
        byte = bytes[at++];
        value += (byte & 127) * factor;
        factor *= 128;
      } while (byte > 127);
      return value;
    };
    while (at < bytes.length) {
      const key = varint(), kind = key % 8;
      const [name, nested, repeated] = fields[Math.floor(key / 8)] ?? [];
      let value;
      if (kind === 0) value = varint();
      else if (kind === 1) at += 8;
      else if (kind === 5) at += 4;
      else if (kind === 2) {
        const length = varint();
        if (at + length > bytes.length) throw new Error("message ends too early");
        value = bytes.subarray(at, (at += length));
        if (name) value = nested === "text" ? new TextDecoder().decode(value) : decode(value, nested);
      } else throw new Error(`unknown field type ${kind}`);
      if (!name || value === undefined) continue;
      if (repeated) (out[name] ??= []).push(value);
      else out[name] = value;
    }
    return out;
  }

  const varint = (n) => {
    const out = [];
    for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) + 128);
    return [...out, n];
  };
  /** The start of every request: steamid (field 1, 64 bits) and year (field 2). */
  function request(steamid, year, appids = []) {
    const id = new Uint8Array(8);
    new DataView(id.buffer).setBigUint64(0, BigInt(steamid), true);
    return new Uint8Array([9, ...id, 16, ...varint(year), ...appids.flatMap((a) => [24, ...varint(a)])]);
  }

  // Steam creates one of these for the answer and lets it read the fields.
  class Answer {
    fields = [];
    static deserializeBinaryFromReader(answer, reader) {
      while (reader.nextField() && !reader.isEndGroup()) {
        if (reader.getWireType() === 2) answer.fields.push([reader.getFieldNumber(), reader.readBytes()]);
        else reader.skipField();
      }
      return answer;
    }
  }

  let player;
  async function ask(method, year, appids) {
    const connection = window.appAchievementProgressCache.m_CMInterface;
    player ??= api.findModuleExport((e) => {
      try {
        return typeof e?.GetGameAchievements === "function" && typeof e.GetAchievementsProgress === "function";
      } catch {
        return false;
      }
    });
    // An envelope from another request of Steam's. It is not sent, only its content is replaced.
    let message;
    player.GetGameAchievements({ SendMsg: (_, m) => ((message = m), Promise.resolve()) }, { appid: 0 });
    const body = request(connection.steamid.ConvertTo64BitString(), year, appids);
    message.SetBodyJSON({ serializeBinary: () => body });
    const answer = await connection.GetServiceTransport().SendMsg(`SaleFeature.${method}#1`, message, Answer);
    return { result: answer.GetEResult(), fields: answer.Body()?.fields ?? [] };
  }

  // ---- The year

  const OK = 1, INVALID = 8; // Steam answers 8 for years without a review.
  const FIRST = 2022;
  const daysUntil = (year, end) => Math.max(1, Math.ceil((Math.min(Date.now(), end) - Date.UTC(year, 0)) / 864e5));
  /** Seconds per day. Steam counts until December 14, Play log the whole year, both in a running year until today. */
  const perDay = (year, steam, others = 0) => steam / daysUntil(year, Date.UTC(year, 11, 15)) + others / daysUntil(year, Date.UTC(year + 1, 0));
  const overview = (appid) => window.appStore.GetAppOverviewByAppID(appid);

  /** Turns Steam's answer into what the page shows. Returns null if nothing was played, unless `empty` is set. */
  function shape(year, play, empty = false) {
    if (!play?.total?.seconds && !empty) return null;
    const games = new Map();
    const game = (appid) => games.get(appid) ?? games.set(appid, { appid, seconds: 0, sessions: 0, fresh: false }).get(appid);
    const months = Array.from({ length: 12 }, (_, i) => ({ start: Date.UTC(year, i) / 1000, seconds: 0, games: [] }));
    for (const m of play.months ?? []) {
      const month = months[new Date(m.start * 1000).getUTCMonth()];
      month.seconds = m.stats?.seconds ?? 0;
      const exact = new Map((m.games ?? []).map((g) => [g.appid, g.stats]));
      const shares = new Map((m.shares ?? []).map((s) => [s.appid, s.share ?? 0]));
      // Up to 2023, Steam only sends the share of each game (in hundredths of a percent) for most months.
      month.games = [...new Set([...exact.keys(), ...shares.keys()])]
        .map((appid) => ({ appid, seconds: exact.get(appid)?.seconds ?? Math.round((month.seconds * (shares.get(appid) ?? 0)) / 1e4), sessions: exact.get(appid)?.sessions ?? 0 }))
        .sort((a, b) => b.seconds - a.seconds);
      for (const g of month.games) game(g.appid).seconds += g.seconds;
    }
    for (const s of play.summary ?? []) {
      const g = game(s.appid);
      Object.assign(g, { fresh: !!s.fresh, sessions: s.sessions ?? 0 });
      g.seconds ||= Math.round((play.total.seconds * (s.share ?? 0)) / 1e4);
    }
    // For the most played games there is a sum of their own.
    for (const g of play.games ?? []) if (g.stats?.seconds) game(g.appid).seconds = g.stats.seconds;
    return {
      year,
      months,
      games: [...games.values()].sort((a, b) => b.seconds - a.seconds),
      seconds: play.total.seconds,
      sessions: play.total.sessions ?? 0,
      streak: play.streak?.days ? play.streak : null,
      achievements: play.sums?.achievements ?? 0,
      rare: play.sums?.rare ?? 0,
    };
  }

  const remember = (map, key, load) => {
    if (!map.has(key)) map.set(key, load().catch((e) => (map.delete(key), Promise.reject(e))));
    return map.get(key);
  };
  const years = new Map(), rarest = new Map();
  /** The year, null without playtime, undefined if Steam has no review for it (yet). */
  const loadYear = (year) =>
    remember(years, year, async () => {
      const { result, fields } = await ask("GetUserYearInReview", year);
      if (result === INVALID) return undefined;
      if (result !== OK) throw new Error(`GetUserYearInReview: ${result}`);
      const stats = fields.find(([n]) => n === 1)?.[1];
      return shape(year, stats && decode(stats, FIELDS).play);
    });

  /** The unlocked achievements of the year that the fewest players have. */
  const loadRarest = (data) =>
    remember(rarest, data.year, async () => {
      const { result, fields } = await ask("GetUserYearAchievements", data.year, data.games.filter((g) => !g.launcher).map((g) => g.appid));
      if (result !== OK) throw new Error(`GetUserYearAchievements: ${result}`);
      const open = fields.filter(([n]) => n === 1).map(([, b]) => decode(b, UNLOCKED)).filter((g) => g.list?.length);
      const transport = window.appAchievementProgressCache.m_CMInterface.GetServiceTransport();
      const found = [];
      let lost = 0;
      const work = async () => {
        for (let g; (g = open.shift()); ) {
          // The client itself only knows how rare achievements are for games whose page was open.
          const r = await player.GetGameAchievements(transport, { appid: g.appid, language }).catch(() => null);
          if (r?.GetEResult() !== OK) {
            lost++;
            continue;
          }
          const ids = new Set(g.list.map((a) => a.id));
          for (const a of r.Body().toObject().achievements ?? []) {
            const rarity = Number(a.player_percent_unlocked);
            if (ids.has(a.internal_name) && rarity > 0) found.push({ appid: g.appid, id: a.internal_name, name: a.localized_name, text: a.localized_desc?.trim(), rarity });
          }
        }
      };
      await Promise.all([work(), work(), work(), work()]);
      if (!found.length && lost) throw new Error("GetGameAchievements did not answer");
      const list = found.filter((a) => overview(a.appid)).sort((a, b) => a.rarity - b.rarity).slice(0, 6);
      await Promise.all(
        [...new Set(list.map((a) => a.appid))].map(async (appid) => {
          const r = await window.SteamClient.Apps.GetMyAchievementsForApp(String(appid)).catch(() => null);
          for (const own of r?.data?.rgAchievements ?? []) for (const a of list) if (a.appid === appid && a.id === own.strID) a.image = own.strImage;
        }),
      );
      return list;
    });

  // ---- Games from other launchers
  // Steam does not count them, but the plugin Play log records when they ran: { a: app number, n: name, s: start, e: end }.

  const LAUNCHERS = { epic: "Epic Games", ubisoft: "Ubisoft Connect", ea: "EA app", battlestate: "Battlestate Games", battlenet: "Battle.net", riot: "Riot Games" };
  // Steam numbers games that were added to the library by hand (or by the plugin Launcher) from here on.
  const ADDED = 2 ** 31;

  /** What another plugin has saved, null if it is not switched on. */
  const savedBy = (plugin) =>
    Promise.race([api.pluginConfig.getAll(plugin), new Promise((_, no) => setTimeout(() => no(new Error("no answer")), 5000))]).then((all) => all ?? {}, () => null);

  /** { sessions, since, launchers: app number -> launcher }, null without Play log. Read anew each time, because it grows. */
  async function loadLog() {
    const [log, entries] = await Promise.all([savedBy("playlog"), savedBy("launcher")]);
    if (!log) return null;
    const sessions = Object.values(log);
    // The plugin Launcher saves its games as "<account>|<launcher>:<game>".
    const launchers = new Map(Object.entries(entries ?? {}).map(([key, e]) => [e?.id, LAUNCHERS[key.split("|").pop().split(":")[0]]]));
    return { sessions, since: sessions.reduce((n, s) => Math.min(n, s.s), Infinity), launchers };
  }

  /** Adds the games from other launchers to a year from Steam. `data` is null if nothing was played on Steam. */
  function withLog(year, data, log) {
    const months = Array.from({ length: 12 }, () => new Map()), whole = new Map();
    let seconds = 0, sessions = 0;
    // Oldest first: a game that was added to Steam again has a new number, and the newest one counts.
    for (const s of (log?.sessions ?? []).filter((s) => s.a >= ADDED).sort((a, b) => a.s - b.s)) {
      months.forEach((month, i) => {
        const from = new Date(year, i).getTime(), to = new Date(year, i + 1).getTime();
        const played = (Math.min(s.e, to) - Math.max(s.s, from)) / 1000;
        if (played <= 0) return;
        const start = s.s >= from ? 1 : 0;
        for (const list of [month, whole]) {
          const g = list.get(s.n) ?? list.set(s.n, { seconds: 0, sessions: 0, fresh: false }).get(s.n);
          Object.assign(g, { appid: s.a, name: s.n, launcher: log.launchers.get(s.a) ?? t("other"), seconds: g.seconds + played, sessions: g.sessions + start });
        }
        seconds += played;
        sessions += start;
      });
    }
    if (!data && !seconds) return null;
    data ??= shape(year, { total: { seconds: 0 } }, true);
    const join = (games, more) => [...games, ...more.values()].sort((a, b) => b.seconds - a.seconds);
    return {
      ...data,
      steam: { seconds: data.seconds, sessions: data.sessions },
      others: seconds,
      seconds: data.seconds + seconds,
      sessions: data.sessions + sessions,
      games: join(data.games, whole),
      months: data.months.map((m, i) => ({ ...m, seconds: m.seconds + [...months[i].values()].reduce((n, g) => n + g.seconds, 0), games: join(m.games, months[i]) })),
    };
  }

  // ---- Interface

  const CSS = `
.rc{position:absolute;inset:0;overflow-y:auto;background:var(--rl-ground,#171d25);color:var(--rl-text,#dfe3e6);font-size:14px;line-height:1.45;user-select:text;--dim:var(--rl-text-2,#a3adb8);--mark:var(--rl-accent,#1a9fff)}
.rc *{box-sizing:border-box}
.rc-in{max-width:1080px;margin:0 auto;padding:0 32px 64px;position:relative}
.rc-art{position:absolute;inset:0 0 auto;height:400px;overflow:hidden;pointer-events:none}
.rc-art img{width:100%;height:100%;object-fit:cover;object-position:50% 25%;opacity:.5}
.rc-art::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent,var(--rl-ground,#171d25))}
.rc-top{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;padding:24px 0 0}
.rc h1{margin:0;font-size:20px;font-weight:700;color:#fff}
.rc h2{margin:0;font-size:19px;font-weight:700;color:#fff}
.rc-dim{color:var(--dim)}
.rc-num{font-variant-numeric:tabular-nums}
.rc button{font:inherit;color:inherit;border:0;background:rgba(255,255,255,.1);border-radius:8px;padding:7px 13px;cursor:pointer;white-space:nowrap}
.rc button:hover{background:rgba(255,255,255,.18)}
.rc button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.rc button.on{background:#fff;color:#14181d}
.rc-years{display:flex;gap:6px}
.rc-hero{padding:104px 0 0;text-shadow:0 1px 14px rgba(0,0,0,.65)}
.rc-hero strong{display:block;font-size:clamp(48px,8vw,88px);line-height:1;font-weight:800;color:#fff;letter-spacing:-.02em}
.rc-hero p{margin:12px 0 0;font-size:18px;color:#fff}
.rc-hero .rc-others{margin-top:2px}
.rc-facts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:24px;margin:36px 0 0;padding:0}
.rc-facts dd{margin:0}
.rc-facts dd.rc-num{order:-1;font-size:28px;font-weight:700;line-height:1.2;color:#fff}
.rc-facts dt{color:#fff}
.rc-facts div{display:flex;flex-direction:column}
.rc-part{margin-top:56px}
.rc-line{display:flex;justify-content:space-between;align-items:center;gap:16px;min-height:35px}
.rc-chart{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:4px;margin-top:14px}
.rc .rc-month{display:grid;grid-template-rows:auto auto;align-items:start;justify-items:stretch;gap:8px;padding:0;background:none;border-radius:4px;color:var(--dim)}
.rc .rc-month:hover{background:rgba(255,255,255,.05)}
.rc .rc-month:disabled{cursor:default;background:none}
.rc-month>span:first-child{height:180px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;border-bottom:1px solid rgba(255,255,255,.2)}
.rc-month i{display:block;width:min(100% - 8px,44px);border-radius:4px 4px 0 0;background:var(--mark)}
.rc-month b{font-weight:600;color:#fff;font-size:13px;margin-bottom:5px;visibility:hidden}
.rc-month:is(.high,.on,:hover,:focus-visible) b{visibility:visible}
.rc-chart.picked .rc-month:not(.on) i{opacity:.4}
.rc .rc-month.on{background:rgba(255,255,255,.07);color:#fff}
.rc .rc-game{display:grid;grid-template-columns:104px minmax(0,1fr) 84px;gap:18px;align-items:center;width:calc(100% + 24px);margin:0 -12px;padding:9px 12px;text-align:left;background:none;border-radius:10px}
.rc .rc-game:disabled{cursor:default}
.rc .rc-game:hover:enabled{background:rgba(255,255,255,.07)}
.rc-head{width:104px;height:49px;border-radius:6px;object-fit:cover;background:rgba(255,255,255,.06);display:block}
.rc-name{font-weight:600;font-size:15px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rc-title{display:flex;align-items:baseline;gap:10px}
.rc-title .rc-dim{flex:none;font-size:13px}
.rc-bar{display:block;height:6px;border-radius:0 3px 3px 0;background:var(--mark);margin-top:7px;min-width:2px}
.rc-right{text-align:right}
.rc-right b{display:block;color:#fff;font-weight:600}
.rc-rare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 32px;margin-top:16px}
.rc-rare>div{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:14px;align-items:start}
.rc-rare :is(img,i){width:52px;height:52px;border-radius:6px;background:rgba(255,255,255,.06)}
.rc-covers{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:12px;margin-top:16px}
.rc .rc-cover{position:relative;padding:0;aspect-ratio:2/3;border-radius:6px;overflow:hidden;white-space:normal;display:grid;place-items:center;font-size:13px}
.rc-cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.rc .rc-cover:hover{filter:brightness(1.15)}
.rc-cover span{padding:8px;overflow-wrap:anywhere}
.rc-note{margin:56px 0 0;max-width:70ch}
.rc-wait{padding:96px 0}
@media (max-width:820px){.rc-in{padding:0 20px 48px}.rc-facts{grid-template-columns:repeat(2,minmax(0,1fr))}.rc-rare{grid-template-columns:1fr}.rc-hero{padding-top:72px}}
`;

  const button = (label, onClick, props) => h("button", { type: "button", onClick, ...props }, label);
  const open = (appid) => api.Navigation.Navigate(`/library/app/${appid}`);

  /** Shows the first picture that loads, otherwise the replacement. */
  function Picture({ sources, className, instead = null }) {
    const [tried, setTried] = useState(0);
    const list = sources.filter(Boolean);
    return list[tried] ? h("img", { className, src: list[tried], alt: "", loading: "lazy", onError: () => setTried(tried + 1) }) : instead;
  }
  const headers = (app) => window.appDetailsStore?.GetHeaderImages?.(app) ?? [];
  const covers = (app) => {
    const s = window.appStore;
    return [...(s.GetCustomVerticalCapsuleURLs?.(app) ?? []), ...(s.GetCachedVerticalCapsuleURL?.(app) ?? []), s.GetVerticalCapsuleURLForApp?.(app)];
  };

  /** The wide picture of a game. Steam only knows it once the details are loaded. */
  function Art({ app }) {
    const [, update] = useReducer((n) => n + 1, 0);
    useEffect(() => {
      const r = window.appDetailsStore?.RegisterForAppData?.(app.appid, update);
      return () => r?.unregister?.();
    }, [app]);
    const src = window.appDetailsStore?.GetHeroImage?.(app)?.strHeroURL;
    return h("div", { className: "rc-art", "aria-hidden": true }, h(Picture, { key: src ?? "", sources: [src] }));
  }

  function Games({ list }) {
    const [all, setAll] = useState(false);
    // Demos and test versions disappear from the library, their names are then unknown. Play log keeps the names.
    const known = list.filter((g) => g.name || overview(g.appid)), gone = list.length - known.length;
    const top = Math.max(1, ...known.map((g) => g.seconds));
    const shown = all ? known : known.slice(0, 8);
    return h(
      Fragment,
      null,
      shown.map((g) => {
        const app = overview(g.appid);
        return h(
          "button",
          { key: g.appid, type: "button", className: "rc-game", disabled: !app, onClick: () => open(g.appid) },
          h(Picture, { className: "rc-head", sources: app ? headers(app) : [], instead: h("div", { className: "rc-head" }) }),
          h("div", null, h("div", { className: "rc-title" }, h("div", { className: "rc-name" }, app?.display_name ?? g.name), g.launcher && h("span", { className: "rc-dim" }, g.launcher)), h("span", { className: "rc-bar", style: { width: `${(100 * g.seconds) / top}%` } })),
          h("div", { className: "rc-right rc-num" }, h("b", null, time(g.seconds)), g.sessions > 0 && h("span", { className: "rc-dim" }, t("starts", number(g.sessions)))),
        );
      }),
      gone > 0 && (all || known.length <= 8) && h("div", { className: "rc-dim", style: { marginTop: 10 } }, `+ ${t("unknown", number(gone))}`),
      known.length > 8 && h("div", { style: { marginTop: 12 } }, button(all ? t("fewer") : t("all", number(list.length)), () => setAll(!all), { "aria-expanded": all })),
    );
  }

  function Months({ months, picked, pick }) {
    const most = Math.max(...months.map((m) => m.seconds));
    return h(
      "div",
      { className: `rc-chart${picked === null ? "" : " picked"}`, role: "group", "aria-label": t("byMonth") },
      months.map((m, i) =>
        h(
          "button",
          {
            key: i,
            type: "button",
            disabled: !m.seconds,
            className: `rc-month${picked === i ? " on" : ""}${picked === null && m.seconds === most ? " high" : ""}`,
            "aria-pressed": picked === i,
            "aria-label": `${date(m.start, { month: "long" })}: ${hours(m.seconds)}`,
            onClick: () => pick(picked === i ? null : i),
          },
          h("span", null, h("b", { className: "rc-num" }, time(m.seconds)), m.seconds > 0 && h("i", { style: { height: `${Math.max(1, (84 * m.seconds) / most)}%` } })),
          h("span", null, date(m.start, { month: "short" })),
        ),
      ),
    );
  }

  function Rarest({ data }) {
    const [state, setState] = useState(null);
    useEffect(() => {
      let on = true;
      loadRarest(data).then((list) => on && setState(list), (e) => (console.warn("[Recap]", e), on && setState([])));
      return () => void (on = false);
    }, [data]);
    return h(
      "section",
      { className: "rc-part" },
      h("h2", null, t("rarest")),
      !state && h("div", { className: "rc-dim", style: { marginTop: 8 } }, `${t("loadingRare")} …`),
      state && !state.length && h("div", { className: "rc-dim", style: { marginTop: 8 } }, t("noRare")),
      state?.length > 0 &&
        h(
          "div",
          { className: "rc-rare" },
          state.map((a) =>
            h(
              "div",
              { key: `${a.appid} ${a.id}` },
              h(Picture, { sources: [a.image], instead: h("i") }),
              h("div", null, h("div", { className: "rc-name" }, a.name), h("div", null, overview(a.appid)?.display_name), a.text && h("div", { className: "rc-dim" }, a.text)),
              h("div", { className: "rc-num rc-dim" }, t("players", percent(a.rarity))),
            ),
          ),
        ),
    );
  }

  function Year({ data, before, log }) {
    const [picked, pick] = useState(null);
    const fresh = data.games.filter((g) => g.fresh && overview(g.appid));
    const month = picked === null ? null : data.months[picked];
    if (!before?.steam.seconds) before = null;
    // Play log may not have run all the time, so years are only compared by what Steam counted.
    const gap = before && data.steam.seconds - before.steam.seconds, mixed = data.others > 0 || before?.others > 0;
    const than = (value) => before && t(mixed ? "beforeOnSteam" : "before", value, before.year);
    const day = { day: "numeric", month: "short" };
    const { streak } = data;
    const fact = (value, label, more) => h("div", null, h("dt", null, label), h("dd", { className: "rc-num" }, value), more && h("dd", { className: "rc-dim" }, more));
    return h(
      Fragment,
      null,
      h(
        "div",
        { className: "rc-hero" },
        h("strong", null, hours(data.seconds)),
        h("p", null, `${t("inGames", number(data.games.length))}${before ? `, ${mixed ? `${t("onSteam")} ` : ""}${t(gap < 0 ? "less" : "more", hours(Math.abs(gap)), before.year)}` : ""}`),
        data.others > 0 && h("p", { className: "rc-others" }, t("others", time(data.others))),
      ),
      h(
        "dl",
        { className: "rc-facts" },
        fact(time(perDay(data.year, data.steam.seconds, data.others)), t("perDay"), before && than(time(perDay(before.year, before.steam.seconds)))),
        fact(number(data.sessions), t("sessions"), before && than(number(before.steam.sessions))),
        streak && fact(number(streak.days), t("streak"), `${date(streak.start, day)} – ${date(streak.start + (streak.days - 1) * 86400, day)}`),
        fact(number(data.achievements), t("unlocked"), data.rare > 0 && t("rare", number(data.rare))),
      ),
      h(
        "section",
        { className: "rc-part" },
        h("h2", null, t("byMonth")),
        h("div", { className: "rc-dim" }, t("pickMonth")),
        h(Months, { months: data.months, picked, pick }),
      ),
      h(
        "section",
        { className: "rc-part" },
        h("div", { className: "rc-line", style: { marginBottom: 8 } }, h("h2", null, month ? t("mostMonth", date(month.start, { month: "long" })) : t("most", data.year)), month && button(t("whole"), () => pick(null))),
        h(Games, { key: picked ?? "all", list: (month ?? data).games }),
      ),
      data.achievements > 0 && h(Rarest, { data }),
      fresh.length > 0 &&
        h(
          "section",
          { className: "rc-part" },
          h("h2", null, t("fresh", number(fresh.length))),
          h(
            "div",
            { className: "rc-covers" },
            fresh.map((g) => {
              const app = overview(g.appid);
              return h("button", { key: g.appid, type: "button", className: "rc-cover", title: app.display_name, "aria-label": app.display_name, onClick: () => open(g.appid) }, h("span", null, app.display_name), h(Picture, { sources: covers(app) }));
            }),
          ),
        ),
      h("p", { className: "rc-note rc-dim" }, t("note"), " ", log ? t("logged", log.since < Infinity && new Date(log.since).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" })) : t("unlogged")),
    );
  }

  // Kept when the page is left for a moment.
  let chosen = null;

  function Page() {
    const now = new Date().getFullYear();
    const [year, setYear] = useState(chosen ?? now);
    const [missing, setMissing] = useState(false); // no review for the running year yet
    const [state, setState] = useState(null);
    const [round, again] = useReducer((n) => n + 1, 0);
    useEffect(() => {
      let on = true;
      setState(null);
      // The year before is only for comparison, the page also works without it.
      Promise.all([loadYear(year), year > FIRST ? loadYear(year - 1).catch(() => null) : null, loadLog()]).then(
        ([data, before, log]) => {
          if (!on) return;
          if (data === undefined && year === now && now > FIRST) return setMissing(true), setYear(now - 1);
          setState({ data: withLog(year, data ?? null, log), before: withLog(year - 1, before ?? null, log), log });
        },
        (e) => (console.error("[Recap]", e), on && setState({ failed: true })),
      );
      return () => void (on = false);
    }, [year, round]);
    const list = [];
    for (let y = missing ? now - 1 : now; y >= FIRST; y--) list.push(y);
    const top = useMemo(() => state?.data && overview(state.data.games.find((g) => overview(g.appid))?.appid), [state]);
    return h(
      "div",
      { className: "rc" },
      h("style", null, CSS),
      top && h(Art, { key: top.appid, app: top }),
      h(
        "div",
        { className: "rc-in" },
        h(
          "div",
          { className: "rc-top" },
          h("h1", null, t("title")),
          h("div", { className: "rc-years", role: "group", "aria-label": t("year") }, list.map((y) => button(y, () => setYear((chosen = y)), { key: y, className: `rc-num${y === year ? " on" : ""}`, "aria-pressed": y === year }))),
        ),
        !state && h("div", { className: "rc-wait rc-dim" }, `${t("loading")} …`),
        state?.failed && h("div", { className: "rc-wait" }, t("failed"), " ", button(t("retry"), again)),
        state && !state.failed && !state.data && h("div", { className: "rc-wait rc-dim" }, t("empty", year)),
        state?.data && h(Year, { key: year, ...state }),
      ),
    );
  }

  /** Adds an entry to the menu below "Library". */
  function addMenuItem() {
    const add = (args) => {
      const p = args[1];
      if (p?.title === "Library Supernav" && Array.isArray(p.menuItems) && !p.menuItems.some((i) => i.route === ROUTE)) {
        const at = p.menuItems.findIndex((i) => i.name === "Separator");
        const items = [...p.menuItems];
        items.splice(at < 0 ? items.length : at, 0, { name: t("title"), route: ROUTE });
        args[1] = { ...p, menuItems: items };
      }
    };
    for (const f of ["jsx", "jsxs"]) api.beforePatch(window.SP_JSX_FACTORY, f, add);
    omnivapor.rerender();
  }

  const start = async () => {
    await App.WaitForServicesInitialized();
    language = (await SteamClient.Settings.GetCurrentLanguage().catch(() => null)) || language;
    api.routerHook.addRoute(ROUTE, Page);
    addMenuItem();
  };

  omnivapor.register({ decode, request, shape, loadYear, loadRarest, withLog, Page });
  start().catch((e) => console.error("[Recap]", e));
})();
