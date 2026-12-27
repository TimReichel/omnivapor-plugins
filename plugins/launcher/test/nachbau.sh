#!/bin/bash
# Prüft das Plugin im Nachbau: hinzufügen, abwählen, in Steam löschen, deinstallieren, wieder anhaken.
# Braucht test/steam-nachbau (siehe LIESMICH dort), ein gebautes Omnivapor und STEAMUI. Dauert etwa eine Minute.
set -eu
cd "$(dirname "$0")"; hier="$PWD"; R="$(cd ../../.. && pwd)"
export H="${H:-/tmp/h}"; T="$(mktemp -d)"; mkdir -p "$H/cfg" "$H/steam/millennium/plugins"; ln -sfn "$STEAMUI" "$H/steam/steamui"
cp -r "$R/test/steam-nachbau" "$T/lab"; cat stub.js >> "$T/lab/stub.js"; sed -i "s#^R=.*#R='$R'#" "$T/lab/omnivapor.sh"
P="$H/steam/millennium/plugins/launcher"; rm -rf "$P" "$H/cfg/plugin-daten"; cp -r .. "$P"; cp spiele.json "$T/spiele.json"
# Statt PowerShell und Internet antworten feste Dateien.
python3 - "$P/backend/main.lua" "$T/spiele.json" <<'PY'
import re, sys
p, games = sys.argv[1:]
s = open(p).read()
s = re.sub(r'local out, code = utils\.exec\(.*\)\n', lambda _: f'local out, code = utils.exec("cat {games}")\n', s, count=1)
s = s.replace("local function get(url)", 'local function get(url)\n  if url:find("storesearch") then return \'{"items":[]}\' end\n  if url:find("GetItems") then return \'{"response":{"store_items":[{"assets":{"asset_url_format":"a/${FILENAME}","library_capsule":"t.jpg","library_hero":"h.jpg","header":"w.jpg"}}]}}\' end\n  if url:find("steamstatic") then return "BILD" end\n  if url:find("ajaxget") then return \'{"events":[{"gid":"7","event_name":"Neue Season","jsondata":"{}","announcement_body":{"posttime":1797353603,"clanid":"1","body":"[b]Es geht los[/b]"}}]}\' end\n  if url:find("leagueoflegends") then return "" end', 1)
open(p, "w").write(s)
PY
cd "$T/lab"; node lab.mjs & lab=$!
# Das erste Signal bittet den Browser zu schließen, das zweite beendet auch, wenn er hängt.
trap 'kill $lab || true; sleep 2; kill $lab 2>/dev/null || true; pkill -f "omnivapor --hinter" || true; rm -rf "$T"' EXIT
b() { node befehl.cjs "$@"; }
gleich() { [ "$2" = "$3" ] && echo "ok    $1" || { echo "FALSCH $1: $2 statt $3"; exit 1; }; }
warte() { for _ in $(seq 60); do [ "$(b ev "$1")" = "$2" ] && return; sleep .5; done; gleich "$1" "$(b ev "$1")" "$2"; }
namen='Object.values(__S).map(s=>s.name).sort().join()'
sleep 2; b up >/dev/null; bash omnivapor.sh 120 launcher >/dev/null
warte 'Object.values(__S).filter(s=>s.art[3]).length' 5
gleich hinzugefügt "$(b ev "$namen")" "Anno 1800,Diablo IV,Escape from Tarkov,League of Legends,Rocket League®"
gleich Sammlung "$(b ev 'collectionStore.GetUserCollectionsByName("Andere Launcher").map(c=>c.allApps.length).join()')" 5
seite='(()=>{const l=document.querySelectorAll(".lp");return (document.body.innerText.includes("non-Steam game or mod")?"Hinweis ":"")+l.length+"|"+[...l].map(e=>e.innerText).join(" ").replace(/\s+/g," ")})()'
b click 'text=League of Legends' >/dev/null; sleep 1
b evw "$seite" | grep -q "^2|.*Riot Games.*Patchnotes.*Kluft der Beschwörer" && echo "ok    Spielseite ohne Steam" || { echo "FALSCH Spielseite: $(b evw "$seite")"; exit 1; }
b click 'text=Rocket League' >/dev/null; sleep 1
b evw "$seite" | grep -q "^2|.*Epic Games.*Shopseite.*Neue Season.*Es geht los" && echo "ok    Spielseite mit Steam-Daten" || { echo "FALSCH Spielseite: $(b evw "$seite")"; exit 1; }
b click 'text=Factorio' >/dev/null; sleep 1; gleich "fremde Seite unberührt" "$(b evw "$seite")" "0|"
sed 's/\$NAME/"launcher"/' "$R/src/panel.js" > "$T/panel.js"; sleep 1; b ev "@$T/panel.js" >/dev/null
b click 'label:has-text("Anno 1800")' >/dev/null; warte "$namen" "Diablo IV,Escape from Tarkov,League of Legends,Rocket League®"; echo "ok    abgewählt"
b ev '(()=>{const [id]=Object.entries(__S).find(e=>e[1].name=="Diablo IV");SteamClient.Apps.RemoveShortcut(+id)})()' >/dev/null
python3 - "$T/spiele.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
d["games"] = [g for g in d["games"] if g["launcher"] not in ("battlestate", "epic")]
d["away"] = ["epic:Sugar"]
json.dump(d, open(sys.argv[1], "w"))
PY
sleep 1; b click 'text=Neu suchen' >/dev/null; warte "$namen" "League of Legends,Rocket League®"; echo "ok    deinstalliert weg, fehlendes Laufwerk und Abgewähltes unverändert"
cp "$hier/spiele.json" "$T/spiele.json"; sleep 1; b click 'label:has-text("Anno 1800")' >/dev/null; sleep 3; b click 'text=Neu suchen' >/dev/null
warte "$namen" "Anno 1800,Escape from Tarkov,League of Legends,Rocket League®"; echo "ok    wieder da, Diablo IV bleibt gelöscht"
gleich "Sammlung danach" "$(b ev 'collectionStore.GetUserCollectionsByName("Andere Launcher").map(c=>c.visibleApps.map(a=>a.display_name).sort()).join()')" "Anno 1800,Escape from Tarkov,League of Legends,Rocket League®"
