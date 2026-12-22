/**
 * Points every test process, and the CLI and hook processes it spawns, at an empty cache and
 * offline mode, so results never depend on this machine's synced overlay or the network.
 */

import { join } from "node:path";
import { tmpdir } from "node:os";

process.env.ROBLOX_OPTIMUM_CACHE_DIR = join(tmpdir(), `roblox-optimum-test-cache-${process.pid}`);
process.env.ROBLOX_OPTIMUM_OFFLINE = "1";
