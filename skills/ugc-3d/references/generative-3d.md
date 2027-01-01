# Generating 3D assets with AI

A generator gives a fast first draft, not a finished Roblox asset. Choose it on purpose, cap the face count in the request, settle the licence before you spend anything, and send the result through the intake steps in [blender-workflow.md](blender-workflow.md#intake-for-every-mesh).

Labels: **[Roblox]** official Roblox docs, **[Vendor]** the generator's own docs, licence, or repository, **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a vendor enforces, and never report one above `Advisory`. Parameter names, models, and plans change often: read the vendor's current docs or its bundled agent skill before each integration, and never write a model name into project code from memory.

## When to generate

Take the first row that fits **[Heuristic]**:

| Need | Use |
| :--- | :--- |
| The project or its kit already has it | Reuse the mesh so copies batch |
| Walls, floors, stairs, fences, furniture from simple shapes | Parts, or `generate_procedural_model` |
| A simple prop or background piece | Roblox `generate_mesh` |
| A one-off organic or detailed prop | An external generator, then cleanup |
| Hero assets, modular kits, trim sheets, deforming characters | Model by hand; use a generated mesh only as a blockout or a bake source |

Generated meshes rarely share a grid, a texel density, or a palette, so a map built only from them looks mixed and batches badly. Fix the style first with [asset-styles.md](asset-styles.md), and repeat the same style words and reference image in every prompt.

## Roblox generators

- `generate_mesh` makes a textured mesh from text. The MCP tool takes a text prompt, a hint image, and `maxTriangles` from `12` to `20000`; set the cap low for small props. In Assistant the cap defaults to `10,000`, a selected Part sets the size, and a request takes text or an image, not both **[Roblox]** ([Assistant](https://create.roblox.com/docs/assistant/guide)).
- Procedural models are limited to `50` per rolling `24` hours **[Roblox]**.
- `generate_texture` replaces the source mesh, so duplicate it first. It makes no transparency, and the mesh must stay untouched while it runs **[Roblox]** ([Texture generator](https://create.roblox.com/docs/studio/texture-generator)). Tool behavior and job handling are in `studio-ops` `references/studio-mcp.md`.
- Keep a mesh made with Roblox's generators inside Roblox, and read the current Roblox terms before the user exports it for another platform **[Heuristic]**.
- **During play:** `GenerationService:GenerateModelAsync` generates models from player input. An experience that lets players trigger a generative model must disclose it in the Content Ratings Questionnaire and show a notice **[Roblox]** ([Generative AI](https://create.roblox.com/docs/generative-AI)). Write that code with `eng-luau`.

## External generators

Defaults often exceed Roblox's `20,000` triangles per mesh, so send a cap in every request.

| Tool | Agent access | Face cap | Watch for |
| :--- | :--- | :--- | :--- |
| Meshy | Hosted MCP server at `https://mcp.meshy.ai/mcp`, CLI, REST ([repository](https://github.com/meshy-dev/meshy-mcp-server)) | `target_polycount` with `topology: "triangle"`; a standard model ignores both unless `should_remesh` is `true` | For a face budget, use the Smart Topology model its docs name; reuse one `request_id` when you retry |
| Tripo | `tripo-cli` with a bundled agent skill and `tripo mcp`, REST ([CLI](https://developers.tripo3d.ai/en/docs/cli)) | `-p face_limit=N` when generating | `--face-limit` belongs to `tripo mesh decimate`, a later paid step; options differ by model version |
| Rodin | REST ([specification](https://docs.hyper3d.ai/en/api-specification/rodin-gen2-5.md)) | `quality_override`, at least `500` | `Raw` presets run from `20,000` to `1,000,000` faces; an error can arrive with HTTP `201`, so read the error field; `Shaded` material has baked lighting, so ask for `PBR` |
| TRELLIS.2 | Self-hosted on Linux with a `24` GB NVIDIA GPU ([repository](https://github.com/microsoft/TRELLIS.2)) | `decimation_target` | Its example uses `1,000,000`; it can produce non-manifold geometry |

All **[Vendor]**.

- **Quads count double.** A cap of `10,000` quads imports as about `20,000` triangles. Request triangles, or halve the number.
- **Baked lighting:** turn on the option that removes lighting from the color map where the tool has one; lit albedo looks wrong under Roblox lighting.
- **Rigs:** Meshy's skeleton templates do not include R15 **[Vendor]**. Use Avatar Setup for the R15 rig, the `15` body parts, and attachments **[Roblox]** ([Avatar Setup](https://create.roblox.com/docs/avatar-setup)).
- **Downloads expire.** Save the file as soon as the job ends.

## Spending

Before the first paid job, tell the user the tool, the number of jobs, and the cost, and wait for a yes. Generate one asset, take it through intake, and only then run the batch. Retry a failed call with the same request ID where the tool has one, so a retry is never charged twice.

## Licence gate

Settle every row before the asset goes into a game people can play:

| Question | Known cases |
| :--- | :--- |
| Does this plan allow commercial use? | Meshy's free plan licenses output under CC BY 4.0, which needs credit; paid plans give private output with commercial use **[Vendor]** ([docs](https://docs.meshy.ai/en/webapp/pricing)). For Tripo, read the terms of the user's current plan |
| Does the licence cover every region the game reaches? | The Hunyuan3D 2.1 open-weight licence excludes the European Union, the United Kingdom, and South Korea, and forbids using its output there **[Vendor]** ([licence](https://raw.githubusercontent.com/Tencent-Hunyuan/Hunyuan3D-2.1/main/LICENSE)), so do not ship it in a public experience |
| Is credit required? | Keep a credits screen or list with names; links out of an experience follow `eng-luau` `references/monetization-policy.md` |
| Does it copy a brand, character, or person? | Do not prompt for one. The uploader answers for the rights, whoever or whatever made the mesh |

When an answer is unknown, use the mesh for a private prototype only and say so.

Keep one record per asset: tool, plan, licence, job ID, prompt or reference image, and date.

## Proof

1. The request carried a face cap, and the measured triangle count is at or below it.
2. The intake steps passed, with the numbers in your report.
3. The licence row for each shipped asset is filled in, and the user approved the cost and the upload.
