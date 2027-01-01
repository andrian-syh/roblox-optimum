# Building in Studio with code

An agent builds in Studio by writing positions as numbers, and a screenshot hides the numbers that are wrong by half a stud. Work out every position from sizes, run `check_build`, and only then judge the look. Layout, kits, and budgets live in [building.md](building.md); the Studio tools themselves live in `studio-ops` `references/studio-mcp.md`.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Measured]** our own runs of agents that built houses, obbies, and lobbies in Studio, **[Heuristic]** production practice with no single authority. Never present a [Heuristic] as a rule the engine enforces, and never report one above `Advisory`.

## The loop

1. **Plan in numbers.** Read `StarterPlayer` and what already stands there. Write down the footprint, the floor height, door and ceiling sizes, and one Model or Folder that will hold everything.
2. **Build in groups.** One `execute_luau` call per group, such as walls, roof, furniture. Name parts by role, set `Anchored`, and parent the group last.
3. **Call `check_build`** with the container. Repair what it names and call it again until only gaps are left that you meant. All four lobbies that agents built with screenshots alone had floating signs, and all four houses flickered **[Measured]**.
4. **Look** with `screen_capture` from a player's height at the entrance, from above, and into each room. Compare with the request, not with your plan.
5. **Walk the route** in numbers: sweep a box of `2` by `5` by `2` studs along it with `workspace:GetPartBoundsInBox`, or use a playtest when the user allows one.

After three rounds without progress on one piece, delete it and build it again in a simpler way **[Heuristic]**.

## Positions from sizes

Let code compute contact. This function sets a part against a side of another one and sinks it in by `0.05`, so no gap shows:

```lua
--!strict

local SINK = 0.05

--- Sets a part against one side of another. The offset moves it along that side.
local function attach(part: BasePart, other: BasePart, side: Vector3, offset: Vector3?)
	local reach = (other.Size + part.Size) / 2 - Vector3.one * SINK
	part.CFrame = other.CFrame * CFrame.new(side * reach + (offset or Vector3.zero))
end
```

Call it as `attach(counter, floor, Vector3.yAxis, Vector3.new(0, 0, -2))`. The side is an axis of the other part: `Vector3.yAxis` is its top, `-Vector3.zAxis` its front.

- **Nothing may end in the air.** A sign hangs on the roof edge or on posts, a lamp on a ceiling or a chain, goods on a counter. When the thing that should hold it is missing, build it.
- **Never let two looks share a plane.** Trim, door frames, sills, signs, and roof ridges need to stand out or sit back by at least `0.05` studs from the wall they touch, also at their ends. The same goes for paths: overlapping tiles of two colors flicker, so lay them edge to edge or step their height.
- **Cylinders** run along their `X` axis, so a standing one needs `CFrame.Angles(0, 0, math.pi / 2)`, and its height is `Size.X`.
- **Wedges** slope up toward their back (`+Z`). Check one gable in a screenshot before you copy it.
- **On terrain**, raycast down for the height under each thing, and sink trunks and rocks by about half a stud, because the ground is not flat under a wide base.
- **Templates** that you clone belong in a variable, not in the place. Parts below `Workspace.FallenPartsDestroyHeight` are deleted when the game runs **[Roblox]** ([Workspace](https://create.roblox.com/docs/reference/engine/classes/Workspace)).

## Which tool for which shape

| Shape | Use | Know |
| :--- | :--- | :--- |
| Walls, floors, furniture, simple props | Parts and wedges | Cheapest to change, and every check can read them |
| A cut or an arch that never moves | `GeometryService` with Parts only | Saved as a `PartOperation` |
| A cut that involves a `MeshPart` | Model it outside Studio | The result is a `MeshPart` that is not saved with the place |
| Fences, stairs, shelves, and roofs in many sizes | `ProceduralModel` | One generator, sizes set by `Size` and attributes |
| Anything detailed, curved, or repeated often | A mesh, see `ugc-3d` | Batches when copies share one asset |

`GeometryService` results come back without a parent, split into separate parts by default, and in the space of the main part, so their origin can lie outside their shape **[Roblox]** ([GeometryService](https://create.roblox.com/docs/reference/engine/classes/GeometryService), [Solid modeling](https://create.roblox.com/docs/parts/solid-modeling)).

## ProceduralModel

A `ProceduralModel` runs a ModuleScript that builds its contents, and runs it again when `Size`, an attribute, or the module changes **[Roblox]** ([Procedural models](https://create.roblox.com/docs/parts/procedural-models), [ProceduralModel](https://create.roblox.com/docs/reference/engine/classes/ProceduralModel)). This generator ran in Studio as written:

```lua
--!strict

local Fence = { Attributes = { Posts = 5, PostColor = Color3.fromRGB(150, 110, 70) } }

--- Spreads the posts over the width of the model.
function Fence.OnGenerate(params: any, container: Instance)
	local size, posts = params.Size, params.Attributes.Posts
	for index = 1, posts do
		local post = Instance.new("Part")
		post.Name, post.Anchored = "Post", true
		post.Size = Vector3.new(0.5, size.Y, 0.5)
		post.Position = Vector3.new(((index - 1) / math.max(posts - 1, 1) - 0.5) * (size.X - 0.5), 0, 0)
		post.Color = params.Attributes.PostColor
		post.Parent = container
		params:Pause()
	end
end

return Fence
```

1. Save the module in the place, set `Size`, set `Generator` to it, and parent the model to `Workspace`.
2. Build around the origin and write only into the container. The engine places and scales the result.
3. Generation is deferred. Call `ForceGeneration()` or `WaitForGenerationAsync()` before you read the contents, and read `GenerationError` after every change: a failed run replaces the contents with a placeholder.
4. Changes by hand inside the model are lost at the next run. To keep the contents and stop generating, clear `Generator`.
5. It cannot become a Package, and generators from the Creator Store can change the place while you edit, so read one before you trust it.

## Generators of Roblox

From the docs and the descriptions of the tools **[Roblox]**. Try each one in a copy of the place first, and run `check_build` on what it makes:

- `generate_mesh` takes `maxTriangles` from `12` to `20000`. Set it for every prop.
- `generate_texture` cannot make transparency, and the mesh must not be edited while it runs ([Texture generator](https://create.roblox.com/docs/studio/texture-generator)).
- `generate_material` returns a `MaterialVariant`. It shows only after you set both `Material` and `MaterialVariant` on the part.
- `generate_scene` runs a script in the open place. Save first, say what must not be built, and repeat the same style words in every prompt.
- Ask the user before anything that uploads. Code that calls `AssetService:CreatePlatformContentAsync` publishes without asking, and an upload cannot be taken back ([AssetService](https://create.roblox.com/docs/reference/engine/classes/AssetService)).

## What survives

- Changes in the Edit datamodel stay after a playtest. Changes in Server or Client are gone when it stops.
- Saving does not publish, and the user has to save a new place the first time.
- A `MeshPart` from CSG, and anything that lives only in an `EditableMesh`, is not saved with the place.
- A changed copy of a Package stops updating by itself until you publish or revert the change ([Packages](https://create.roblox.com/docs/projects/assets/packages)).

All **[Roblox]**.

## Proof

1. `check_build` finds nothing in the container, or you name each line that is meant, such as the platforms of an obby.
2. Screenshots from the entrance, from above, and from inside match the request.
3. The box sweep or a playtest shows that a player reaches every place the request names.
