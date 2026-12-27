// Prüft die Suche nach Tipps in Guides: node plugins/erfolge/test/tipps.js
const assert = require("assert"), fs = require("fs"), path = require("path");
const code = fs.readFileSync(path.join(__dirname, "../.millennium/Dist/index.js"), "utf8");
const from = code.indexOf("  const plain ="), to = code.indexOf("  const FILETYPE_GUIDE");
const findTip = new Function(code.slice(from, to) + "return findTip")();

const names = ["Full Crew", "Triple Threat", "Brawler", "Overkill", "Gwent Master", "Win", "I'm a Doctor (Not)", "Overkill II"];
const tip = (name, sections, text = "") => findTip(sections, { name, text }, names.filter((n) => n !== name));
const list = { title: "Overview", text: "Full Crew, Triple Threat, Brawler, Overkill, Gwent Master" };
const guide = {
  title: "Combat",
  text: "[h1]Triple Threat[/h1]\n[img]https://x/a.png[/img][b]Tip:[/b] Use a sword, [i]Igni[/i] and a bomb. Overkill can be done here too.\n\n[h1]2. Overkill[/h1]\nBleeding, poison and burning at once with [url=https://x]Venom[/url].\n[h1]Brawler[/h1]Easy.",
};

assert.equal(tip("Triple Threat", [list, guide]).text, "Tip: Use a sword, Igni and a bomb. Overkill can be done here too.");
assert.equal(tip("Overkill", [list, guide]).text, "Bleeding, poison and burning at once with Venom.");
assert.equal(tip("Full Crew", [list, guide]), null, "Aufzählung zählt nicht");
assert.equal(tip("Brawler", [guide]), null, "zu kurz");
assert.equal(tip("Win", [{ title: "Intro", text: "You will win a lot of fights in this game if you follow these simple steps." }]), null);
assert.match(tip("I'm a Doctor (Not)", [{ title: "I'm a Doctor (Not)", text: "Heal the same villager five times without leaving the hut." }]).text, /^Heal/);
assert.equal(
  tip("Gwent Master", [{ title: "Gwent", text: "[table][tr][td]Gwent Master[/td][td]Win the tournament.[/td][/tr][tr][td][/td][td]Talk to the merchant before the main quest ends, otherwise it is gone.[/td][/tr][/table]" }], "Win the tournament.").text,
  "Talk to the merchant before the main quest ends, otherwise it is gone.",
);
const long = tip("Full Crew", [{ title: "Full Crew", text: "word ".repeat(400) }]).text;
assert.ok(long.length < 710 && long.endsWith("…"));
console.log("ok");
