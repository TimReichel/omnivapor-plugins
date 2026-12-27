-- Liest Beschreibungen aus den Achievement-Listen, die Steam auf dem PC ablegt. Dort stehen auch die der versteckten.
local json = require("json")
local utils = require("utils")
local fs = require("fs")
local millennium = require("millennium")

local OBJECT, TEXT, INT, FLOAT, UINT64, FINISH = 0, 1, 2, 3, 7, 8

-- Valves binäres KeyValues-Format.
local function parse(data, at)
  local out = {}
  while true do
    local kind = data:byte(at)
    if not kind then error("Datei endet zu früh") end
    if kind == FINISH then return out, at + 1 end
    local stop = data:find("\0", at + 1, true)
    if not stop then error("Datei endet zu früh") end
    local key = data:sub(at + 1, stop - 1)
    at = stop + 1
    if kind == OBJECT then
      out[key], at = parse(data, at)
    elseif kind == TEXT then
      stop = data:find("\0", at, true)
      if not stop then error("Datei endet zu früh") end
      out[key], at = data:sub(at, stop - 1), stop + 1
    elseif kind == INT then
      local a, b, c, d = data:byte(at, at + 3)
      out[key], at = a + b * 256 + c * 65536 + d * 16777216, at + 4
    elseif kind == FLOAT then
      at = at + 4
    elseif kind == UINT64 then
      at = at + 8
    else
      error("unbekannter Typ " .. kind)
    end
  end
end

local function translated(value, language)
  if type(value) ~= "table" then return value end
  local own = value[language]
  return own and own ~= "" and own or value.english
end

--- Beschreibung je Achievement, oder {} wenn Steam für das Spiel noch keine Liste geladen hat.
function Descriptions(appid, language)
  appid = tostring(appid)
  if not appid:match("^%d+$") then return "{}" end
  local file = fs.join(millennium.steam_path(), "appcache", "stats", "UserGameStatsSchema_" .. appid .. ".bin")
  if not fs.exists(file) then return "{}" end
  local data, err = utils.read_file(file)
  if not data then error(err) end
  local _, game = next((parse(data, 1)))
  local out = {}
  for _, stat in pairs(type(game) == "table" and type(game.stats) == "table" and game.stats or {}) do
    for _, bit in pairs(type(stat) == "table" and type(stat.bits) == "table" and stat.bits or {}) do
      local text = type(bit) == "table" and bit.name and type(bit.display) == "table" and translated(bit.display.desc, language)
      if text and text ~= "" then out[bit.name] = text end
    end
  end
  return next(out) and json.encode(out) or "{}"
end

return {
  on_load = function() millennium.ready() end,
}
