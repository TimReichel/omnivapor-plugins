// Made-up year, packed the way Steam sends it. Used by check.js and scene.js.
(() => {
  const varint = (n) => {
    const out = [];
    for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) + 128);
    return [...out, n];
  };
  const pack = (fields) =>
    fields.flatMap(([n, v]) => {
      if (typeof v === "number") return [...varint(n * 8), ...varint(v)];
      const bytes = typeof v === "string" ? [...new TextEncoder().encode(v)] : pack(v);
      return [...varint(n * 8 + 2), ...varint(bytes.length), ...bytes];
    });
  const names = ["The Witcher 3: Wild Hunt", "Hades", "Stardew Valley", "Celeste", "Hollow Knight", "Portal 2", "Factorio", "Vampire Survivors", "Left 4 Dead 2", "Terraria", "Hogwarts Legacy", "Baldur's Gate 3", "Garry's Mod"];
  const ids = [292030, 1145360, 413150, 504230, 367520, 620, 427520, 1794680, 550, 105600, 990080, 1086940, 4000];
  const GONE = 77; // a demo the library no longer knows
  /** Seconds per month and game: every game has its months. */
  const table = (scale) => Array.from({ length: 12 }, (_, m) => [...ids, GONE].map((id, i) => [id, (i + m) % 4 && m !== 8 ? Math.round((scale * (i === m ? 9 : 1) * (m + 3) * 9000) / (i + 1)) : 0]).filter(([, s]) => s));
  const play = (s, starts) => [[1, s], [20, starts], [999, 5]];
  const year = (y, scale) => {
    const months = table(scale), sum = months.flat().reduce((n, [, s]) => n + s, 0);
    return [
      [1, 42],
      [2, y],
      [3, [
        [1, play(sum, 640)],
        [3, [[1, 29], [2, Date.UTC(y, 1, 13) / 1000]]],
        ...months.map((list, m) => [5, [[1, Date.UTC(y, m) / 1000], [2, play(list.reduce((n, [, s]) => n + s, 0), 50)], ...list.map(([id, s]) => [4, [[1, id], [2, play(s, 4)]]])]]),
        ...[...ids, GONE].map((id, i) => [6, [[1, id], [2, i % 2], [14, 10 + i]]]),
        [10, [[2, 211], [3, 9], [4, 17]]],
      ]],
    ];
  };
  const unlocked = [[1, [[1, 1145360], [2, [[3, "A0"], [4, 1]]], [2, [[3, "A1"], [4, 1]]], [2, [[3, "A2"], [4, 1]]]]], [1, [[1, 504230], [2, [[3, "A0"], [4, 1]]], [2, [[3, "A3"], [4, 1]]], [2, [[3, "A4"], [4, 1]]]]], [1, [[1, 620], [3, 51]]]];
  globalThis.recapTest = { pack, year, table, names, ids, unlocked, GONE };
})();
