# Lighting, atmosphere, sky, and post-processing

Lighting sets the mood, leads the player, and costs the most when shadows multiply. Choose the lighting style with the art style, light each area for one direction and one mood, and keep shadow-casting lights few. Effect budgets live in [streaming-and-vfx.md](streaming-and-vfx.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or established reference, **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Global lighting

All **[Roblox]** ([Lighting](https://create.roblox.com/docs/reference/engine/classes/Lighting), [Lighting guide](https://create.roblox.com/docs/environment/lighting)):

- `LightingStyle.Realistic` gives the most advanced shadows, and `ShadowSoftness` works only there; `LightingStyle.Soft` suits stylized art.
- `PrioritizeLightingQuality = true` keeps shadow and shader quality as the graphics level drops; `false` keeps view distance instead.
- `Lighting.Technology`, `Outlines`, and `ShadowColor` are deprecated; set the style and priority instead.
- `Ambient` tints everything; `OutdoorAmbient` tints only outdoor areas.
- `EnvironmentDiffuseScale` defaults to `0`. When you raise it or `EnvironmentSpecularScale` for PBR and metal surfaces, lower `Ambient` and `OutdoorAmbient` so scenes do not wash out.
- Shadow quality falls automatically with the graphics level, and shadows turn off below level `4`.

## Order and starting points

Set the global light first, then light that shows the way, then light that gameplay needs, and the mood last **[Standard]** ([Lighting](https://book.leveldesignbook.com/process/lighting)). Do it at the blockout, because light changes what the layout says.

Three looks with the numbers Roblox publishes, all with `LightingStyle.Realistic` **[Roblox]**. Start from one, then compare in your place:

| Look | Settings |
| :--- | :--- |
| Warm room ([indoor](https://create.roblox.com/docs/tutorials/use-case-tutorials/lighting/enhance-indoor-environments)) | `ClockTime` `15.6`, `Ambient` `83, 70, 57`, `ExposureCompensation` `0.5`, `Atmosphere.Density` `0.5` |
| Late afternoon outdoors ([outdoor](https://create.roblox.com/docs/tutorials/use-case-tutorials/lighting/enhance-outdoor-environments)) | `ClockTime` `17`, `Ambient` and `OutdoorAmbient` `156, 136, 176`, `Atmosphere.Density` `0.272`, `Haze` `1` |
| Cold sea ([global lighting](https://create.roblox.com/docs/tutorials/curriculums/core/building/customize-global-lighting)) | `ClockTime` `9`, `Ambient` `16, 16, 16`, `OutdoorAmbient` `134, 158, 190`, `Atmosphere.Density` `0.375` |

- Raise a dark scene with `ExposureCompensation` instead of `Brightness`, which makes shadows murky **[Roblox]** (indoor sample).
- Give every strong colored light a source that players can see, such as a lamp, a fire, or a window **[Heuristic]**.

## Atmosphere, sky, and clouds

- `Atmosphere` sets `Density`, `Offset`, `Color`, `Decay`, `Glare`, `Haze`, and `StartDistance` (how far fog waits before building) **[Roblox]** ([Atmosphere](https://create.roblox.com/docs/environment/atmosphere)). `Glare` needs `Haze` above `0`, and `Decay` needs both.
- Atmosphere density is the cheapest way to hide the far edge of a map and to separate foreground from background **[Heuristic]**.
- `Sky` takes six face textures and a `SkyboxOrientation`; the sun and moon can be removed **[Roblox]**.
- `Clouds` render only when parented under `Terrain`, and they drift with `Workspace.GlobalWind` **[Roblox]**.

## Local lights

- `PointLight`, `SpotLight`, and `SurfaceLight` reach at most `120` studs, and a `SpotLight` angle at most `180` degrees **[Roblox]** (probed in Studio).
- Shadows cost the most: turn off `Shadows` on lights that do not need them, keep range and angle tight, avoid shadows from moving objects, and light rooms with a few broad lights instead of many small ones **[Roblox]** ([Improve performance](https://create.roblox.com/docs/performance-optimization/improve)).
- Under `Realistic`, outdoor light leaks through thin walls. Enclose interiors with parts at least `1` stud thick; Roblox's sample uses `2.5` **[Roblox]** ([Enhance indoor environments](https://create.roblox.com/docs/tutorials/use-case-tutorials/lighting/enhance-indoor-environments)).

## Post-processing

- `BloomEffect`, `ColorCorrectionEffect`, `ColorGradingEffect` (`TonemapperPreset` `Default` or `Retro`), `DepthOfFieldEffect`, `SunRaysEffect`, and `BlurEffect` apply to everyone under `Lighting` and to one player under `Camera` **[Roblox]** ([Post-processing](https://create.roblox.com/docs/environment/post-processing-effects)).
- Some effects show only at high graphics levels, so judge the look at both the lowest and the highest level **[Roblox]**.
- Grade once per mood with `ColorCorrectionEffect` instead of tinting every material **[Heuristic]**.
- Keep depth of field and heavy bloom off during fast gameplay, where they blur what the player needs to read **[Heuristic]**.

## Wayfinding with light and color

- Light the goal or path more brightly than its surroundings, and give each area or team a signature color near its landmarks; Roblox's environment art sample colors spawn walls per team **[Roblox]** ([Construct your world](https://create.roblox.com/docs/tutorials/curriculums/environmental-art/construct-your-world)).
- Keep one key light direction per area so shadows point the same way **[Heuristic]**.

## Day and night

Roblox publishes no cost figure for changing `ClockTime` every frame. Change it in small steps on a timer from one script, swap `Atmosphere` and post-effect settings at a few key times instead of every frame, and measure the transition in MicroProfiler **[Heuristic]**.

## Proof

1. View every area at the lowest and highest graphics level and confirm the route and goals stay readable at both.
2. From inside each interior under `Realistic`, look at the walls and corners for leaking light.
3. Count lights with `Shadows` on in the busiest view and record frame time in MicroProfiler (`Ctrl+F6`) before and after trimming them.
