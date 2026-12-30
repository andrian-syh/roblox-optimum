# Module design

How to split a feature into scripts so that one change stays in one place, and the next item, pet, or quest is data instead of code. How much code to write is in [minimal-code.md](minimal-code.md), and how one script is laid out in [section-layout.md](section-layout.md).

These are rules for code you write. In a review they are never a finding on their own ([false-positives-regression.md](false-positives-regression.md#code-economy-and-device-scalability-authoring-goals-not-review-standards)).

## Contents

- [Where code goes](#where-code-goes)
- [When to split, and when not](#when-to-split-and-when-not)
- [Entries are data](#entries-are-data)
- [Dependencies point one way](#dependencies-point-one-way)
- [Loading, Init, and Start](#loading-init-and-start)
- [Public functions](#public-functions)
- [Typed signatures](#typed-signatures)
- [Classes](#classes)
- [Before you hand it over](#before-you-hand-it-over)

## Where code goes

| Kind | Holds | Lives in |
| :--- | :--- | :--- |
| Entry script (`Script`, `LocalScript`) | Connections, checks of client input, calls into modules | `ServerScriptService`, `StarterPlayerScripts`, or where the project keeps them |
| Feature module | The rules and the state of one feature | Server: `ServerStorage` or `ServerScriptService`. Client: beside its script |
| Catalog | Entries of one kind, frozen, without logic | `ReplicatedStorage` when the client shows it. Values players must not see stay on the server |
| Shared helper | Functions without state or engine side effects | `ReplicatedStorage`, once two features need it |

The entry script answers "when", the feature module "what happens", and the catalog "with which values". Tuning then touches only the catalog, a new trigger only the entry script, and the rules can be tested without a remote.

An existing project has its own places for these. Use them, also when they differ from this table.

## When to split, and when not

Split when one of these is true:

- A second script needs the function.
- Two parts change for different reasons, such as prices and the look of the shop.
- The rules deserve a test, and the rest needs a running place.
- The script no longer reads in one pass, and a part of it has a name of its own.

Keep it together when:

- A small helper has one caller. A module for it only adds a file to open.
- The new module would forward its arguments to another one.
- The only name you find is `Manager`, `Helpers`, or `Utils`. Name the job first. Without one there is nothing to split off.
- The whole feature is one short script, such as a door or a kill brick.

One module for each job is the target, and the fewest modules that reach it are the right number.

## Entries are data

Use a catalog as soon as there are two things of one kind, or the user says that more will come. A single thing with a few values needs constants and no catalog.

```lua
export type Pet = {
	displayName: string,
	coinMultiplier: number?,
	speedMultiplier: number?,
}

local PetCatalog: { [string]: Pet } = {
	Cat = { displayName = "Cat", coinMultiplier = 1.1 },
	Dog = { displayName = "Dog", speedMultiplier = 1.2 },
}

for _, pet in PetCatalog do
	table.freeze(pet)
end

return table.freeze(PetCatalog)
```

- **Read what the entry carries, never its name.** `if pet.coinMultiplier then` serves every later pet. `if petId == "Cat" then` needs an edit for each one.
- **No second list names the entries.** A list of IDs in the UI, a table of starting pets, or one remote for each item has to be edited along with the catalog. Loop over the catalog, or give the entry a field such as `isStarter`.
- **When entries differ in behavior, the entry names a kind** and one table maps each kind to a function. A new entry of a known kind is data, and a new kind is one more function.
- **Report what happened, not which entry it helps.** `progress.coinsCollected += amount` serves every quest about coins. A call with the ID of one quest has to be repeated for the next one.
- **The key is the ID.** Saves, remotes, and attributes carry the ID, and the catalog supplies the rest. Never save a copy of an entry, or old saves keep old values.
- **The client sends the ID only.** The server looks up price and effect in the catalog, and the UI shows the same entry ([security.md](security.md#server-side-validation-layers)).
- **Freeze the entries too**, in a loop, so that no new entry can miss it. `table.freeze` does not reach nested tables, and its result is read-only for the new type solver, which then rejects it for a type with writable fields.

When an entry names something outside the catalog, such as a model or a kind, check it once at the start. Name the wrong entry and leave out only that one:

```lua
--[[
	Returns the entries that are ready for use, and reports each one that is not.
]]
local function usablePets(models: Instance): { [string]: PetCatalog.Pet }
	local usable: { [string]: PetCatalog.Pet } = {}

	for petId, pet in PetCatalog do
		if models:FindFirstChild(petId) then
			usable[petId] = pet
		else
			warn(`Pet "{petId}" has no model and is left out`)
		end
	end

	return usable
end
```

Kinds with their functions:

```lua
type Progress = { [string]: number }
type Quest = { kind: string, goal: number, reward: number }

local MEASURES: { [string]: (progress: Progress) -> number } = {
	Collect = function(progress: Progress): number
		return progress.coinsCollected or 0
	end,
	PlayTime = function(progress: Progress): number
		return progress.secondsPlayed or 0
	end,
}

--[[
	Tells whether a player has reached the goal of a quest.
]]
local function isComplete(quest: Quest, progress: Progress): boolean
	local measure = MEASURES[quest.kind]

	return measure ~= nil and measure(progress) >= quest.goal
end
```

## Dependencies point one way

An entry script requires feature modules, a feature module requires catalogs and helpers, and those require nothing above them. When a lower module has to tell a higher one something, turn the call around:

| Situation | Do this |
| :--- | :--- |
| A module has news for whoever listens | Expose a signal, such as `Inventory.Changed`, and let the listener connect |
| Two features need the same rule | Move the rule to a third module that both require |
| Two features react to each other | Let the entry script call both |
| A helper needs a value of its caller | Take it as a parameter |

- Two modules that require each other raise `Requested module was required recursively`.
- Keep every `require` at the top with a fixed path. The type checker follows only a path it can read ([Luau](https://luau.org/types/considerations)) [Standard].
- Never pass modules through `_G` or `shared`. The order of loading then decides whether they exist, and the type checker sees nothing.
- Take the store, the clock, or the random source as a parameter where a test has to replace it, and nowhere else.

## Loading, Init, and Start

- **Loading a module only defines it.** A yield at the top level makes every script that requires it wait.
- A connection that cleans up the module's own state, such as `PlayerRemoving`, can stay in its INITIALIZATION.
- Most features need nothing more: the entry script requires the module and calls it.
- **When modules depend on the order of startup, use two steps from one entry script.** `Init` prepares the module's own state, does not yield, and calls no other module. `Start` runs after every `Init` and may use the others. Nevermore's ServiceBag works this way and forbids a yield in `Init` ([Nevermore](https://quenty.github.io/NevermoreEngine/docs/architecture/servicebag)) [Vendor].
- Run each `Start` in its own `task.spawn`, so that one that yields or fails does not hold up the rest.
- A project with a loader or framework already has these steps. Use its names ([community-libraries.md](community-libraries.md)).

## Public functions

- **Expose what another script calls, and nothing else.** Every public function is a promise to keep, and one without a caller is dead code.
- **Keep the state local** to the module. Return a value or a copy, because a caller that gets the table can change it.
- **Let the name tell what comes back:** `Get` a value, `Is` or `Has` a boolean, `Set` nothing. A function that yields ends in `Async`, as in the engine.
- **Take few parameters**, one or two if you can ([Roblox style guide](https://roblox.github.io/lua-style-guide/#functions)) [Roblox]. From four on, take one table with a type. Write two functions instead of a boolean that switches between two behaviors.
- **Return success and a reason when the call can fail**, and throw only when a programmer used the function wrongly ([Roblox style guide](https://roblox.github.io/lua-style-guide/#error-handling)) [Roblox]. A caller sees a second return value in the signature, and nobody sees a possible `error`.

```lua
local purchased, reason = Shop.Buy(player, itemId)

if not purchased then
	purchaseRefusedRemote:FireClient(player, reason)
end
```

## Typed signatures

Annotate every parameter and return value of a new function, and every empty table that is filled later. In nonstrict mode an unannotated parameter is `any`, and the checker then accepts every call ([Luau](https://luau.org/types)) [Standard]. The strictness header is a separate decision and stays with the user ([style-rules.md](style-rules.md#rules)).

- A value from a client is `unknown` until it is checked.
- Name a shape that appears twice with `type`, and `export` it from the module that owns it.
- A set of fixed words is a union, such as `"Idle" | "Running"`, so that a typing error shows up in the editor.
- `any` hides mistakes from everyone who uses the value. Use it only where the checker cannot express the real type, and give the function around it a precise return type.

## Classes

Use a class when many objects of one kind live at the same time, each with its own state and an end, such as placed turrets. One of something is a module with local state, and values without behavior are a plain table.

Write methods with a dot and a typed `self`, because Luau does not share the type of `self` between methods. Callers still use a colon ([Luau](https://luau.org/types/object-oriented-programs)) [Standard].

```lua
local Turret = {}
Turret.__index = Turret

export type Turret = typeof(setmetatable({} :: { model: Model, connections: { RBXScriptConnection } }, Turret))

--[[
	Brings a placed turret to life. The owner ends it with Destroy.
]]
function Turret.new(model: Model): Turret
	return setmetatable({ model = model, connections = {} }, Turret)
end

--[[
	Ends the turret and everything it started.
]]
function Turret.Destroy(self: Turret)
	for _, connection in self.connections do
		connection:Disconnect()
	end

	table.clear(self.connections)
	self.model:Destroy()
end
```

Whoever calls `new` owns the object and calls `Destroy`. Prefer holding another object to inheriting from it, because a chain of `__index` tables hides where a method comes from [Heuristic].

## Before you hand it over

Answer these from the files you wrote, not from the plan:

1. What changes when the user adds one more entry? Only the catalog, and a model where one is needed.
2. In how many places does a price, a limit, or a remote name stand? One.
3. Which public function has no caller? None.
4. Which script has "and" in its description? None.
5. Does a module know its caller? No.
