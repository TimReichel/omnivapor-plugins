-- Sucht die Spiele der anderen Launcher und holt Bilder aus dem Steam-Shop.
local json = require("json")
local utils = require("utils")
local fs = require("fs")
local http = require("http")
local logger = require("logger")
local millennium = require("millennium")

local here = utils.get_backend_path()

--- Das Ergebnis der Suche, dazu die Pfade für die Verknüpfungen.
function Games()
  -- cmd nimmt das äußere Paar Anführungszeichen weg.
  local out, code = utils.exec('"powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' .. fs.join(here, "suchen.ps1") .. '""')
  if not out or code ~= 0 then error("Suche fehlgeschlagen: " .. tostring(code)) end
  -- Das Ergebnis geht als Text durch: Leere Listen kämen aus Lua als leere Objekte zurück.
  return json.encode({
    found = utils.trim(out),
    starter = fs.join(here, "starten.js"),
    host = fs.join(utils.getenv("SystemRoot") or "C:\\Windows", "System32", "wscript.exe"),
  })
end

local function plain(name)
  name = name:gsub("®", ""):gsub("™", ""):gsub("©", "")
  return (name:lower():gsub("[%s%p]+", ""))
end

-- Nicht mehr im Shop zu finden, die Seite gibt es noch.
local known = { rocketleague = 252950 }

-- Spiele, die Steam nicht führt. Vom Aufmacher ihrer Webseite kommt auch das Titelbild.
-- logo: Der Name steht schon im Bild. figure: Hier (0 links, 1 rechts) steht eine Figur neben dem Logo.
local others = {
  leagueoflegends = {
    about = "Zwei Teams aus je fünf Spielern kämpfen auf der Kluft der Beschwörer. Jeder steuert einen Champion mit eigenen Fähigkeiten, gewonnen hat, wer den Nexus des Gegners zerstört.",
    developers = { "Riot Games" }, released = "2009", site = "https://www.leagueoflegends.com/de-de/", logo = true,
    links = { { "Webseite", "https://www.leagueoflegends.com/de-de/" }, { "Neuigkeiten und Patchnotes", "https://www.leagueoflegends.com/de-de/news/" } },
  },
  teamfighttactics = {
    about = "Rundenbasierter Auto-Battler im Universum von League of Legends. Acht Spieler stellen Teams aus Champions zusammen, die von selbst gegeneinander kämpfen, bis nur einer übrig ist.",
    developers = { "Riot Games" }, released = "2019", site = "https://teamfighttactics.leagueoflegends.com/de-de/", logo = true,
    links = { { "Webseite", "https://teamfighttactics.leagueoflegends.com/de-de/" }, { "Neuigkeiten und Patchnotes", "https://teamfighttactics.leagueoflegends.com/de-de/news/" } },
  },
  diabloiii = {
    about = "Action-Rollenspiel und Nachfolger von Diablo II. Allein oder zu viert ziehst du durch Sanktuario, sammelst immer bessere Beute und stellst dich dem Herrn des Schreckens.",
    developers = { "Blizzard Entertainment" }, released = "2012", site = "https://diablo3.blizzard.com/de-de/",
    links = { { "Webseite", "https://diablo3.blizzard.com/de-de/" }, { "Neuigkeiten", "https://news.blizzard.com/de-de/feed/diablo-3" } },
  },
  escapefromtarkovarena = {
    about = "Eigenständiger Ableger von Escape from Tarkov. Statt langer Beutezüge gibt es schnelle Gefechte zwischen Spielern in kleinen Arenen, mit denselben Waffen und demselben Schadensmodell.",
    developers = { "Battlestate Games" }, site = "https://arena.tarkov.com/", logo = true, figure = 0.79,
    links = { { "Webseite", "https://arena.tarkov.com/" } },
  },
}

local function get(url)
  local r, err = http.get(url, { timeout = 15, user_agent = "Mozilla/5.0 Omnivapor-Launcher" })
  if not r then error(err) end
  if r.status ~= 200 then error("Antwort " .. r.status) end
  return r.body
end

--- Nummer des Spiels mit genau diesem Namen im Steam-Shop, oder nil.
local ids = {}
local function appid(name)
  local want = plain(name)
  if others[want] then return end
  if known[want] or ids[want] then return known[want] or ids[want] end
  local found = json.decode(get("https://store.steampowered.com/api/storesearch/?l=english&cc=DE&term=" .. utils.url_encode(name)))
  for _, item in ipairs(found.items or {}) do
    if item.type == "app" and plain(item.name) == want then
      ids[want] = item.id
      return item.id
    end
  end
end

local function item(id, request)
  local ask = json.encode({ ids = { { appid = id } }, context = { language = "german", country_code = "DE" }, data_request = request })
  return (json.decode(get("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=" .. utils.url_encode(ask))).response.store_items or {})[1] or {}
end

local ASSETS = "https://shared.steamstatic.com/store_item_assets/"

--- Adressen der Bibliotheksbilder, oder "{}" wenn Steam das Spiel nicht führt.
function Pictures(name)
  local id = appid(name)
  local a = id and item(id, { include_assets = true }).assets
  if not a or not a.asset_url_format then return "{}" end
  local function url(file)
    return file and ASSETS .. a.asset_url_format:gsub("%${FILENAME}", function() return file end) or nil
  end
  return json.encode({ tall = url(a.library_capsule_2x or a.library_capsule), hero = url(a.library_hero), wide = url(a.header_2x or a.header) })
end

local function names(list)
  local out = {}
  for _, x in ipairs(list or {}) do out[#out + 1] = x.name end
  return out
end

-- Texte stehen in einer Liste nach Sprachen: 1 Englisch, 2 Deutsch.
local function localized(list)
  if type(list) ~= "table" then return end
  for _, i in ipairs({ 2, 1 }) do
    if type(list[i]) == "string" and list[i] ~= "" then return list[i] end
  end
end

local function news(id)
  local out = {}
  local found = json.decode(get("https://store.steampowered.com/events/ajaxgetpartnereventspageable/?clan_accountid=0&offset=0&count=4&l=german&appid=" .. id))
  for _, e in ipairs(found.events or {}) do
    local body = e.announcement_body or {}
    local ok, data = pcall(json.decode, e.jsondata or "{}")
    if not ok then data = {} end
    local picture = localized(data.localized_capsule_image) or localized(data.localized_title_image)
    local text = localized(data.localized_summary) or localized(data.localized_subtitle)
    if not text and type(body.body) == "string" then text = body.body:sub(1, 1500):gsub("%[img%].-%[/img%]", " "):gsub("%b[]", " "):gsub("{STEAM_CLAN_IMAGE}%S*", " ") end
    out[#out + 1] = {
      title = e.event_name,
      text = text and utils.trim(text:gsub("%s+", " ")) or nil,
      time = body.posttime or e.rtime32_start_time,
      picture = picture and body.clanid and ("https://clan.steamstatic.com/images/%s/%s"):format(tostring(body.clanid):match("^%d+"), picture) or nil,
      url = ("https://store.steampowered.com/news/app/%d/view/%s"):format(id, tostring(e.gid)),
    }
  end
  return out
end

-- Für alles andere: Wikipedia, wenn der Artikel genau so heißt und von einem Spiel handelt.
local function wikipedia(name)
  for _, w in ipairs({ { "de", "[Ss]piel" }, { "en", "game" } }) do
    local title = name:gsub("®", ""):gsub("™", ""):gsub(" ", "_")
    local ok, text = pcall(get, "https://" .. w[1] .. ".wikipedia.org/api/rest_v1/page/summary/" .. utils.url_encode(title))
    local page = ok and json.decode(text)
    if page and page.type == "standard" and plain(page.title) == plain(name) and (page.description or ""):find(w[2]) then
      return { about = page.extract, links = { { "Wikipedia", page.content_urls.desktop.page } } }
    end
  end
  return {}
end

--- Alles für die Spielseite. Fehlen nur die Neuigkeiten, kommt der Rest trotzdem.
function Details(name)
  local id = appid(name)
  if not id then return json.encode(others[plain(name)] or wikipedia(name)) end
  local g = item(id, { include_basic_info = true, include_reviews = true, include_release = true, include_screenshots = true, include_tag_count = 8 })
  local info, shots, tags = g.basic_info or {}, {}, {}
  for _, s in ipairs((g.screenshots or {}).all_ages_screenshots or {}) do shots[#shots + 1] = ASSETS .. s.filename end
  for _, t in ipairs(g.tags or {}) do tags[#tags + 1] = t.tagid end
  local review = (g.reviews or {}).summary_filtered or {}
  local ok, list = pcall(news, id)
  if not ok then logger:warn("Neuigkeiten zu " .. name .. ": " .. tostring(list)) end
  return json.encode({
    about = info.short_description,
    developers = names(info.developers),
    publishers = names(info.publishers),
    time = (g.release or {}).steam_release_date,
    review = review.review_score_label and { label = review.review_score_label, percent = review.percent_positive, count = review.review_count } or nil,
    shots = shots,
    tags = tags,
    news = ok and list or nil,
    links = {
      { "Shopseite", "https://store.steampowered.com/app/" .. id },
      { "Community-Hub", "https://steamcommunity.com/app/" .. id },
      { "Guides", "https://steamcommunity.com/app/" .. id .. "/guides/" },
    },
  })
end

--- Titelbild von der Webseite eines Spiels, das Steam nicht führt, als { data = Base64, logo, figure }.
function Cover(name)
  local game = others[plain(name)]
  if not game then return "{}" end
  local url = get(game.site):match('<meta[^>]-property="og:image"[^>]-content="(https://[^"]+)"')
  if not url then return "{}" end
  return json.encode({ data = utils.base64_encode(get((url:gsub("&amp;", "&")))), logo = game.logo, figure = game.figure })
end

--- Ein Bild als { data = Base64 }. Nur von Steams eigenem Bildserver.
-- Blanker Text käme im Browserteil mit Anführungszeichen an, deshalb überall JSON.
function Picture(url)
  if not utils.startswith(url, "https://shared.steamstatic.com/") then error("fremde Adresse") end
  return json.encode({ data = utils.base64_encode(get(url)) })
end

--- Eine Symboldatei als { data = Base64 }, für Spiele ohne Bilder bei Steam.
function Icon(path)
  if not path:lower():match("%.ico$") then return "{}" end
  local data = utils.read_file(path)
  return data and json.encode({ data = utils.base64_encode(data) }) or "{}"
end

return {
  on_load = function() millennium.ready() end,
}
