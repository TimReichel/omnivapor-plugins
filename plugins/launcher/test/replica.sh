#!/bin/bash
# Checks the plugin in the replica: updates, add, untick, delete in Steam, uninstall, tick again.
# Needs test/steam-replica (see the README there), a built Omnivapor and STEAMUI. Takes about a minute.
# LANGUAGE=german runs the same in German.
set -eu
cd "$(dirname "$0")"; here="$PWD"; R="$(cd ../../.. && pwd)"
export H="${H:-/tmp/h}"; T="$(mktemp -d)"; mkdir -p "$H/cfg/plugins" "$H/steam"; ln -sfn "$STEAMUI" "$H/steam/steamui"
cp -r "$R/test/steam-replica" "$T/lab"; cat stub.js >> "$T/lab/stub.js"; sed -i "s#^R=.*#R='$R'#" "$T/lab/omnivapor.sh"
P="$H/cfg/plugins/launcher"; rm -rf "$P" "$H/cfg/plugin-data"; cp -r .. "$P"; cp games.json "$T/games.json"
# Fixed files answer instead of PowerShell and the internet.
python3 - "$P/backend/main.lua" "$T/games.json" <<'PY'
import re, sys
p, games = sys.argv[1:]
s = open(p).read()
s = re.sub(r'local out, code = utils\.exec\(.*\)\n', lambda _: f'local out, code = utils.exec("cat {games}")\n', s, count=1)
s = s.replace("local function get(url)", 'local function get(url)\n  if url:find("storesearch") then return \'{"items":[]}\' end\n  if url:find("GetItems") then return \'{"response":{"store_items":[{"assets":{"asset_url_format":"a/${FILENAME}","library_capsule":"t.jpg","library_hero":"h.jpg","header":"w.jpg"}}]}}\' end\n  if url:find("version.battle.net", 1, true) then return "Region!STRING:0|BuildConfig!HEX:16|VersionsName!String:0\\n## seqn = 1\\nus|aa|3.1.1.72903\\neu|bb|3.3.1.74542\\n" end\n  if url:find("clientconfig") then return \'{"keystone.products.league_of_legends.patchlines.live":{"platforms":{"win":{"configurations":[{"id":"NA","patch_url":"https://x/2.manifest"},{"id":"EUW","patch_url":"https://x/1.manifest"}]}}}}\' end\n  if url:find("steamstatic") then return "PICTURE" end\n  if url:find("ajaxget") then return \'{"events":[{"gid":"7","event_name":"New season","event_type":12,"rtime32_start_time":1797353603,"jsondata":"{}","announcement_body":{"posttime":1797353603,"clanid":"1","body":"[b]Here we go[/b]"}}]}\' end\n  if url:find("leagueoflegends") then return "" end', 1)
open(p, "w").write(s)
PY
printf '#!/bin/sh\nprintf %%s "$1" > %s\n' "$T/opened" > "$T/explorer.exe"; chmod +x "$T/explorer.exe"; export PATH="$T:$PATH"
cd "$T/lab"; node lab.mjs & lab=$!
# The first signal asks the browser to close, the second one also ends it when it hangs.
trap 'kill $lab || true; sleep 2; kill $lab 2>/dev/null || true; pkill -f "omnivapor --backg" || true; rm -rf "$T"' EXIT
b() { node command.cjs "$@"; }
same() { [ "$2" = "$3" ] && echo "ok    $1" || { echo "WRONG $1: $2 instead of $3"; exit 1; }; }
expect() { for _ in $(seq 60); do [ "$(b ev "$1")" = "$2" ] && return; sleep .5; done; same "$1" "$(b ev "$1")" "$2"; }
if [ "${LANGUAGE:-english}" = german ]; then COLLECTION="Andere Launcher"; RIFT="Patchnotes.*Kluft der Beschwörer"; STORE=Shopseite; AGAIN="Neu suchen"; NEW="Update verfügbar"; OPEN="Battle.net öffnen"
else COLLECTION="Other launchers"; RIFT="patch notes.*Rift\|Rift.*patch notes"; STORE="Store page"; AGAIN="Search again"; NEW="Update available"; OPEN="Open Battle.net"; fi
names='Object.values(__S).map(s=>s.name).sort().join()'
sleep 2; b up >/dev/null; bash omnivapor.sh 120 launcher >/dev/null
expect 'Object.values(__S).filter(s=>s.art[3]).length' 5
same added "$(b ev "$names")" "Anno 1800,Diablo IV,Escape from Tarkov,League of Legends,Rocket League®"
same collection "$(b ev 'collectionStore.GetUserCollectionsByName("'"$COLLECTION"'").map(c=>c.allApps.length).join()')" 5
# Updates: Diablo IV is old, League is current, the others are estimates or unknown. One game of Steam's own waits as well.
b ev 'void(appStore.GetAppOverviewByAppID(427520).local_per_client_data.display_status=20)' >/dev/null
wexpect() { for _ in $(seq 40); do [ "$(b evw "$1")" = "$2" ] && return; sleep .5; done; same "$1" "$(b evw "$1")" "$2"; }
wexpect 'document.querySelector(".lu-open b")?.textContent' 2; echo "ok    number of updates"
b click .lu-open >/dev/null; sleep 1
same overview "$(b evw '[...document.querySelectorAll(".lu section")].map(s=>s.dataset.group+":"+[...s.querySelectorAll(".lu-name")].map(e=>e.textContent)).join(";")')" "update:Diablo IV,Factorio;likely:Rocket League®;unknown:Anno 1800,Escape from Tarkov;current:League of Legends"
b evw 'document.querySelector(".lu-row").innerText' | grep -q "3.1.1.72903 → 3.3.1.74542" && echo "ok    versions" || { echo "WRONG versions"; exit 1; }
[ -z "${SHOT:-}" ] || b shot "$SHOT-overview.png" >/dev/null
b click "text=$OPEN" >/dev/null; sleep 1; same "launcher opened" "$(cat "$T/opened")" 'C:\Battle.net\Battle.net.exe'
b key Escape >/dev/null; same closed "$(b evw 'document.querySelectorAll(".lu").length')" 0
b click 'text=Diablo IV' >/dev/null; sleep 1; b evw 'document.querySelector(".lp-new")?.innerText' | grep -q "$NEW" && echo "ok    update on the game page" || { echo "WRONG update on the game page"; exit 1; }
[ -z "${SHOT:-}" ] || b shot "$SHOT-game.png" >/dev/null
page='(()=>{const l=document.querySelectorAll(".lp");return (document.body.innerText.includes("non-Steam game or mod")?"notice ":"")+l.length+"|"+[...l].map(e=>e.innerText).join(" ").replace(/\s+/g," ")})()'
b click 'text=League of Legends' >/dev/null; sleep 1
b evw "$page" | grep -q "^2|.*Riot Games.*$RIFT" && echo "ok    game page without Steam" || { echo "WRONG game page: $(b evw "$page")"; exit 1; }
b click 'text=Rocket League' >/dev/null; sleep 1
b evw "$page" | grep -q "^2|.*Epic Games.*$STORE.*New season.*Here we go" && echo "ok    game page with data from Steam" || { echo "WRONG game page: $(b evw "$page")"; exit 1; }
b click 'text=Factorio' >/dev/null; sleep 1; same "other page untouched" "$(b evw "$page")" "0|"
sed 's/\$NAME/"launcher"/; s/\$BROKEN/"broken"/; s/\$CLOSE/"Close"/' "$R/../omnivapor/src/panel.js" > "$T/panel.js"; sleep 1; b ev "@$T/panel.js" >/dev/null
b click 'label:has-text("Anno 1800")' >/dev/null; expect "$names" "Diablo IV,Escape from Tarkov,League of Legends,Rocket League®"; echo "ok    unticked"
b ev '(()=>{const [id]=Object.entries(__S).find(e=>e[1].name=="Diablo IV");SteamClient.Apps.RemoveShortcut(+id)})()' >/dev/null
python3 - "$T/games.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
d["games"] = [g for g in d["games"] if g["launcher"] not in ("battlestate", "epic")]
d["away"] = ["epic:Sugar"]
json.dump(d, open(sys.argv[1], "w"))
PY
sleep 1; b click "text=$AGAIN" >/dev/null; expect "$names" "League of Legends,Rocket League®"; echo "ok    uninstalled ones gone, missing drive and unticked ones unchanged"
cp "$here/games.json" "$T/games.json"; sleep 1; b click 'label:has-text("Anno 1800")' >/dev/null; sleep 3; b click "text=$AGAIN" >/dev/null
expect "$names" "Anno 1800,Escape from Tarkov,League of Legends,Rocket League®"; echo "ok    back again, Diablo IV stays deleted"
same "collection afterwards" "$(b ev 'collectionStore.GetUserCollectionsByName("'"$COLLECTION"'").map(c=>c.visibleApps.map(a=>a.display_name).sort()).join()')" "Anno 1800,Escape from Tarkov,League of Legends,Rocket League®"
