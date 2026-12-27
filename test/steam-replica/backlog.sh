# Clicks through the Backlog plugin once. First start lab.mjs, then run "command.cjs up" and "omnivapor.sh 600 backlog".
cd "$(dirname "$0")";  I='.nXL8r1X8zLo- >> .bl-item >> nth=-1'
node command.cjs click 'text=Hollow Knight'; sleep .7; node command.cjs click "$I"; node command.cjs click '.bl-pop [data-state=playing]'; node command.cjs click '.bl-pop textarea'; node command.cjs type 'City of Tears, key still missing'; node command.cjs key Escape
node command.cjs click 'text=Portal 2'; sleep .7; node command.cjs click "$I"; node command.cjs click '.bl-pop [data-state=done]'
node command.cjs click 'text=ELDEN RING'; sleep .7;  node command.cjs click "$I"; node command.cjs click '.bl-pop [data-state=open]'; node command.cjs click ".bl-pop >> text=${ALL:-Show all}"; sleep .4
cat "${H:-/tmp/h}/cfg/plugin-data/backlog.json"
