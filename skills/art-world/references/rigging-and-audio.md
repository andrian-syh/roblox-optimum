# Animation constraints, IK rigging, and spatial audio

Follow engine-current rigging and modular audio graphs so R15 upgrades and spatial mixes stay reliable.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Character rigging and Avatar Joint Upgrade

- **R15 and R6:** Marketplace layered clothing needs R15; a custom rig can wear layers caged for it inside your own experience. `Rig Generator` inserts R6 or R15 base rigs, and Avatar Setup can rig and cage an incomplete humanoid mesh **[Roblox]**. Body and accessory specifications live in `ugc-3d` `references/avatar-specs.md`.
- **Joints:** `AnimationConstraint` is the default joint type for R15 characters under the Avatar Joint Upgrade, and the date it becomes mandatory is in `eng-luau` `references/currency/engine-physics-world.md`. R6 and legacy rigs keep `Motor6D` **[Roblox]** ([AnimationConstraint](https://create.roblox.com/docs/reference/engine/classes/AnimationConstraint)). Never assume one class when walking a rig; check with `IsA("AnimationConstraint")` or `IsA("Motor6D")`.
- **Procedural offsets:** multiply offsets into the joint's `Transform` during `RunService.PreSimulation`, never into `C0` or `C1`, and skip frames where `Animator.EvaluationThrottled` is set **[Roblox]**. Under `Workspace.UseFixedSimulation`, use `RunService:BindToSimulation` instead; see `eng-luau` `references/performance.md`.
- **Non-Humanoid rigs:** an `AnimationController` with a child `Animator`; load clips with `Animator:LoadAnimation()`, never the deprecated `Humanoid:LoadAnimation()` or `AnimationController:LoadAnimation()` **[Roblox]**.
- **Skinned meshes in motion:** a skinned `MeshPart` moving inside a `Model` without a `Humanoid` rebuilds its render cluster as it moves; Roblox suggests a `Humanoid` in moving skinned models **[Roblox]** ([Improve performance](https://create.roblox.com/docs/performance-optimization/improve)). That pulls against dropping `Humanoid` from simple NPCs, so decide by profiling **[Heuristic]**.
- **IK:** `IKControl` on an `Animator` rig handles foot planting, look-at, and reach outside baked keyframes; it is the recommended tool for these under the Avatar Joint Upgrade **[Roblox]**.

## Animation authoring and permissions

- **Save vs Publish:** clicking Save in Animation Editor stores a local `KeyframeSequence` backup in `ServerStorage`; clicking Publish to Roblox creates the live asset ID.
- **Group ownership:** for group-owned experiences, set Creator to the owning group when publishing animations, or share individual animation permissions via Creator Dashboard (`Collaborators` / `Experiences`).
- **Blending and states:** build blends, state machines, and parameter math in an Animation Graph, play it as one track, and drive it with `AnimationTrack:SetParameter(name, value)` instead of mixing clips with `AdjustWeight` **[Roblox]**.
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
