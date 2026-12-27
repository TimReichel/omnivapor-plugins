// Started by Steam through wscript.exe: opens the game through its launcher and stays as long as the game runs.
// That way Steam shows "running" and counts the play time. The game is opened through Windows Explorer, so that the
// launcher does not belong to Steam. Otherwise Steam's overlay would hook into it and into games with anti-cheat.
// Arguments: target (address or program), its arguments (' instead of "), game folder, minutes until giving up.
var arg = WScript.Arguments;
var target = arg(0), extra = arg(1).replace(/'/g, '"'), folder = arg(2).toLowerCase() + "\\", minutes = Number(arg(3));
var shell = new ActiveXObject("WScript.Shell");

var web = /^[a-z0-9.]+:\/\//i.test(target);
var link = shell.CreateShortcut(shell.ExpandEnvironmentStrings("%TEMP%") + "\\omnivapor-launcher" + (web ? ".url" : ".lnk"));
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
// Between the starter and the game there may be a moment with nothing running, so only stop after three empty looks.
var seen = false, empty = 0, end = new Date().getTime() + minutes * 60000;
while (seen ? empty < 3 : new Date().getTime() < end) {
  if (running()) {
    seen = true;
    empty = 0;
  } else empty++;
  WScript.Sleep(5000);
}
