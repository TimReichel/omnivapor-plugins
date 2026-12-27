-- Reads descriptions from the achievement lists that Steam stores on the PC. They include those of hidden achievements.
local json = require("json")
local utils = require("utils")
local fs = require("fs")
local omnivapor = require("omnivapor")

local OBJECT, TEXT, INT, FLOAT, UINT64, FINISH = 0, 1, 2, 3, 7, 8

-- Valve's binary KeyValues format.
local function parse(data, at)
  local out = {}
  while true do
    local kind = data:byte(at)
    if not kind then error("file ends too early") end
    if kind == FINISH then return out, at + 1 end
    local stop = data:find("\0", at + 1, true)
    if not stop then error("file ends too early") end
    local key = data:sub(at + 1, stop - 1)
    at = stop + 1
    if kind == OBJECT then
      out[key], at = parse(data, at)
    elseif kind == TEXT then
      stop = data:find("\0", at, true)
      if not stop then error("file ends too early") end
      out[key], at = data:sub(at, stop - 1), stop + 1
    elseif kind == INT then
      local a, b, c, d = data:byte(at, at + 3)
      out[key], at = a + b * 256 + c * 65536 + d * 16777216, at + 4
    elseif kind == FLOAT then
      at = at + 4
    elseif kind == UINT64 then
      at = at + 8
    else
      error("unknown type " .. kind)
    end
  end
end

local function translated(value, language)
  if type(value) ~= "table" then return value end
  local own = value[language]
  return own and own ~= "" and own or value.english
end

--- Description per achievement, or {} if Steam has not loaded a list for the game yet.
function Descriptions(appid, language)
  appid = tostring(appid)
  if not appid:match("^%d+$") then return "{}" end
  local file = fs.join(omnivapor.steam_path(), "appcache", "stats", "UserGameStatsSchema_" .. appid .. ".bin")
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
  on_load = function() omnivapor.ready() end,
}
