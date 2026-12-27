# Omnivapor gegen den Nachbau starten: omnivapor.sh <Sekunden> <plugin...>   THEME=<Ordnername> schaltet ein Theme ein.
# H enthält steam/ (Link steamui, millennium/plugins) und cfg/ (Einstellungen, themes/).
R="$(cd "$(dirname "$0")/../.." && pwd)"; H="${H:-/tmp/h}"
O="${OMNIVAPOR:-$R/../omnivapor/target/release/omnivapor}"
cd "$H"; pkill -f 'omnivapor --hinter'; sleep .3; rm -f cfg/status.json; S=$1; shift
python3 -c "import json,sys,os;t=os.environ.get('THEME','');json.dump({'theme':t,'enabled':bool(t),'scripts':False,'plugins':sys.argv[1:]},open('cfg/config.json','w'))" "$@"
(setsid timeout $S "$O" --hintergrund --headless $S --steam-dir $H/steam --config-dir $H/cfg > sc.log 2>&1 &)
for i in $(seq 30); do sleep .5; grep -q "ist geladen" cfg/status.json 2>/dev/null && break; done; cat cfg/status.json
