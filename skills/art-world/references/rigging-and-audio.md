# Animation constraints, IK rigging, and spatial audio

Follow engine-current rigging and modular audio graphs so R15 upgrades and spatial mixes stay reliable.

## Character rigging and Avatar Joint Upgrade

- **R15 vs R6:** layered clothing and `WrapLayer` accessories require R15 (15 body mesh parts). `Rig Generator` inserts R6 or R15 base rigs; `Avatar Setup` can auto-rig and add cages to incomplete humanoid meshes.
- **Joint class neutrality (`AnimationConstraint`):** Roblox's Avatar Joint Upgrade transitions R15 character joints from `Motor6D` to `AnimationConstraint` (while R6 and standalone legacy NPCs retain `Motor6D`). Never hardcode `Motor6D` assumptions when traversing character rigs:
  - Inspect joint class via `IsA("AnimationConstraint")` or `IsA("Motor6D")`.
  - Apply procedural offsets to `AnimationConstraint.Transform` inside `RunService:BindToSimulation()`, not `RenderStepped`.
- **Non-Humanoid rigs:** place an `AnimationController` with a child `Animator`, and load clips via `Animator:LoadAnimation()` (never deprecated `Humanoid:LoadAnimation()` or `AnimationController:LoadAnimation()`).
- **Procedural IK:** attach `IKControl` to an `Animator` rig for foot planting, look-at, or hand reach outside baked keyframes.

## Animation authoring and permissions

- **Save vs Publish:** clicking Save in Animation Editor stores a local `KeyframeSequence` backup in `ServerStorage`; clicking Publish to Roblox creates the live asset ID.
- **Group ownership:** for group-owned experiences, set Creator to the owning group when publishing animations, or share individual animation permissions via Creator Dashboard (`Collaborators` / `Experiences`).
- **Default character overrides:** name the final keyframe `End` (case-sensitive) when replacing default run, jump, or climb cycles.
- **Curve Editor conversion:** opening Curve Editor converts `KeyframeSequence` (quaternion interpolation) to `CurveAnimation` (Euler angles by default) and strips redundant intermediate keys (`3+` identical consecutive keys) and default-only tracks.
- **Export cap:** only one animation track exports per mesh/model file; export separate animation clips individually.

## Spatial audio with modular Audio API

Use modular audio objects and `Wire` routing instead of legacy `Sound` and `SoundGroup` hierarchies:

| Topology | Required instances | Wiring |
| :--- | :--- | :--- |
| 2D UI or music | `AudioPlayer`, `AudioDeviceOutput`, 1 `Wire` | `AudioPlayer` -> `AudioDeviceOutput` |
| 3D spatial sound | `AudioPlayer`, `AudioEmitter`, `AudioListener`, `AudioDeviceOutput`, 2 `Wire`s | `AudioPlayer` -> `AudioEmitter` (spatialized) -> `AudioListener` -> `AudioDeviceOutput` |

- **Attenuation and filtering:** shape falloff with `AudioEmitter:SetDistanceAttenuation()` (the `DistanceAttenuation` property is not scriptable) and restrict which listeners hear an emitter via `AudioEmitter.AudioInteractionGroup`.
- **Mixing and ducking:** route multiple `AudioPlayer` streams through `AudioFader` for category volume buses (SFX, Music, Voice) and insert `AudioCompressor` to duck background music under speech or boss cues.
- **TTS and Voice:** `AudioTextToSpeech` enforces a 300-character limit per request. Voice chat supports 13+ age-checked users in places of `<= 100` players, and outside the supported countries it needs ID verification; set `VoiceChatService.UseAudioApi = Enum.AudioApiRollout.Enabled` and use `AudioDeviceInput:SetUserIdAccessList()` for team-scoped voice channels.
- **Asset upload limits and licensing:** single-track `.mp3`, `.ogg`, `.wav`, or `.flac`, under 20 MB, under 7 minutes, max 48 kHz (mono, 2.0, 3.0, or 5.1). Monthly upload quota: 2,000 per 30 days (ID-verified) or 100 (unverified). All audio starts Private; grant experience permissions in Creator Dashboard. Creator Store music is licensed for use inside Roblox only.
