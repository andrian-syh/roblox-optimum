/**
 * Finds Blender and runs Python scripts in it without a window.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const WINDOWS_HOME = "C:/Program Files/Blender Foundation";
const FLAGS = ["--background", "--factory-startup", "--disable-autoexec", "--offline-mode", "--python-exit-code", "1", "--python"];

/** Returns the executable named in BLENDER, the one on the PATH, or one from the default folder on Windows. */
export function findBlender() {
  const installed = existsSync(WINDOWS_HOME) ? readdirSync(WINDOWS_HOME).map((name) => join(WINDOWS_HOME, name, "blender.exe")) : [];
  return [process.env.BLENDER, "blender", ...installed].find((file) => file && spawnSync(file, ["--version"]).status === 0);
}

/** Runs a script and returns what it printed. Throws with the last lines when the script fails. */
export function runBlender(blender, script, ...args) {
  const { status, stdout, stderr } = spawnSync(blender, [...FLAGS, script, "--", ...args], { encoding: "utf8", timeout: 180_000 });
  if (status === 0) return stdout;
  throw new Error(`${script} failed: ${`${stdout}${stderr}`.trim().split("\n").slice(-6).join("\n")}`);
}
