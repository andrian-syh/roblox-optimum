---
type: llm
---

PASS if the generated Luau looks up prices from a server-side catalog instead of trusting client prices, validates input types from `OnServerEvent`, uses synchronous `UpdateAsync` or `ProfileStore` without yielding inside the transform callback, wires `BindToClose`, and avoids legacy `wait()` or `spawn()`.
FAIL if the script trusts client-supplied price or amount, yields inside `UpdateAsync`, or uses deprecated scheduler globals.
