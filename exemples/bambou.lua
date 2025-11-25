-- Generated On Dofus-Map with Owl Scripts --
-- Nom : 
-- Zone : 
-- Type : 
-- Version : 1.0
-- Auteur : 

ELEMENTS_TO_GATHER = {108, 109,110,30, 112}


MAX_MONSTERS = 8
MIN_MONSTERS = 1

MAX_PODS = 90
chemin = 1 

function move()
	return {
		{ map = "162791424", changeMap = "usezaap:207619076" }, -- 0,0
		{ map = "207619076", changeMap = "goto:206307842", gather = true}, -- 20,-29
		{map = "20,-29", changeMap = "bottom", gather = true},
		{map = "20,-28", changeMap = "bottom", gather = true},
		{map = "20,-27", changeMap = "goto:206307332", gather = true},
		{map = "206307332", changeMap = "goto:204997891", gather = true},
		{map = "19,-26", changeMap = "bottom", gather = true},
		{map = "19,-25", changeMap = "left", gather = true},
		{map = "18,-25", changeMap = "bottom", gather = true},
		{map = "18,-24", changeMap = "bottom", gather = true},
		{map = "18,-23", changeMap = "bottom", gather = true},
		{map = "18,-22", changeMap = "right", gather = true},
		{map = "19,-22", changeMap = "top", gather = true},
		{map = "19,-23", changeMap = "top", gather = true},
		{map = "19,-24", changeMap = "right", gather = true},
		{map = "20,-24", changeMap = "bottom", gather = true},
		{map = "20,-23", changeMap = "bottom", gather = true},
		{map = "20,-22", changeMap = "right", gather = true},
		{map = "21,-22", changeMap = "right", gather = true},
		{map = "22,-22", changeMap = "right", gather = true},
		{map = "23,-22", changeMap = "top", gather = true},
		{map = "23,-23", changeMap = "left", gather = true},
		{map = "22,-23", changeMap = "left", gather = true},
		{map = "21,-23", changeMap = "top", gather = true},
		{map = "21,-24", changeMap = "top", gather = true},
		{map = "21,-25", changeMap = "left", gather = true},
		{map = "20,-26", changeMap = "right", gather = true},
		{map = "20,-25", changeMap = "top", gather = true},
		{map = "21,-26", changeMap = "top", gather = true},
		{map = "21,-27", changeMap = "right", gather = true},
		{map = "22,-27", changeMap = "right", gather = true},
		{map = "23,-27", changeMap = "top", gather = true},
		{map = "23,-28", changeMap = "top", gather = true},
		{map = "23,-29", changeMap = "right", gather = true},
		{map = "24,-29", changeMap = "right", gather = true},
		{map = "25,-29", changeMap = "bottom", gather = true},
		{map = "26,-28", changeMap = "top", gather = true},
		{map = "25,-28", changeMap = "right", gather = true},
		{map = "26,-29", changeMap = "right", gather = true},
		{map = "27,-29", changeMap = "top", gather = true},
		{map = "27,-30", changeMap = "left", gather = true},
		{map = "26,-30", changeMap = "left", gather = true},
		{map = "25,-30", changeMap = "left", gather = true},
		{map = "24,-30", changeMap = "top", gather = true},
		{map = "24,-31", changeMap = "right", gather = true},
		{map = "25,-31", custom = "aiguillage", gather = true},
		{map = "26,-31", custom = "aiguillage", gather = true},
		{map = "27,-31", custom = "aiguillage", gather = true},
		{map = "26,-32", changeMap = "left", gather = true},
		{map = "25,-32", changeMap = "top", gather = true},
		{map = "25,-33", changeMap = "top", gather = true},
		{map = "25,-34", changeMap = "left", gather = true},
		{map = "24,-34", changeMap = "bottom", gather = true},
		{map = "24,-33", changeMap = "left", gather = true},
		{map = "23,-33", changeMap = "top", gather = true},
		{map = "23,-34", changeMap = "left", gather = true},
		{map = "22,-34", changeMap = "top", gather = true},
		{map = "22,-35", changeMap = "left", gather = true},
		{map = "21,-35", changeMap = "top", gather = true},
		{map = "21,-37", changeMap = "left", gather = true},
		{map = "21,-36", changeMap = "top", gather = true},
		{map = "20,-37", changeMap = "bottom", gather = true},
		{map = "20,-36", changeMap = "left", gather = true},
		{map = "19,-36", changeMap = "bottom", gather = true},
		{map = "19,-35", changeMap = "bottom", gather = true},
		{map = "19,-34", changeMap = "right", gather = true},
		{map = "20,-34", changeMap = "right", gather = true},
		{map = "21,-34", changeMap = "bottom", gather = true},
		{map = "21,-33", changeMap = "left", gather = true},
		{map = "20,-33", changeMap = "left", gather = true},
		{map = "19,-33", changeMap = "bottom", gather = true},
		{map = "19,-32", changeMap = "right", gather = true},
		{map = "20,-32", changeMap = "bottom", gather = true},
		{map = "20,-31", changeMap = "bottom", gather = true},
		{map = "20,-30", changeMap = "left", gather = true},
		{map = "19,-30", changeMap = "bottom", gather = true},
		{map = "19,-29", changeMap = "right", gather = true},
	}
end

function aiguillage()
	if map_CurrentPos() == "25,-31" then
		chemin = 1
		map_ChangeMap("goto:205521924")
	elseif map_CurrentPos() == "26,-31" then
		if chemin == 1 then
			map_ChangeMap("goto:205522436")
		elseif chemin == 2 then
			map_ChangeMap("goto:205521923")
		end
	elseif map_CurrentPos() == "27,-31" then
		global_SendLogs("valeur de chemin"..chemin, "orange")
		chemin = 2
		map_ChangeMap("goto:205521924")
	end
end


function bank()
            return {
            --HavreSac--
            {map = "162791424", changeMap = "usezaap:207619076"},
            {map = "207619076", changeMap = "goto:207618052"},
            {map = "207618052", custom = "banquier"},
        }
end
		
function banquier()
	global_SendLogs("Je vais déposer en banque", "orange")
	inventory_OpenBags()
	global_Delay(1000)
	npc_Speak(-20000)
	global_Delay(1000)
	npc_Reply(53420)
	global_SendLogs("Je dépose tout", "orange")
	global_Delay(1000)
	storage_DropAll()
	global_Delay(1000)
	npc_Close()
	global_SendLogs("Je retourne sur ma route", "orange")
	chemin = 1

end