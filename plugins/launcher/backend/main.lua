-- Finds the games of the other launchers and gets pictures from the Steam store.
local json = require("json")
local utils = require("utils")
local fs = require("fs")
local http = require("http")
local logger = require("logger")
local omnivapor = require("omnivapor")

local here = utils.get_backend_path()

-- Programs of the launchers from the last search, for Open.
local programs = {}

local function search()
  -- cmd removes the outer pair of quotes.
  local out, code = utils.exec('"powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' .. fs.join(here, "search.ps1") .. '""')
  if not out or code ~= 0 then error("search failed: " .. tostring(code)) end
  local text = utils.trim(out)
  local result = json.decode(text)
  programs = result.programs or {}
  return text, result
end

--- The result of the search, plus the paths for the shortcuts.
function Games()
  -- The result is passed on as text: empty lists would come back from Lua as empty objects.
  return json.encode({
    found = (search()),
    starter = fs.join(here, "start.js"),
    host = fs.join(utils.getenv("SystemRoot") or "C:\\Windows", "System32", "wscript.exe"),
  })
end

local function plain(name)
  name = name:gsub("®", ""):gsub("™", ""):gsub("©", "")
  return (name:lower():gsub("[%s%p]+", ""))
end

-- No longer found in the store, but the page still exists.
local known = { rocketleague = 252950 }

-- Games Steam does not have. The cover also comes from the main image of their website.
-- logo: the name is already in the picture. figure: here (0 left, 1 right) a figure stands next to the logo.
-- Addresses contain %s where the language goes. The names of links are translated in dist/index.js.
local others = {
  leagueoflegends = {
    english = "Two teams of five players each fight on Summoner's Rift. Everyone controls a champion with abilities of their own, and whoever destroys the enemy Nexus wins.",
    german = "Zwei Teams aus je fünf Spielern kämpfen auf der Kluft der Beschwörer. Jeder steuert einen Champion mit eigenen Fähigkeiten, gewonnen hat, wer den Nexus des Gegners zerstört.",
    developers = { "Riot Games" }, released = "2009", site = "https://www.leagueoflegends.com/%s/", logo = true,
    news = { "News and patch notes", "https://www.leagueoflegends.com/%s/news/" },
  },
  teamfighttactics = {
    english = "Round-based auto battler in the universe of League of Legends. Eight players put together teams of champions that fight each other on their own until only one is left.",
    german = "Rundenbasierter Auto-Battler im Universum von League of Legends. Acht Spieler stellen Teams aus Champions zusammen, die von selbst gegeneinander kämpfen, bis nur einer übrig ist.",
    developers = { "Riot Games" }, released = "2019", site = "https://teamfighttactics.leagueoflegends.com/%s/", logo = true,
    news = { "News and patch notes", "https://teamfighttactics.leagueoflegends.com/%s/news/" },
  },
  diabloiii = {
    english = "Action role-playing game and successor to Diablo II. Alone or with up to three others, you travel through Sanctuary, collect ever better loot and face the Lord of Terror.",
    german = "Action-Rollenspiel und Nachfolger von Diablo II. Allein oder zu viert ziehst du durch Sanktuario, sammelst immer bessere Beute und stellst dich dem Herrn des Schreckens.",
    developers = { "Blizzard Entertainment" }, released = "2012", site = "https://diablo3.blizzard.com/%s/",
    news = { "News", "https://news.blizzard.com/%s/feed/diablo-3" },
  },
  escapefromtarkovarena = {
    english = "Standalone spin-off of Escape from Tarkov. Instead of long raids there are quick fights between players in small arenas, with the same weapons and the same damage model.",
    german = "Eigenständiger Ableger von Escape from Tarkov. Statt langer Beutezüge gibt es schnelle Gefechte zwischen Spielern in kleinen Arenen, mit denselben Waffen und demselben Schadensmodell.",
    developers = { "Battlestate Games" }, site = "https://arena.tarkov.com/", logo = true, figure = 0.79,
  },
}

local function localized_url(url, language)
  return (url:gsub("%%s", language == "german" and "de-de" or "en-us"))
end

local function other(name, language)
  local game = others[plain(name)]
  if not game then return end
  local links = { { "Website", localized_url(game.site, language) } }
  if game.news then links[2] = { game.news[1], localized_url(game.news[2], language) } end
  return { about = game[language] or game.english, developers = game.developers, released = game.released, links = links }
end

local function get(url)
  local r, err = http.get(url, { timeout = 15, user_agent = "Mozilla/5.0 Omnivapor-Launcher" })
  if not r then error(err) end
  if r.status ~= 200 then error("status " .. r.status) end
  return r.body
end

--- Number of the game with exactly this name in the Steam store, or nil.
local ids = {}
local function appid(name)
  local want = plain(name)
  if others[want] then return end
  if known[want] or ids[want] then return known[want] or ids[want] end
  local found = json.decode(get("https://store.steampowered.com/api/storesearch/?l=english&cc=US&term=" .. utils.url_encode(name)))
  for _, item in ipairs(found.items or {}) do
    if item.type == "app" and plain(item.name) == want then
      ids[want] = item.id
      return item.id
    end
  end
end

local function item(id, request, language)
  local ask = json.encode({ ids = { { appid = id } }, context = { language = language or "english", country_code = language == "german" and "DE" or "US" }, data_request = request })
  return (json.decode(get("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=" .. utils.url_encode(ask))).response.store_items or {})[1] or {}
end

local ASSETS = "https://shared.steamstatic.com/store_item_assets/"

--- Addresses of the library pictures, or "{}" if Steam does not have the game.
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

-- Texts are in a list by language: 1 English, 2 German.
local function localized(list, language)
  if type(list) ~= "table" then return end
  for _, i in ipairs(language == "german" and { 2, 1 } or { 1 }) do
    if type(list[i]) == "string" and list[i] ~= "" then return list[i] end
  end
end

local function news(id, language)
  local out = {}
  local found = json.decode(get("https://store.steampowered.com/events/ajaxgetpartnereventspageable/?clan_accountid=0&offset=0&count=4&l=" .. language .. "&appid=" .. id))
  for _, e in ipairs(found.events or {}) do
    local body = e.announcement_body or {}
    local ok, data = pcall(json.decode, e.jsondata or "{}")
    if not ok then data = {} end
    local picture = localized(data.localized_capsule_image, language) or localized(data.localized_title_image, language)
    local text = localized(data.localized_summary, language) or localized(data.localized_subtitle, language)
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

-- For everything else: Wikipedia, if the article has exactly this name and is about a game.
local function wikipedia(name, language)
  local german, english = { "de", "[Ss]piel" }, { "en", "game" }
  for _, w in ipairs(language == "german" and { german, english } or { english }) do
    local title = name:gsub("®", ""):gsub("™", ""):gsub(" ", "_")
    local ok, text = pcall(get, "https://" .. w[1] .. ".wikipedia.org/api/rest_v1/page/summary/" .. utils.url_encode(title))
    local page = ok and json.decode(text)
    if page and page.type == "standard" and plain(page.title) == plain(name) and (page.description or ""):find(w[2]) then
      return { about = page.extract, links = { { "Wikipedia", page.content_urls.desktop.page } } }
    end
  end
  return {}
end

--- Everything for the game page. If only the news are missing, the rest still comes.
function Details(language, name)
  local id = appid(name)
  if not id then return json.encode(other(name, language) or wikipedia(name, language)) end
  local g = item(id, { include_basic_info = true, include_reviews = true, include_release = true, include_screenshots = true, include_tag_count = 8 }, language)
  local info, shots, tags = g.basic_info or {}, {}, {}
  for _, s in ipairs((g.screenshots or {}).all_ages_screenshots or {}) do shots[#shots + 1] = ASSETS .. s.filename end
  for _, t in ipairs(g.tags or {}) do tags[#tags + 1] = t.tagid end
  local review = (g.reviews or {}).summary_filtered or {}
  local ok, list = pcall(news, id, language)
  if not ok then logger:warn("News about " .. name .. ": " .. tostring(list)) end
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
      { "Store page", "https://store.steampowered.com/app/" .. id },
      { "Community hub", "https://steamcommunity.com/app/" .. id },
      { "Guides", "https://steamcommunity.com/app/" .. id .. "/guides/" },
    },
  })
end

-- Updates. Every check returns { state, from, to, at, by }:
-- state is "update", "current", or for estimates "likely" and "likelycurrent". Without a result, nothing is returned.

local function battlenet(have)
  local region = have.region or "us"
  local versions = get("https://us.version.battle.net/v2/products/" .. utils.url_encode(have.product) .. "/versions")
  local columns, at = {}, 0
  for name in versions:match("^[^\r\n]+"):gmatch("[^|]+") do
    at = at + 1
    columns[name:match("^[^!]+")] = at
  end
  for line in versions:gmatch("[^\r\n]+") do
    local row = {}
    for value in (line .. "|"):gmatch("([^|]*)|") do row[#row + 1] = value end
    if row[columns.Region] == region then
      local current = row[columns.BuildConfig] == have.build
      return { state = current and "current" or "update", from = have.version, to = row[columns.VersionsName] }
    end
  end
end

local function has(list, value)
  for _, x in ipairs(list or {}) do if x == value then return true end end
end

local function short(version) return version and version:match("%d+%.[%d.]*%d") end

local function riot(have)
  local id = "keystone.products." .. have.product .. ".patchlines"
  local config = json.decode(get("https://clientconfig.rpg.riotgames.com/api/v1/config/public?namespace=" .. id))[id .. "." .. have.line]
  for _, c in ipairs(config.platforms.win.configurations) do
    if c.id == have.region or has((c.region_data or {}).available_regions, have.region) then
      if (c.patch_url or "") ~= "" then return { state = c.patch_url == have.build and "current" or "update" } end
      for _, a in ipairs(c.patch_artifacts or {}) do
        local s = a.patchsieve
        if s then
          local url = "https://sieve.services.riotcdn.net/api/v1/products/" .. s.product .. "/version-sets/" .. s.version_set .. "?q%5Bartifact_type_id%5D=" .. s.parameters.artifact_type_id .. "&q%5Bplatform%5D=" .. s.parameters.platform
          local newest, mine
          -- Not sorted. The newest one is also the one the Riot client downloads.
          for _, r in ipairs(json.decode(get(url)).releases) do
            if not newest or r.release.created_at > newest.release.created_at then newest = r end
            if r.download.url == have.build then mine = r end
          end
          if not newest then return end
          return { state = newest == mine and "current" or "update", from = mine and short(mine.compat_version.id), to = short(newest.compat_version.id) }
        end
      end
    end
  end
end

local function battlestate(have)
  if not have.latest or not have.version then return end
  return { state = have.version == have.latest and "current" or "update", from = have.version, to = have.latest, at = have.at, by = "launcher" }
end

-- Epic and Ubisoft only tell their own launchers about new versions. If the game is on Steam too, its patch notes
-- there show whether something new came out since the files here were last changed.
local PATCH = { [12] = true, [13] = true, [14] = true } -- small, normal and large update
local function estimate(have, name)
  local id = have.changed and appid(name)
  if not id then return end
  local newest = 0
  for _, e in ipairs(json.decode(get("https://store.steampowered.com/events/ajaxgetpartnereventspageable/?clan_accountid=0&offset=0&count=100&l=english&appid=" .. id)).events or {}) do
    if PATCH[e.event_type] then newest = math.max(newest, e.rtime32_start_time or 0) end
  end
  if newest == 0 then return end
  -- Patch notes and files rarely appear in the same minute.
  return { state = newest > have.changed + 86400 and "likely" or "likelycurrent", from = have.changed, to = newest, by = "steam" }
end

local checks = { battlenet = battlenet, riot = riot, battlestate = battlestate, epic = estimate, ubisoft = estimate }

--- Whether the installed games are up to date, as { games = { { key, name, launcher, state, ... } } }.
function Updates()
  local _, found = search()
  local out = {}
  for _, g in ipairs(found.games or {}) do
    local result
    if checks[g.launcher] and type(g.have) == "table" then
      local ok, value = pcall(checks[g.launcher], g.have, g.name)
      if ok then result = value
      else
        logger:warn("Update check for " .. g.name .. ": " .. tostring(value))
        result = { state = "failed" }
      end
    end
    result = result or { state = "unknown" }
    result.key, result.name, result.launcher = g.key, g.name, g.launcher
    out[#out + 1] = result
  end
  return json.encode({ games = out })
end

--- Opens a launcher through Windows Explorer, so that it does not belong to Steam.
function Open(launcher)
  local program = programs[launcher]
  if not program then return "{}" end
  utils.exec('explorer.exe "' .. program .. '"')
  return json.encode({ ok = true })
end

--- Cover from the website of a game that Steam does not have, as { data = Base64, logo, figure }.
function Cover(language, name)
  local game = others[plain(name)]
  if not game then return "{}" end
  local url = get(localized_url(game.site, language)):match('<meta[^>]-property="og:image"[^>]-content="(https://[^"]+)"')
  if not url then return "{}" end
  return json.encode({ data = utils.base64_encode(get((url:gsub("&amp;", "&")))), logo = game.logo, figure = game.figure })
end

--- A picture as { data = Base64 }. Only from Steam's own image server.
-- Plain text would arrive with quotes in the browser part, hence JSON everywhere.
function Picture(url)
  if not utils.startswith(url, "https://shared.steamstatic.com/") then error("address not allowed") end
  return json.encode({ data = utils.base64_encode(get(url)) })
end

--- An icon file as { data = Base64 }, for games without pictures at Steam.
function Icon(path)
  if not path:lower():match("%.ico$") then return "{}" end
  local data = utils.read_file(path)
  return data and json.encode({ data = utils.base64_encode(data) }) or "{}"
end

return {
  on_load = function() omnivapor.ready() end,
}
