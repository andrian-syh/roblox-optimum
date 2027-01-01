/**
 * Single source of truth for the built-in Roblox and Luau rules and their explanations, with no
 * file or network access; the live overlay that extends them lives in `overlay.mjs`.
 */

export const ROBLOX_MARKERS =
  /\bgame:GetService\s*\(|\bscript\.Parent\b|\bworkspace\b|\bInstance\.new\s*\(/;

export const SKIP_REASON = {
  "not-luau": "not a .lua or .luau file",
  "not-roblox": "a .lua file with no Roblox API in it",
  vendored: "inside a package or build directory",
  "too-large": "larger than 1 MiB",
  unreadable: "could not be read as a file",
};

export const SECTIONS = ["VARIABLES", "FUNCTIONS", "INITIALIZATION"];

/**
 * Matches the start of a bare global call: not a method or field, but allowed after the `..` operator.
 */
const GLOBAL_CALL = String.raw`(?<![:\w])(?<!(?<!\.)\.)`;

export const YIELDS = /(?:\btask\.wait\b|(?<![.:\w])wait\s*\(|:[Ww]ait\s*\(|\bcoroutine\.yield\b|Async\s*\()/;

export const EXITS = /\bbreak\b|\breturn\b|(?<![.:\w])error\s*\(/;

export const NEVER_YIELDS =
  /^(?:print|warn|tostring|tonumber|type|typeof|select|pairs|ipairs|next|rawget|rawset|rawequal|rawlen|assert|setmetatable|getmetatable|unpack|(?:math|string|table|bit32|buffer|utf8|vector)\.\w+|os\.(?:clock|time|date)|(?:Vector3|Vector2|CFrame|Color3|UDim2|UDim|Instance)\.\w+|task\.(?:spawn|defer|cancel)|coroutine\.(?:create|wrap|resume|status|running))$/;

export const NOT_CALLS = /^(?:if|elseif|while|until|and|or|not|return|in|local|function)$/;

export const BLOCK_WORDS = /\b(?:function|do|then|repeat|end|until|elseif|if)\b/g;

/** Text just before an `if` that makes it an if-expression, which has no `end`. */
export const EXPRESSION_IF_BEFORE = /(?:[=(,{[+\-*/%^<>~]|\.\.|\b(?:return|and|or|not|in))\s*$/;

export const LOOP_START = /\bwhile\s*(?:\(\s*)?(?:true|\d+)(?:\s*\))?\s*do\b|\brepeat\b/g;

/**
 * Builds a regex fragment matching one whole identifier that contains the fragment, without
 * rescanning the identifier from every offset.
 */
export function wordContaining(fragment) {
  return `(?<!\\w)(?=\\w*?${fragment})\\w+`;
}

/**
 * Builds a receiver-anchored regex fragment matching either a service-named variable or a
 * direct GetService call, in time linear in the line length.
 */
export function serviceReceiverPattern(className) {
  const mixed = className.replace(/^[A-Z]|(?<=[a-z0-9])[A-Z]/g, (ch) => `[${ch}${ch.toLowerCase()}]`);
  return `(?:${wordContaining(mixed)}|GetService\\s*\\([^()\\n]*\\))`;
}

const S = (className) => serviceReceiverPattern(className);

const BUILTIN_DEPRECATED = [
  {
    pattern: new RegExp(String.raw`${GLOBAL_CALL}wait\s*\(`),
    name: "wait()",
    replacement: "task.wait()",
    why:
      "The legacy scheduler throttles under load, so a call can resume much later than asked " +
      "and the caller has no way to tell that it did.",
    instead: "task.wait(), which resumes on the next heartbeat and returns the delta it actually waited.",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: new RegExp(String.raw`${GLOBAL_CALL}spawn\s*\(`),
    name: "spawn()",
    replacement: "task.spawn()",
    why:
      "It does not start the thread now. The legacy scheduler holds it for up to a frame, so " +
      "work that reads state written just before it runs against state that has moved on.",
    instead: "task.spawn(), which runs the thread immediately.",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: new RegExp(String.raw`${GLOBAL_CALL}delay\s*\(`),
    name: "delay()",
    replacement: "task.delay()",
    why: "Same legacy scheduler as spawn(), so the delay is a lower bound rather than a duration.",
    instead: "task.delay(), which schedules against the engine clock.",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: new RegExp(String.raw`${GLOBAL_CALL}tick\s*\(`),
    name: "tick()",
    status: "discouraged",
    replacement: "os.clock() or os.time()",
    why:
      "Roblox does not tag it deprecated, but documents its issues. It returns local UNIX time, which jumps when the machine clock changes and differs " +
      "between server and client. A duration measured across such a jump is wrong, and a " +
      "timestamp compared across the wire is meaningless.",
    instead: "os.clock() for a duration, os.time() for a wall-clock stamp shared with the client.",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: new RegExp(String.raw`${GLOBAL_CALL}getfenv\s*\(`),
    name: "getfenv()",
    replacement: "debug.info() for introspection",
    why:
      "Touching the function environment disables script optimizations for the whole script and " +
      "hides globals from analysis, so warnings go missing or wrong.",
    instead: "debug.info() to inspect a function or its caller.",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: new RegExp(String.raw`${GLOBAL_CALL}setfenv\s*\(`),
    name: "setfenv()",
    replacement: "debug.info() for introspection",
    why:
      "Touching the function environment disables script optimizations for the whole script and " +
      "hides globals from analysis, so warnings go missing or wrong.",
    instead: "dependencies passed in explicitly; nothing replaces rewriting an environment.",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: new RegExp(String.raw`${GLOBAL_CALL}table\.(?:getn|foreachi?)\s*\(`),
    name: "table.getn() / table.foreach() / table.foreachi()",
    replacement: "#t or a for loop",
    why: "Roblox deprecates these Lua 5.0 table helpers; each has a faster built-in form.",
    instead: "#t for the length, and a for loop over pairs() or ipairs() for iteration.",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: new RegExp(String.raw`${GLOBAL_CALL}collectgarbage\s*\(`),
    name: "collectgarbage()",
    replacement: "gcinfo()",
    why: "Roblox deprecates collectgarbage, and it never forced a collection: only \"count\" was ever accepted.",
    instead: "gcinfo() for the heap size in kilobytes; fix a memory problem by finding what retains it.",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: /:connect\s*\(/,
    name: ":connect()",
    replacement: ":Connect()",
    why:
      "The lowercase alias is deprecated. Every connection also needs an owner and a teardown path, " +
      "since a leaked one keeps its whole closure alive for the life of the session.",
    instead: ":Connect(), with the returned connection stored and disconnected by whatever owns it.",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: /[Hh]umanoid[\w.]*:LoadAnimation\s*\(/,
    name: "Humanoid:LoadAnimation()",
    replacement: "Animator:LoadAnimation()",
    why:
      "Loading on the Humanoid is deprecated. The Animator owns and replicates " +
      "the track, so loading anywhere else leaves replication to a compatibility path.",
    instead: "Animator:LoadAnimation(), on the Animator inside the Humanoid.",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: /[Aa]nimationController[\w.]*:LoadAnimation\s*\(/,
    name: "AnimationController:LoadAnimation()",
    replacement: "Animator:LoadAnimation()",
    why:
      "Loading on the AnimationController is deprecated for the same reason it is on the " +
      "Humanoid: the Animator owns the track and replicates it, and the controller only forwards.",
    instead: "Animator:LoadAnimation(), on the Animator inside the AnimationController.",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: /:GetAnimationClip(?:ById)?\s*\(/,
    name: "GetAnimationClip() / GetAnimationClipById()",
    replacement: "GetAnimationClipAsync()",
    why:
      "Both block the thread until the clip has loaded, so a cold asset freezes the whole script " +
      "rather than yielding it.",
    instead: "AnimationClipProvider:GetAnimationClipAsync(), which yields while the asset loads.",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: /:SetPrimaryPartCFrame\s*\(/,
    name: "SetPrimaryPartCFrame()",
    replacement: "Model:PivotTo()",
    why:
      "It moves every part relative to the primary part, so accumulated float error shows up as " +
      "drift, and it fails outright when the primary part is unset.",
    instead: "Model:PivotTo(), which moves the model by its pivot in one operation.",
    read: "style-rules.md",
  },
  {
    pattern: /:GetPrimaryPartCFrame\s*\(/,
    name: "GetPrimaryPartCFrame()",
    replacement: "Model:GetPivot()",
    why:
      "It reads a frame that exists only while a primary part is set, so it returns nothing on a " +
      "model that has none, and it describes the primary part rather than the model.",
    instead: "Model:GetPivot(), which is defined for every model.",
    read: "style-rules.md",
  },
  {
    pattern: /\.CoordinateFrame\b/,
    name: "Camera.CoordinateFrame",
    replacement: "Camera.CFrame",
    why:
      "It is the camera original name for the property that became CFrame, kept only so old " +
      "places keep running.",
    instead: "Camera.CFrame, which is the same value under the name the rest of the API uses.",
    read: "style-rules.md",
  },
  {
    pattern: /\.RotVelocity\b/,
    name: "BasePart.RotVelocity",
    replacement: "BasePart.AssemblyAngularVelocity",
    why:
      "It is the part original name for the property that became AssemblyAngularVelocity, and " +
      "it reads the part rather than the assembly it belongs to.",
    instead: "BasePart.AssemblyAngularVelocity, which is the velocity the solver actually uses.",
    read: "style-rules.md",
  },
  {
    pattern: /\.WorldRotation\b/,
    name: "Attachment.WorldRotation",
    replacement: "Attachment.WorldOrientation",
    why: "It is the attachment original name for the property that became WorldOrientation.",
    instead: "Attachment.WorldOrientation, which is the same value under the current name.",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: new RegExp(String.raw`${S("ContentProvider")}:Preload\s*\(`),
    name: "ContentProvider:Preload()",
    replacement: "ContentProvider:PreloadAsync()",
    why:
      "It blocks the thread for every asset in the list, so a slow one stalls the caller with no " +
      "way to report which asset failed.",
    instead: "ContentProvider:PreloadAsync(), which yields and reports each asset status.",
    read: "currency/ui-input-audio.md",
  },
  {
    pattern: new RegExp(String.raw`${S("BadgeService")}:AwardBadge\s*\(`),
    name: "BadgeService:AwardBadge()",
    replacement: "BadgeService:AwardBadgeAsync()",
    why: "It is the pre-Async name for a web call, so it gives the caller no way to handle a failed award.",
    instead: "BadgeService:AwardBadgeAsync(), wrapped in pcall like every other web call.",
    read: "currency/cloud-data-publishing.md",
  },
  {
    pattern: new RegExp(String.raw`${S("BadgeService")}:UserHasBadge\s*\(`),
    name: "BadgeService:UserHasBadge()",
    replacement: "BadgeService:UserHasBadgeAsync()",
    why: "Same pre-Async name for a web call, with no way to tell a false answer from a failed request.",
    instead: "BadgeService:UserHasBadgeAsync(), wrapped in pcall.",
    read: "currency/cloud-data-publishing.md",
  },
  {
    pattern: /:FilterStringForPlayerAsync\s*\(/,
    name: "Chat:FilterStringForPlayerAsync()",
    replacement: "TextService:FilterStringAsync()",
    why:
      "It filters through the legacy Chat service, which is superseded, and it filters for one " +
      "recipient at a time.",
    instead:
      "TextService:FilterStringAsync(), then the result object per-recipient method for the " +
      "audience the text is going to.",
    read: "currency/ui-input-audio.md",
  },
  {
    pattern: /:(?:Make|Break)Joints\s*\(/,
    name: "MakeJoints() / BreakJoints()",
    replacement: "a WeldConstraint or HingeConstraint, created and destroyed directly",
    why:
      "Both act on surface-type joints, which the engine no longer creates for new work, so what " +
      "they make or break depends on how the parts were authored rather than on the call.",
    instead:
      "a WeldConstraint or HingeConstraint, created where the joint is wanted and destroyed where " +
      "it is not.",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: /:GetR(?:ank|ole)InGroup(?:Async)?\s*\(/,
    name: "Player:GetRankInGroup() / GetRoleInGroup() (with or without Async)",
    replacement: "GroupService:GetRolesInGroupAsync()",
    why:
      "Each is one web call per player per group, and calling both to learn a rank and its name " +
      "costs two round trips for one answer.",
    instead:
      "GroupService:GetRolesInGroupAsync(), which returns every role in one call and lets you " +
      "cache it.",
    read: "style-rules.md",
  },
  {
    pattern: /\bBody(?:Velocity|Position|Gyro|AngularVelocity|Force|Thrust)\b/,
    name: "Body* mover",
    replacement: "a constraint (LinearVelocity, AlignPosition, AlignOrientation, VectorForce)",
    why:
      "The Body* movers predate the constraint solver and are superseded by it. They fight the " +
      "physics step rather than taking part in it, which is why their behaviour changes with " +
      "framerate.",
    instead:
      "a constraint: LinearVelocity, AlignPosition, AlignOrientation, or VectorForce, whichever " +
      "matches the force you meant.",
    read: "style-rules.md",
  },
  {
    pattern: /:GetChatForUserAsync\s*\(/,
    name: "TextFilterResult:GetChatForUserAsync()",
    replacement: "TextChatService for chat, or GetNonChatStringForUserAsync() / GetNonChatStringForBroadcastAsync()",
    why:
      "GetChatForUserAsync now returns an empty string, so code calling it silently displays " +
      "nothing to the player.",
    instead:
      "TextChatService for chat filtering, or GetNonChatStringForUserAsync() / " +
      "GetNonChatStringForBroadcastAsync() for non-chat text.",
    read: "currency/ui-input-audio.md",
  },
  {
    pattern: /:TeleportToSpawnByName\s*\(/,
    name: "TeleportService:TeleportToSpawnByName()",
    replacement: "TeleportService:TeleportAsync()",
    why: "TeleportToSpawnByName is deprecated in favor of the unified TeleportAsync API.",
    instead: "TeleportService:TeleportAsync() with a TeleportOptions instance.",
    read: "currency/cloud-data-publishing.md",
  },
  {
    pattern: /\.CustomizedTeleportUI\b/,
    name: "TeleportService.CustomizedTeleportUI",
    replacement: "TeleportOptions:SetTeleportData() or TeleportService:SetTeleportGui()",
    why: "CustomizedTeleportUI is deprecated and no longer has any effect.",
    instead: "TeleportService:SetTeleportGui() or TeleportOptions:SetTeleportData().",
    read: "currency/cloud-data-publishing.md",
  },
  {
    pattern: /\.ModalEnabled\b/,
    name: "UserInputService.ModalEnabled",
    replacement: "GuiService.TouchControlsEnabled",
    why: "ModalEnabled is deprecated for toggling mobile touch controls.",
    instead: "GuiService.TouchControlsEnabled.",
    read: "currency/ui-input-audio.md",
  },
  {
    pattern: new RegExp(String.raw`${S("UserInputService")}[:.](?:GetUserCFrame|UserCFrameChanged|UserHeadCFrame)\b`),
    name: "UserInputService VR member",
    replacement: "VRService:GetUserCFrame() / VRService.UserCFrameChanged",
    why: "VR tracking properties and methods on UserInputService moved to VRService.",
    instead: "VRService:GetUserCFrame() and VRService.UserCFrameChanged.",
    read: "currency/ui-input-audio.md",
  },
  {
    pattern: /:BindActionToInputTypes\s*\(/,
    name: "ContextActionService:BindActionToInputTypes()",
    replacement: "ContextActionService:BindAction()",
    why: "BindActionToInputTypes is deprecated and superseded by BindAction.",
    instead: "ContextActionService:BindAction(), or the Input Action System.",
    read: "currency/ui-input-audio.md",
  },
  {
    pattern: /\.OnAdEvent\b/,
    name: "AdGui.OnAdEvent",
    replacement: "remove AdGui.OnAdEvent listener",
    why: "AdGui.OnAdEvent was deprecated in engine v734.",
    instead: "Remove the AdGui.OnAdEvent listener.",
    read: "currency/cloud-data-publishing.md",
  },
  {
    pattern: new RegExp(String.raw`${S("TeleportService")}:ReserveServer\s*\(`),
    name: "TeleportService:ReserveServer()",
    replacement: "TeleportService:TeleportAsync() with TeleportOptions.ReservedServerId",
    why:
      "ReserveServer was deprecated in favor of ReserveServerAsync, and Roblox has since deprecated " +
      "the whole access-code path in favor of targeting a server by ID.",
    instead:
      "TeleportService:TeleportAsync() with TeleportOptions.ReservedServerId set to " +
      "HttpService:GenerateGUID(false) for a new server, or to a stored ID to return to the same one.",
    read: "patterns/network.md",
  },
  {
    pattern: /:(?:TeleportToPlaceInstance|TeleportToPrivateServer|TeleportPartyAsync)\s*\(/,
    name: "TeleportToPlaceInstance() / TeleportToPrivateServer() / TeleportPartyAsync()",
    replacement: "TeleportService:TeleportAsync() with TeleportOptions",
    why: "Legacy teleport methods were deprecated at engine v735 in favor of TeleportAsync.",
    instead:
      "TeleportService:TeleportAsync() configured with a TeleportOptions instance, with " +
      "ReservedServerId or VipServerId set when the target is a private server.",
    read: "currency/cloud-data-publishing.md",
  },
  {
    pattern: /:Tween(?:Position|Size|SizeAndPosition)\s*\(/,
    name: "GuiObject:TweenPosition() / TweenSize() / TweenSizeAndPosition()",
    replacement: "TweenService:Create()",
    why: "Callback-based GuiObject tween helpers are deprecated in the engine dump.",
    instead: "TweenService:Create() on the GuiObject Position or Size properties.",
    read: "currency/ui-input-audio.md",
  },
  {
    pattern: new RegExp(String.raw`${S("CollectionService")}:GetCollection\s*\(`),
    name: "CollectionService:GetCollection()",
    replacement: "CollectionService:GetTagged()",
    why: "CollectionService:GetCollection() is deprecated in favor of GetTagged().",
    instead: "CollectionService:GetTagged(tag).",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: /:RegisterTestLegacy\s*\(/,
    name: "TestService:RegisterTestLegacy()",
    replacement: "TestService:RegisterTest()",
    why: "RegisterTestLegacy() was deprecated at engine v742 in favor of the TestService test runner.",
    instead: "TestService:RegisterTest(name, callback, options) and TestService:RunTestsAsync().",
    read: "currency/luau-runtime-task.md",
  },
  {
    pattern: /:PromptCreateAssetAsync\s*\(/,
    name: "AssetService:PromptCreateAssetAsync()",
    replacement: "AssetService:PromptCreatePlatformContentAsync()",
    why: "PromptCreateAssetAsync() was removed from the engine at v738, so the call raises an error.",
    instead: "AssetService:PromptCreatePlatformContentAsync().",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: /\bEnum\.CollisionFidelity\.Scalable\b/,
    name: "Enum.CollisionFidelity.Scalable",
    replacement: "Enum.CollisionFidelity.Tunable",
    why: "Enum.CollisionFidelity.Scalable was removed from the engine at v738, so reading it raises an error.",
    instead: "Enum.CollisionFidelity.Tunable.",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: /:ReserveServerAsync\s*\(/,
    name: "TeleportService:ReserveServerAsync()",
    replacement: "TeleportService:TeleportAsync() with TeleportOptions.ReservedServerId",
    why: "The engine API dump marks ReserveServerAsync deprecated at v746, with the rest of the access-code path.",
    instead:
      "TeleportService:TeleportAsync() with TeleportOptions.ReservedServerId set to " +
      "HttpService:GenerateGUID(false) for a new server, or to a stored ID to return to the same one.",
    read: "patterns/network.md",
  },
  {
    pattern: /\.ShouldReserveServer\b/,
    name: "TeleportOptions.ShouldReserveServer",
    replacement: "TeleportOptions.ReservedServerId",
    why: "The engine API dump marks ShouldReserveServer deprecated at v746 in favor of server ID targeting.",
    instead: "Set TeleportOptions.ReservedServerId to HttpService:GenerateGUID(false) for a new reserved server.",
    read: "patterns/network.md",
  },
  {
    pattern: /\.UseInputSink\b/,
    name: "Workspace.UseInputSink",
    replacement: "GuiObject.InputSink",
    why: "Workspace.UseInputSink was removed from the engine at v746, so reading it raises an error.",
    instead: "GuiObject.InputSink on the UI that should swallow input.",
    read: "currency/ui-input-audio.md",
  },
  {
    pattern: /\bPrimalPhysicsSolver\b/,
    name: "Workspace.PrimalPhysicsSolver / Enum.PrimalPhysicsSolver",
    replacement: "nothing in scripts (NextGenerationPhysicsSolver is a Studio setting)",
    why: "Workspace.PrimalPhysicsSolver and its enum were removed from the engine at v746, so reading either raises an error.",
    instead: "Remove the line; the physics solver rollout is a place setting, not script-controlled.",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: /:LoadCharacter(?:WithHumanoidDescription)?\s*\(/,
    name: "Player:LoadCharacter() / LoadCharacterWithHumanoidDescription()",
    replacement: "LoadCharacterAsync() / LoadCharacterWithHumanoidDescriptionAsync()",
    why: "Both are the pre-Async names of calls that yield, and the engine API dump marks them deprecated.",
    instead: "Player:LoadCharacterAsync() or Player:LoadCharacterWithHumanoidDescriptionAsync().",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: /:ApplyDescription(?:Reset)?\s*\(/,
    name: "Humanoid:ApplyDescription() / ApplyDescriptionReset()",
    replacement: "ApplyDescriptionAsync() / ApplyDescriptionResetAsync()",
    why: "Both are the pre-Async names of calls that yield, and the engine API dump marks them deprecated.",
    instead: "Humanoid:ApplyDescriptionAsync() or Humanoid:ApplyDescriptionResetAsync(), wrapped in pcall.",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: /:IsInGroup\s*\(/,
    name: "Player:IsInGroup()",
    replacement: "Player:IsInGroupAsync()",
    why: "It is the pre-Async name for a web call, so it gives the caller no hint that the call can fail.",
    instead: "Player:IsInGroupAsync(), wrapped in pcall, with a failed check kept apart from a no.",
    read: "currency/cloud-data-publishing.md",
  },
  {
    pattern: /:GetFriendsOnline\s*\(/,
    name: "Player:GetFriendsOnline()",
    replacement: "Player:GetFriendsOnlineAsync()",
    why: "It is the pre-Async name for a web call, and the engine API dump marks it deprecated.",
    instead: "Player:GetFriendsOnlineAsync(), wrapped in pcall.",
    read: "currency/cloud-data-publishing.md",
  },
  {
    pattern: /:[Ff]indPartOnRay(?:WithIgnoreList|WithWhitelist)?\s*\(/,
    name: "WorldRoot:FindPartOnRay*()",
    replacement: "WorldRoot:Raycast() with RaycastParams",
    why: "The Ray-based queries are deprecated, and each variant hard-codes one way of filtering.",
    instead: "WorldRoot:Raycast(origin, direction, params), with the filter set on a RaycastParams.",
    read: "currency/engine-physics-world.md",
  },
  {
    pattern: /\.VIPServer(?:Owner)?Id\b/,
    name: "DataModel.VIPServerId / VIPServerOwnerId",
    replacement: "DataModel.PrivateServerId / PrivateServerOwnerId",
    why: "Both are deprecated old names, and the engine API dump points each one at its PrivateServer name.",
    instead: "game.PrivateServerId and game.PrivateServerOwnerId.",
    read: "currency/cloud-data-publishing.md",
  },
  {
    pattern: /\.CollisionGroupId\b/,
    name: "BasePart.CollisionGroupId",
    replacement: "BasePart.CollisionGroup",
    why: "Numeric collision group IDs are deprecated in the engine API dump in favor of named collision groups.",
    instead: "BasePart.CollisionGroup set to the registered group name string.",
    read: "currency/engine-physics-world.md",
  },
  ...[
    [String.raw`${S("PhysicsService")}:CreateCollisionGroup\s*\(`, "PhysicsService:CreateCollisionGroup()", "PhysicsService:RegisterCollisionGroup()", "currency/engine-physics-world.md"],
    [String.raw`${S("PhysicsService")}:RemoveCollisionGroup\s*\(`, "PhysicsService:RemoveCollisionGroup()", "PhysicsService:UnregisterCollisionGroup()", "currency/engine-physics-world.md"],
    [String.raw`${S("PhysicsService")}:SetPartCollisionGroup\s*\(`, "PhysicsService:SetPartCollisionGroup()", "BasePart.CollisionGroup set to the group name", "currency/engine-physics-world.md"],
    [String.raw`${S("PhysicsService")}:GetCollisionGroup(?:Id|Name)\s*\(`, "PhysicsService:GetCollisionGroupId() / GetCollisionGroupName()", "group names, read from BasePart.CollisionGroup", "currency/engine-physics-world.md"],
    [String.raw`${S("PhysicsService")}:GetCollisionGroups\s*\(`, "PhysicsService:GetCollisionGroups()", "PhysicsService:GetRegisteredCollisionGroups()", "currency/engine-physics-world.md"],
    [String.raw`${S("PhysicsService")}:CollisionGroupContainsPart\s*\(`, "PhysicsService:CollisionGroupContainsPart()", "a comparison with BasePart.CollisionGroup", "currency/engine-physics-world.md"],
    [String.raw`${S("MarketplaceService")}:GetProductInfo\s*\(`, "MarketplaceService:GetProductInfo()", "MarketplaceService:GetProductInfoAsync(), wrapped in pcall", "currency/cloud-data-publishing.md"],
    [String.raw`${S("MarketplaceService")}:PlayerOwnsAsset\s*\(`, "MarketplaceService:PlayerOwnsAsset()", "MarketplaceService:PlayerOwnsAssetAsync(), wrapped in pcall", "currency/cloud-data-publishing.md"],
    [String.raw`${S("MarketplaceService")}:PlayerOwnsBundle\s*\(`, "MarketplaceService:PlayerOwnsBundle()", "MarketplaceService:PlayerOwnsBundleAsync() on the server, wrapped in pcall", "currency/cloud-data-publishing.md"],
    [String.raw`:(?:GetHumanoidDescriptionFrom(?:UserId|OutfitId)|CreateHumanoidModelFrom(?:UserId|Description))\s*\(`, "Players:GetHumanoidDescriptionFrom*() / CreateHumanoidModelFrom*()", "the same method with the Async suffix, wrapped in pcall", "currency/engine-physics-world.md"],
    [String.raw`${S("Players")}:(?:playerFromCharacter|getPlayers|players)\s*\(`, "Players:playerFromCharacter() / getPlayers() / players()", "Players:GetPlayerFromCharacter() or Players:GetPlayers()", "currency/luau-runtime-task.md"],
    [String.raw`:LoadCharacterBlocking\s*\(`, "Player:LoadCharacterBlocking()", "Player:LoadCharacterAsync()", "currency/engine-physics-world.md"],
    [String.raw`:IsFriendsWith\s*\(`, "Player:IsFriendsWith()", "Player:IsFriendsWithAsync(), wrapped in pcall", "currency/cloud-data-publishing.md"],
    [String.raw`[Hh]umanoid\s*:PlayEmote\s*\(`, "Humanoid:PlayEmote()", "Humanoid:PlayEmoteAsync()", "currency/engine-physics-world.md"],
    [String.raw`:GetTranslatorForPlayer\s*\(`, "LocalizationService:GetTranslatorForPlayer()", "LocalizationService:GetTranslatorForPlayerAsync(), wrapped in pcall", "currency/ui-input-audio.md"],
    [String.raw`${S("BadgeService")}:CheckUserBadgesAsync\s*\(`, "BadgeService:CheckUserBadgesAsync()", "BadgeService:GetUserBadgesAsync(), wrapped in pcall", "currency/cloud-data-publishing.md"],
    [String.raw`${S("MarketplaceService")}:PromptPremiumPurchase\s*\(`, "MarketplaceService:PromptPremiumPurchase()", "MarketplaceService:PromptRobloxSubscriptionPurchase()", "currency/cloud-data-publishing.md"],
    [String.raw`${S("Players")}:GetCharacterAppearanceAsync\s*\(`, "Players:GetCharacterAppearanceAsync()", "Players:GetCharacterAppearanceInfoAsync() for the asset data, wrapped in pcall", "currency/engine-physics-world.md"],
    [String.raw`${S("PathfindingService")}:ComputeRawPathAsync\s*\(`, "PathfindingService:ComputeRawPathAsync()", "PathfindingService:CreatePath(), then Path:ComputeAsync()", "currency/engine-physics-world.md"],
    [String.raw`${S("PathfindingService")}:ComputeSmoothPathAsync\s*\(`, "PathfindingService:ComputeSmoothPathAsync()", "PathfindingService:CreatePath(), then Path:ComputeAsync()", "currency/engine-physics-world.md"],
    [String.raw`\bResetPlayerGuiOnSpawn\b`, "StarterGui.ResetPlayerGuiOnSpawn", "ResetOnSpawn on each ScreenGui", "currency/ui-input-audio.md"],
    [String.raw`\b[Ww]orkspace\.Terrain\s*:(?:SetCells?|GetCell)\s*\(`, "Terrain:SetCell() / SetCells() / GetCell()", "Terrain:FillBlock() or ReadVoxels() / WriteVoxels()", "currency/engine-physics-world.md"],
    [String.raw`:GetFree(?:Models|Decals)\s*\(`, "InsertService:GetFreeModels() / GetFreeDecals()", "the same method with the Async suffix", "currency/engine-physics-world.md"],
    [String.raw`:(?:findFirstChild|isDescendantOf)\s*\(`, "Instance:findFirstChild() / isDescendantOf()", "the PascalCase method: FindFirstChild() or IsDescendantOf()", "currency/luau-runtime-task.md"],
    [String.raw`${S("Debris")}:addItem\s*\(`, "Debris:addItem()", "Debris:AddItem()", "currency/luau-runtime-task.md"],
    [String.raw`\bgame:service\s*\(`, "game:service()", "game:GetService()", "currency/luau-runtime-task.md"],
    [String.raw`:FindPartsInRegion3(?:WithIgnoreList|WithWhiteList)?\s*\(`, "WorldRoot:FindPartsInRegion3*()", "WorldRoot:GetPartBoundsInBox() with OverlapParams", "currency/engine-physics-world.md"],
    [String.raw`:GetModel(?:CFrame|Size)\s*\(`, "Model:GetModelCFrame() / GetModelSize()", "Model:GetPivot() or Model:GetBoundingBox() / GetExtentsSize()", "currency/engine-physics-world.md"],
    [String.raw`[Cc]amera\s*:Interpolate\s*\(`, "Camera:Interpolate()", "TweenService on Camera.CFrame", "currency/engine-physics-world.md"],
    [String.raw`${wordContaining("[Dd]ata[Ss]tore")}:OnUpdate\s*\(`, "GlobalDataStore:OnUpdate()", "MessagingService to announce a change, then a read", "currency/cloud-data-publishing.md"],
    [String.raw`\bFilteringEnabled\b`, "Workspace.FilteringEnabled", "nothing: filtering is always on, so treat every client as untrusted", "currency/engine-physics-world.md"],
    [String.raw`\bHitAndTouchDetectionMode\b`, "AvatarCollisionRules.HitAndTouchDetectionMode", "AvatarCollisionRules.TouchAndQueryDetectionMode", "currency/engine-physics-world.md"],
    [String.raw`\b(?:PromptPhoneBook|CanSendCallInviteAsync|CallInviteStateChanged|PhoneBookPromptClosed|OnCallInviteInvoked)\b`, "SocialService call invites and phone book", "nothing: Roblox lists no replacement, so remove the flow", "currency/cloud-data-publishing.md"],
  ].map(([source, name, replacement, read]) => ({
    pattern: new RegExp(source),
    name,
    replacement,
    why: "The engine API dump tags it Deprecated, so it gets no fixes and may stop working.",
    instead: `${replacement}.`,
    read,
  })),
  ...[
    ["FireCustomEvent", "AnalyticsService:LogCustomEvent()"],
    ["FireEvent", "AnalyticsService:LogCustomEvent(), LogEconomyEvent(), or LogProgressionEvent()"],
    ["FireInGameEconomyEvent", "AnalyticsService:LogEconomyEvent()"],
    ["FireLogEvent", "AnalyticsService:LogCustomEvent()"],
    ["FirePlayerProgressionEvent", "AnalyticsService:LogProgressionEvent()"],
  ].map(([member, replacement]) => ({
    pattern: new RegExp(`${serviceReceiverPattern("AnalyticsService")}:${member}\\s*\\(`),
    name: `AnalyticsService:${member}()`,
    replacement,
    why:
      "The engine API dump marks the Fire* analytics calls deprecated. The Log* families replace " +
      "them, and those are what the Creator Hub analytics dashboards are built on.",
    instead: `${replacement}, called from the server.`,
    read: "growth-apis.md",
  })),
];

const BUILTIN_HAZARDS = [
  {
    pattern: /:InvokeClient\s*\(/,
    name: "RemoteFunction:InvokeClient()",
    why:
      "a client that returns nothing yields the calling server thread forever, and a client that " +
      "errors or disconnects rethrows on the server. Fire a RemoteEvent and let the client reply " +
      "on a second one",
    explainWhy:
      "The server pays for whatever the client does. Roblox documents three outcomes: an error " +
      "on the client is rethrown on the server, a client that disconnects mid-invocation throws, " +
      "and a client that returns nothing yields the calling server thread forever. The last one " +
      "has no timeout and no recovery, and an exploiter can trigger it deliberately.",
    instead:
      "RemoteEvent:FireClient() with the client replying on a second RemoteEvent, so a client " +
      "that never answers costs the server nothing.",
    read: "patterns/network.md",
  },
  {
    pattern: /\bAllowedExternalLinkReferences\b/,
    name: "PolicyInfo.AllowedExternalLinkReferences",
    why:
      "it returns an empty list, because links, handles, and invites inside an experience are " +
      "banned for every player; point players to the experience page instead",
    explainWhy:
      "Roblox emptied this list when it banned off-platform links inside experiences. Code that " +
      "waits for it to allow a platform shows nothing, and code that shows a link anyway breaks " +
      "the Community Standards. The only allowed form is text pointing to the social links on " +
      "the experience own page, which only age-checked users 16 and older can see.",
    instead:
      'Remove the link UI, or replace it with text such as "Check out our social media links on ' +
      "our game's page\".",
    read: "monetization-policy.md",
  },
];

export const CONTEXT_ERRORS = [
  {
    suffix: /(?:^|[./\\])ServerScriptService[./\\]|\.server\.luau?$/i,
    runContext: "server",
    side: "a server Script",
    members: [
      [/\.LocalPlayer\b/, "Players.LocalPlayer", "it is nil on the server; take the player from the event that fired"],
      [/\bgame\s*\.\s*UserInputService\b/, "UserInputService", "input is client-only; send the result over a remote instead"],
    ],
  },
  {
    suffix:
      /(?:^|[./\\])(?:StarterPlayer[./\\]Starter(?:Player|Character)Scripts|StarterGui|StarterPack|Players[./\\][^./\\]+[./\\]Player(?:Scripts|Gui))[./\\]|\.client\.luau?$/i,
    runContext: "client",
    side: "a LocalScript",
    members: [
      [/\bgame\s*\.\s*DataStoreService\b/, "DataStoreService", "data stores are server-only; go through a remote"],
      [/\bgame\s*\.\s*MemoryStoreService\b/, "MemoryStoreService", "memory stores are server-only; go through a remote"],
      [/\bgame\s*\.\s*MessagingService\b/, "MessagingService", "cross-server messaging is server-only"],
      [
        /\bgame\s*\.\s*AnalyticsService\b/,
        "AnalyticsService",
        "analytics events count only when the server sends them, and GetPlayerSegmentsAsync throws on the client",
      ],
      [/\bgame\s*\.\s*ServerStorage\b/, "ServerStorage", "it does not replicate, so the client sees nothing"],
      [/\bgame\s*\.\s*ServerScriptService\b/, "ServerScriptService", "it does not replicate, so the client sees nothing"],
    ],
  },
];

export const DEPRECATED = BUILTIN_DEPRECATED.map((d) => [d.pattern, d.name, d.replacement, d.status ?? "deprecated"]);

export const HAZARDS = BUILTIN_HAZARDS.map((h) => [h.pattern, h.name, h.why]);

/**
 * Returns the set of built-in deprecated rule names shipped in the static catalog.
 */
export function builtinDeprecatedNames() {
  return new Set(BUILTIN_DEPRECATED.map((d) => d.name));
}

export const EXPLANATIONS = {
  ...Object.fromEntries(
    BUILTIN_DEPRECATED.map((d) => [d.name, { why: d.why, instead: d.instead, read: d.read }]),
  ),
  ...Object.fromEntries(
    BUILTIN_HAZARDS.map((h) => [h.name, { why: h.explainWhy, instead: h.instead, read: h.read }]),
  ),
  "DataStore:UpdateAsync() callback": {
    serious: true,
    why:
      "Roblox explicitly aborts or restarts a DataStore:UpdateAsync() transform callback that yields, " +
      "risking dropped writes or race conditions under concurrent updates.",
    instead:
      "Perform all yielding work before or after UpdateAsync(), keeping the transform callback synchronous.",
    read: "patterns/data.md",
  },
  "MarketplaceService.ProcessReceipt": {
    why:
      "MarketplaceService.ProcessReceipt is a single callback property across the entire server. Assigning " +
      "it in multiple files silently overwrites the earlier handler and drops developer product grants.",
    instead: "Assign MarketplaceService.ProcessReceipt in one central server module that dispatches by ProductId.",
    read: "monetization-policy.md",
  },
  "ProcessReceipt grants without the player": {
    serious: true,
    why:
      "Roblox closes the receipt for good once the handler reports it as granted. A handler that does so when " +
      "the player already left takes the Robux and gives nothing.",
    instead: "Return NotProcessedYet when the player is missing. Roblox calls the handler again when they rejoin.",
    read: "monetization-policy.md",
  },
  "ProcessReceipt never refuses": {
    serious: true,
    why:
      "A handler whose every answer is granted also closes the receipt when the grant or the save failed, and " +
      "Roblox never offers that purchase again.",
    instead:
      "Return the granted decision only after the grant is saved, and NotProcessedYet when the player left, " +
      "their data is not loaded, or the save failed.",
    read: "monetization-policy.md",
  },
  "ProcessReceipt returns nothing": {
    serious: true,
    why: "Without a decision the receipt stays open, so Roblox calls the handler again and the player can get the item twice.",
    instead: "End every path with a decision: granted after the grant is saved, NotProcessedYet otherwise.",
    read: "monetization-policy.md",
  },
  "DataStore:SetAsync() on player data": {
    serious: true,
    why:
      "SetAsync writes without looking at what is stored. When two servers hold the same player for a moment, " +
      "or the load failed and left a default, the newer progress is overwritten.",
    instead: "UpdateAsync, which reads and writes in one step, or a session-locking library such as ProfileStore.",
    read: "patterns/data.md",
  },
  "UpdateAsync ignores the stored data": {
    serious: true,
    why:
      "UpdateAsync protects a save only when the callback looks at what is stored. When a player changes servers, " +
      "the old server can otherwise write its copy over newer progress or a purchase.",
    instead:
      "A callback that returns nil when another session owns the key, with the lock in the key metadata, or one that " +
      "changes the value it receives. ProfileStore does this for you.",
    read: "templates.md",
  },
  "DataStore call without pcall": {
    serious: true,
    why:
      "Every data store request can fail, and the error stops the rest of the function. A failed load then " +
      "leaves the player without data, and a failed save loses it without a trace.",
    instead: "Wrap the call in pcall, retry with backoff, and never save a player whose load failed.",
    read: "patterns/data.md",
  },
  "PlayerRemoving save without BindToClose": {
    serious: true,
    why:
      "On shutdown the server can stop before the saves started by PlayerRemoving finish, so the last players " +
      "in it lose their progress.",
    instead: "Add game:BindToClose() that saves every remaining player in parallel and waits for all of them.",
    read: "patterns/data.md",
  },
  "BindToClose ends before a save": {
    serious: true,
    why:
      "The server closes as soon as BindToClose returns. A save that is only spawned, or that PlayerRemoving " +
      "already started, is then cut off and the player loses progress.",
    instead: "Add one to a counter before each save, subtract it after, and let BindToClose wait until the counter is zero.",
    read: "templates.md",
  },
  "Unchecked client value": {
    serious: true,
    why:
      "An exploiter can send any value through a remote. A negative number or NaN turns a price into income, " +
      "and a chosen key writes to a field you never meant to expose.",
    instead:
      "Let the client send only what it wants, such as an item id. Look the price up on the server, and check " +
      "type, range, and ownership before use.",
    read: "patterns/network.md",
  },
  "RunService connection per player": {
    serious: true,
    why:
      "The connection has no owner that can disconnect it, so it keeps running for every player who ever " +
      "joined or respawned, and the server slows down over hours.",
    instead: "Use one connection that loops over the current players, or keep each one and disconnect it in PlayerRemoving.",
    read: "patterns/lifecycle.md",
  },
  "Player table without cleanup": {
    serious: true,
    why: "A table with the Player as key keeps that instance and its data in memory after the player left.",
    instead: "Set the entry to nil in PlayerRemoving.",
    read: "patterns/lifecycle.md",
  },
  "Section order": {
    why:
      "Every script reads the same way: what it holds, what it can do, then what it does on " +
      "load. Out of order, a reader has to search for the entry point instead of scrolling to it.",
    instead:
      "VARIABLES, then FUNCTIONS, then INITIALIZATION. A section with nothing to put in it is " +
      "left out entirely rather than written as an empty header, and only the order of the " +
      "headers a file does carry is judged.",
    read: "section-layout.md",
  },
  "Function without documentation": {
    advice: "Say above it what the function is for, in at most 3 lines",
    why: "A reader who only calls the function should not have to read its body to learn what it promises.",
    instead: "A comment block right above the function, about its purpose and never about its steps.",
    read: "section-layout.md",
  },
  "Function without types": {
    advice: "Give every parameter and the return value a type, and unknown to a value from a client",
    why: "Without a type, the checker accepts every call, and a wrong argument shows up only while the game runs.",
    instead: "A type on each parameter and on the return value. This needs no --!strict header.",
    read: "module-design.md",
  },
  "Comment inside a function": {
    advice: "Say it with a name or a constant, or move the reason into the block above the function",
    why: "A note beside a statement goes out of date when the statement changes, and a good name does not.",
    instead: "A clear name, a named constant, or a small function. The reason goes into the block above.",
    read: "section-layout.md",
  },
  "Blank line after a header": {
    advice: "Put the first line of the group right under its header",
    why: "The same spacing in every script lets a reader find a group without searching for it.",
    instead: "The first line of code, or the next smaller header, directly under the header.",
    read: "section-layout.md",
  },
  "Script without section headers": {
    advice: "Add -- // VARIABLES // --, -- // FUNCTIONS // --, and -- // INITIALIZATION // --, each only when it has content",
    why: "With the same three sections in every script, a reader knows where to find the settings, the rules, and the start.",
    instead: "The three section headers in this order, or the layout the project already uses.",
    read: "section-layout.md",
  },
  "Entry named in the logic": {
    advice: "Loop over the table and read a field, such as kind, so that the next entry needs no edit here",
    why: "When the logic names entries of a table it also loops over, each new entry needs a second edit, and a forgotten one fails without an error.",
    instead: "A field that says what the entry reacts to, and logic that reports what happened, such as coins earned.",
    read: "module-design.md",
  },
  "Variables without group headers": {
    advice: "Add the headers that apply: -- | Services | --, Modules, Objects, Configuration, State Management",
    why: "In a long script a reader looks for a setting or a state table by its group.",
    instead: "One header for each group that has content, in the order Services, Modules, Objects, Configuration, State Management.",
    read: "section-layout.md",
  },
  "while true do": {
    serious: true,
    why:
      "A loop that never yields keeps the scheduler from running anything else on its thread, " +
      "and on the server that is every player. One that never exits cannot be stopped either.",
    instead:
      "A task.wait() or another yielding call inside the loop, or a condition that breaks it. " +
      "Periodic work usually belongs on a signal or a timer rather than a spinning loop.",
    read: "style-rules.md",
  },
  "NotCreatable Instance.new()": {
    why: "Abstract and NotCreatable Roblox classes throw at runtime when passed to Instance.new().",
    instead:
      "AssetService:CreateEditableMesh()/CreateEditableImage() or a concrete subclass (Part, MeshPart, PointLight, Model, WeldConstraint, Decal).",
    read: "instances.md",
  },
  "Content property string assignment": {
    why:
      "A raw string is rejected on Content-typed properties; some *Content properties, such as " +
      "MeshPart.MeshContent, cannot be written from scripts at all.",
    instead:
      "Content.fromAssetId(id), Content.fromUri(uri), or Content.none for writable Content properties, " +
      "or AssetService:CreateMeshPartAsync() / a pre-made MeshPart for MeshPart geometry.",
    read: "instances.md",
  },
  ...Object.fromEntries(
    CONTEXT_ERRORS.flatMap(({ side, members }) =>
      members.map(([, name, why]) => [
        name,
        {
          why: `The filename or DataModel path says this file runs in ${side}, and ${why}.`,
          instead:
            "Move the code to the side that owns it and cross with a remote, or rename the file " +
            "if its suffix names the wrong side.",
          read: "style-rules.md",
        },
      ]),
    ),
  ),
};

/**
 * Converts a catalog rule name into its lowercase hyphenated suppression slug.
 */
export function ruleSlug(key) {
  return key
    .toLowerCase()
    .replace(/\(\)/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Resolves a finding string or rule slug to its canonical key in EXPLANATIONS.
 */
export function keyFor(finding) {
  const text = String(finding ?? "");
  const keys = Object.keys(EXPLANATIONS);

  return (
    keys.find((k) => ruleSlug(k) === text.trim()) ??
    keys.sort((a, b) => b.length - a.length).find((k) => text.includes(k)) ??
    null
  );
}

/**
 * Tells whether a finding costs players money, progress, or a working server, unlike a style or
 * deprecation finding.
 */
export function isSerious(finding) {
  return EXPLANATIONS[keyFor(finding)]?.serious === true;
}
