# Klickt das Backlog-Plugin einmal durch. Vorher lab.mjs starten, "befehl.cjs up" und "omnivapor.sh 600 backlog" ausführen.
cd "$(dirname "$0")";  I='.nXL8r1X8zLo- >> .bl-item >> nth=-1'
node befehl.cjs click 'text=Hollow Knight'; sleep .7; node befehl.cjs click "$I"; node befehl.cjs click '.bl-pop [data-state=dabei]'; node befehl.cjs click '.bl-pop textarea'; node befehl.cjs type 'Stadt der Tränen, Schlüssel fehlt noch'; node befehl.cjs key Escape
node befehl.cjs click 'text=Portal 2'; sleep .7; node befehl.cjs click "$I"; node befehl.cjs click '.bl-pop [data-state=durch]'
node befehl.cjs click 'text=ELDEN RING'; sleep .7;  node befehl.cjs click "$I"; node befehl.cjs click '.bl-pop [data-state=offen]'; node befehl.cjs click '.bl-pop >> text=Alle anzeigen'; sleep .4
cat "${H:-/tmp/h}/cfg/plugin-daten/backlog.json"
