// Wird von Steam über wscript.exe gestartet: öffnet das Spiel über seinen Launcher und bleibt, solange es läuft.
// So zeigt Steam „läuft“ an und zählt die Spielzeit. Geöffnet wird über den Windows-Explorer, damit der Launcher nicht
// zu Steam gehört. Sonst hinge sich Steams Overlay in ihn und in Spiele mit Anti-Cheat.
// Argumente: Ziel (Adresse oder Programm), dessen Argumente (' statt "), Spielordner, Minuten bis zum Aufgeben.
var arg = WScript.Arguments;
var target = arg(0), extra = arg(1).replace(/'/g, '"'), folder = arg(2).toLowerCase() + "\\", minutes = Number(arg(3));
var shell = new ActiveXObject("WScript.Shell");

var web = /^[a-z0-9.]+:\/\//i.test(target);
var link = shell.CreateShortcut(shell.ExpandEnvironmentStrings("%TEMP%") + "\\sidecar-launcher" + (web ? ".url" : ".lnk"));
link.TargetPath = target;
if (!web) {
  link.Arguments = extra;
  link.WorkingDirectory = target.replace(/\\[^\\]*$/, "");
}
link.Save();
shell.Run('explorer.exe "' + link.FullName + '"', 1, false);

var wmi = GetObject("winmgmts:\\\\.\\root\\cimv2");
function running() {
  var all = new Enumerator(wmi.ExecQuery("SELECT ExecutablePath FROM Win32_Process WHERE ExecutablePath IS NOT NULL"));
  for (; !all.atEnd(); all.moveNext()) {
    if (all.item().ExecutablePath.toLowerCase().indexOf(folder) === 0) return true;
  }
  return false;
}
// Zwischen Startprogramm und Spiel kann kurz nichts laufen, deshalb erst nach drei leeren Blicken aufhören.
var seen = false, empty = 0, end = new Date().getTime() + minutes * 60000;
while (seen ? empty < 3 : new Date().getTime() < end) {
  if (running()) {
    seen = true;
    empty = 0;
  } else empty++;
  WScript.Sleep(5000);
}
