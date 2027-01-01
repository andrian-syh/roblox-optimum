--!strict
-- Finds the faults in a build of parts that a screenshot hides. It changes nothing in the place.
-- studio-checks.mjs fills in the container and runs this in the Edit datamodel.

local CONTAINER = "Workspace"

type Box = {
	part: BasePart, shape: string, center: Vector3, axes: { Vector3 }, half: { number },
	low: Vector3, high: Vector3, own: boolean, standing: boolean, ground: number, leader: Box?,
}
type Flicker = { key: string, area: number, where: Vector3 }
type Face = { points: { Vector3 }, normal: Vector3 }

local GAP = 0.11 -- studs that nobody sees between two parts
local NEAR = 3 -- a larger gap is often meant
local NEAR_FLOATING = 1 -- the same next to something that floats itself, as the platforms of an obby do
local PLANE = 0.002
local SHOWN = 8

local function newBox(part: BasePart, own: boolean): Box
	local frame, size = part.CFrame, part.Size / 2
	local axes = { frame.RightVector, frame.UpVector, frame.LookVector }
	local half = { size.X, size.Y, size.Z }
	local reach = Vector3.zero
	for index, axis in axes do
		reach += axis:Abs() * half[index]
	end
	local shape = if part:IsA("Part") then part.Shape.Name elseif part:IsA("WedgePart") then "Wedge" else "Other"
	return {
		part = part, shape = shape, center = frame.Position, axes = axes, half = half,
		low = frame.Position - reach, high = frame.Position + reach, own = own, standing = false, ground = -math.huge,
	}
end

-- How far a part extends from its middle in one direction.
local function extent(box: Box, unit: Vector3): number
	local x, y, z = box.half[1], box.half[2], box.half[3]
	local along = math.abs(box.axes[1]:Dot(unit))
	if box.shape == "Ball" then
		return math.min(x, y, z)
	elseif box.shape == "Cylinder" then
		return along * x + math.sqrt(math.max(0, 1 - along * along)) * math.min(y, z)
	end
	return along * x + math.abs(box.axes[2]:Dot(unit)) * y + math.abs(box.axes[3]:Dot(unit)) * z
end

local function nearestIn(box: Box, point: Vector3): Vector3
	local nearest = box.center
	for index, axis in box.axes do
		nearest += axis * math.clamp((point - box.center):Dot(axis), -box.half[index], box.half[index])
	end
	return nearest
end

local function separation(a: Box, b: Box): number
	local between, widest = b.center - a.center, -math.huge
	local function try(axis: Vector3)
		if axis.Magnitude < 0.01 then
			return
		end
		local unit = axis.Unit
		widest = math.max(widest, math.abs(between:Dot(unit)) - extent(a, unit) - extent(b, unit))
	end
	for _, pair in { { a, b }, { b, a } } do
		local one, other = pair[1], pair[2]
		if one.shape == "Ball" or one.shape == "Cylinder" then
			local way = nearestIn(other, one.center) - one.center
			try(way)
			try(way - one.axes[1] * way:Dot(one.axes[1]))
		end
	end
	local here, there = a.center, b.center
	for _ = 1, 4 do
		there = nearestIn(b, here)
		here = nearestIn(a, there)
	end
	try(there - here)
	for i = 1, 3 do
		try(a.axes[i])
		try(b.axes[i])
		for j = 1, 3 do
			try(a.axes[i]:Cross(b.axes[j]))
		end
	end
	return widest
end

local function contains(box: Box, point: Vector3): boolean
	local spot = box.part.CFrame:PointToObjectSpace(point)
	local x, y, z = box.half[1], box.half[2], box.half[3]
	if math.abs(spot.X) > x or math.abs(spot.Y) > y or math.abs(spot.Z) > z then
		return false
	elseif box.shape == "Wedge" then
		return spot.Y / y <= spot.Z / z
	elseif box.shape == "Cylinder" then
		return math.sqrt(spot.Y ^ 2 + spot.Z ^ 2) <= math.min(y, z)
	elseif box.shape == "Ball" then
		return spot.Magnitude <= math.min(x, y, z)
	end
	return true
end

local function facesOf(box: Box): { Face }
	local outlines: { { Vector3 } } = {}
	if box.shape == "Cylinder" then
		local radius = math.min(box.half[2], box.half[3])
		for side = -1, 1, 2 do
			local ring = {}
			for step = 1, 16 do
				local turn = step * math.pi / 8
				table.insert(ring, Vector3.new(side, math.cos(turn) * radius / box.half[2], math.sin(turn) * radius / box.half[3]))
			end
			table.insert(outlines, ring)
		end
	elseif box.shape == "Block" or box.shape == "Wedge" then
		for side = -1, 1, 2 do
			if box.shape == "Block" then
				table.insert(outlines, { Vector3.new(side, -1, -1), Vector3.new(side, -1, 1), Vector3.new(side, 1, 1), Vector3.new(side, 1, -1) })
			else
				table.insert(outlines, { Vector3.new(side, -1, -1), Vector3.new(side, -1, 1), Vector3.new(side, 1, 1) })
			end
			if box.shape == "Block" or side == -1 then
				table.insert(outlines, { Vector3.new(-1, side, -1), Vector3.new(1, side, -1), Vector3.new(1, side, 1), Vector3.new(-1, side, 1) })
			end
			if box.shape == "Block" or side == 1 then
				table.insert(outlines, { Vector3.new(-1, -1, side), Vector3.new(1, -1, side), Vector3.new(1, 1, side), Vector3.new(-1, 1, side) })
			end
		end
		if box.shape == "Wedge" then
			table.insert(outlines, { Vector3.new(-1, -1, -1), Vector3.new(1, -1, -1), Vector3.new(1, 1, 1), Vector3.new(-1, 1, 1) })
		end
	end
	local size = Vector3.new(box.half[1], box.half[2], box.half[3])
	local inside = box.part.CFrame * (if box.shape == "Wedge" then size * Vector3.new(0, -0.3, 0.3) else Vector3.zero)
	local faces = {}
	for _, outline in outlines do
		local points = {}
		for _, corner in outline do
			table.insert(points, box.part.CFrame * (corner * size))
		end
		local normal = (points[2] - points[1]):Cross(points[3] - points[1]).Unit
		table.insert(faces, { points = points, normal = if normal:Dot(points[1] - inside) < 0 then -normal else normal })
	end
	return faces
end

-- Cuts one outline with the edges of the other and returns the shared area and its middle.
local function sharedArea(one: Face, other: Face): (number, Vector3)
	local points: { Vector3 }, middle = one.points, Vector3.zero
	for _, point in other.points do
		middle += point / #other.points
	end
	for index, from in other.points do
		local edge = other.points[index % #other.points + 1] - from
		local inward = one.normal:Cross(edge)
		inward = if inward:Dot(middle - from) < 0 then -inward else inward
		local kept: { Vector3 } = {}
		for i, point in points do
			local following = points[i % #points + 1]
			local a, b = inward:Dot(point - from), inward:Dot(following - from)
			if a >= 0 then
				table.insert(kept, point)
			end
			if a * b < 0 then
				table.insert(kept, point:Lerp(following, a / (a - b)))
			end
		end
		points = kept
		if #points < 3 then
			return 0, middle
		end
	end
	local area, center = Vector3.zero, Vector3.zero
	for index, point in points do
		center += point / #points
		if index > 1 and index < #points then
			area += (point - points[1]):Cross(points[index + 1] - points[1])
		end
	end
	return area.Magnitude / 2, center
end

local function looksSame(a: BasePart, b: BasePart): boolean
	local apart = Vector3.new(a.Color.R - b.Color.R, a.Color.G - b.Color.G, a.Color.B - b.Color.B)
	return apart.Magnitude < 0.03 and a.Material == b.Material and a.MaterialVariant == b.MaterialVariant and a.Transparency == b.Transparency
end

-- Characters are held together and moved by the engine, so none of the faults apply to their parts.
local function isCharacter(part: BasePart): boolean
	local model = part:FindFirstAncestorWhichIsA("Model")
	return model ~= nil and model:FindFirstChildWhichIsA("Humanoid") ~= nil
end

local function leaderOf(box: Box): Box
	while box.leader do
		box = box.leader
	end
	return box
end

local function checkBuild(target: Instance): string
	local boxes: { Box }, findings: { string } = {}, {}
	local loose, lost, plain, shadows, count, started = {}, {}, 0, 0, 0, os.clock()
	local function rest()
		if os.clock() - started > 0.1 then
			task.wait()
			started = os.clock()
		end
	end
	local function nameOf(item: Instance): string
		local path = item:GetFullName()
		return if target ~= workspace and item:IsDescendantOf(target) then string.sub(path, #target:GetFullName() + 2) else path
	end
	local function report(heading: string, lines: { string })
		if #lines > 0 then
			local more = if #lines > SHOWN then `\n  - and {#lines - SHOWN} more` else ""
			table.insert(findings, `{heading} ({#lines}):\n  - {table.concat(lines, "\n  - ", 1, math.min(#lines, SHOWN))}{more}`)
		end
	end

	local onTerrain = RaycastParams.new()
	onTerrain.FilterType = Enum.RaycastFilterType.Include
	onTerrain.FilterDescendantsInstances = { workspace.Terrain }
	-- Looks under the middle and the corners, because a wide floor rests on a slope at one end only. The second ray starts
	-- higher and finds the surface above a part that lies in the ground.
	local function terrainUnder(box: Box): number?
		local surface: number? = nil
		for _, corner in { Vector3.zero, Vector3.new(1, 0, 1), Vector3.new(1, 0, -1), Vector3.new(-1, 0, 1), Vector3.new(-1, 0, -1) } do
			local spot = box.part.CFrame * (corner * box.part.Size * 0.45)
			for _, lift in { 0.05, 20 } do
				local top = Vector3.new(spot.X, box.high.Y + lift, spot.Z)
				local hit = workspace:Raycast(top, Vector3.new(0, box.low.Y - top.Y - 0.2, 0), onTerrain)
				if hit then
					surface = math.min(surface or math.huge, hit.Position.Y)
					break
				end
			end
		end
		return surface
	end
	for _, item in workspace:GetDescendants() do
		local own = item == target or item:IsDescendantOf(target)
		if own and item:IsA("Light") and item.Shadows and item.Enabled then
			shadows += 1
		end
		if not item:IsA("BasePart") or item:IsA("Terrain") or isCharacter(item) then
			continue
		end
		if own then
			count += 1
			plain += if item.Name == item.ClassName or item.Name == "Part" then 1 else 0
			if item.Position.Y < workspace.FallenPartsDestroyHeight then
				table.insert(lost, nameOf(item))
				continue
			end
			if not item:IsGrounded() then
				table.insert(loose, nameOf(item))
			end
		end
		if item.Transparency < 0.95 then
			local box = newBox(item, own)
			local surface = if own then terrainUnder(box) else nil
			if surface then
				box.ground = surface
			end
			box.standing = not own or surface ~= nil
			table.insert(boxes, box)
		end
		rest()
	end
	if count == 0 then
		return `BUILD CHECK: {target:GetFullName()} holds no parts`
	end

	table.sort(boxes, function(a: Box, b: Box)
		return a.low.X < b.low.X
	end)
	local largest = boxes[1]
	for _, box in boxes do
		largest = if box.part.Size.X * box.part.Size.Z > largest.part.Size.X * largest.part.Size.Z then box else largest
	end
	if largest then
		largest.standing = true
	end

	local twice, flicker, flickers = {}, {} :: { Flicker }, {} :: { [string]: number }
	local function isHidden(point: Vector3, ground: number): boolean
		if point.Y < ground then
			return true
		end
		for _, box in boxes do
			if box.part.Transparency < 0.05 and contains(box, point) then
				return true
			end
		end
		return false
	end
	local function compareFaces(a: Box, b: Box)
		local most, where = 0, Vector3.zero
		local others = facesOf(b)
		for _, face in facesOf(a) do
			for _, other in others do
				if face.normal:Dot(other.normal) > 0.9999 and math.abs(face.normal:Dot(face.points[1] - other.points[1])) < PLANE then
					local area, center = sharedArea(face, other)
					if area > math.max(most, 0.02) and not isHidden(center + face.normal * 0.02, math.max(a.ground, b.ground)) then
						most, where = area, center
					end
				end
			end
		end
		if most > 0 then
			local pair = { nameOf(a.part), nameOf(b.part) }
			table.sort(pair)
			local key = table.concat(pair, " and ")
			flickers[key] = (flickers[key] or 0) + 1
			if flickers[key] == 1 then
				table.insert(flicker, { key = key, area = most, where = where })
			end
		end
	end
	for index, a in boxes do
		for next = index + 1, #boxes do
			local b = boxes[next]
			if b.low.X > a.high.X + GAP then
				break
			end
			if not (a.own or b.own) or b.low.Y > a.high.Y + GAP or a.low.Y > b.high.Y + GAP or b.low.Z > a.high.Z + GAP or a.low.Z > b.high.Z + GAP or separation(a, b) > GAP then
				continue
			end
			local one, other = leaderOf(a), leaderOf(b)
			if one ~= other then
				other.leader = one
				one.standing = one.standing or other.standing
			end
			if a.part.CFrame:FuzzyEq(b.part.CFrame, 0.001) and a.part.Size:FuzzyEq(b.part.Size, 0.001) and a.shape == b.shape then
				table.insert(twice, `{nameOf(a.part)} and {nameOf(b.part)}`)
			elseif not looksSame(a.part, b.part) then
				compareFaces(a, b)
			end
			rest()
		end
	end

	table.sort(flicker, function(a: Flicker, b: Flicker)
		return a.area > b.area
	end)
	local flickering = {}
	for _, found in flicker do
		local times = if flickers[found.key] > 1 then ` ({flickers[found.key]} times)` else ""
		table.insert(flickering, string.format("%s%s, %.1f square studs at %.1f, %.1f, %.1f", found.key, times, found.area, found.where.X, found.where.Y, found.where.Z))
	end

	local groups: { [Box]: { Box } } = {}
	local mass: { [Box]: number } = {}
	for _, box in boxes do
		local leader = leaderOf(box)
		mass[leader] = (mass[leader] or 0) + box.part.Size.X * box.part.Size.Y * box.part.Size.Z
		if not leader.standing then
			groups[leader] = groups[leader] or {}
			table.insert(groups[leader], box)
		end
	end
	local near, far = {}, {}
	for leader, group in groups do
		local gap, neighbor, biggest = math.huge, nil :: Box?, group[1]
		for _, box in group do
			biggest = if box.part:GetMass() > biggest.part:GetMass() then box else biggest
			for _, other in boxes do
				local holder = leaderOf(other)
				local couldHold = holder ~= leader and (holder.standing or mass[holder] > mass[leader])
				local distance = if couldHold then separation(box, other) else math.huge
				if distance < gap then
					gap, neighbor = distance, other
				end
			end
			rest()
		end
		local name = nameOf(biggest.part) .. if #group > 1 then ` with {#group - 1} more` else ""
		local line = if neighbor then string.format("%s, %.2f studs from %s", name, gap, nameOf(neighbor.part)) else name
		local limit = if neighbor and leaderOf(neighbor).standing then NEAR else NEAR_FLOATING
		table.insert(if gap <= limit then near else far, line)
	end

	table.sort(near)
	table.sort(far)
	report("FIX hangs in the air next to what should hold it; close the gap, unless it is meant to float", near)
	report("FIX flickers, because two faces with a different look share one plane; move or resize one by 0.05 studs", flickering)
	report("FIX falls when the game starts; set Anchored, or weld it to an anchored part, unless physics should move it", loose)
	report("FIX two parts in one place; delete one", twice)
	report("FIX below FallenPartsDestroyHeight, left over from building; delete it", lost)
	report("LOOK stands free in the air; right for platforms and clouds, wrong for lamps and signs", far)
	if plain > math.max(2, count * 0.1) then
		table.insert(findings, `LOOK {plain} of {count} parts keep a default name; name them by role`)
	end
	if shadows > 10 then
		table.insert(findings, `LOOK {shadows} lights cast shadows; keep Shadows on for the few that matter`)
	end
	local head = `BUILD CHECK of {target:GetFullName()}, {count} parts. Meshes and unions count as boxes.`
	return if #findings == 0 then `{head}\nNo faults found. Now look at it from a player's height, and check that the route is free.` else `{head}\n{table.concat(findings, "\n")}`
end

local target: Instance? = workspace
for index, name in string.split(CONTAINER, ".") do
	if index > 1 or string.lower(name) ~= "workspace" then
		target = target and target:FindFirstChild(name)
	end
end
return if target then checkBuild(target) else `BUILD CHECK: nothing in Workspace is named {CONTAINER}`
