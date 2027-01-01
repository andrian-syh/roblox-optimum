#!/usr/bin/env node
/**
 * Plants faults in one empty local place and confirms that check_build and check_screen name each
 * one, and stay quiet about pieces that only look like faults. It costs nothing and leaves the
 * place as it was.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { connect, findTestPlace, inPlace } from "./3d/studio.mjs";
import { checkBuild, checkScreen } from "../scripts/lib/mcp/studio-checks.mjs";

const SCREENS = readFileSync(new URL("./screens.luau", import.meta.url), "utf8");

/** What the town of place.luau holds when it is built with faults. */
const TOWN = [/hangs in the air.*\(6\)/, /flickers.*\(6\)/, /falls when the game starts.*\(12\)/, /two parts in one place.*\(8\)/, /20 lights cast shadows/];

/** The planted piece and the words of the finding that has to name it. */
const FAULTS = {
  CutOff: "is cut off",
  TooWide: "is cut off",
  TooSmall: "smaller than 44 px",
  BuyOver: "two buttons share a spot",
  TitleOver: "two texts lie on each other",
  Spills: "larger than its box",
  NoRoom: "larger than its box",
  Faint: "too little contrast",
  NewObject: "text of a new object",
  TooTiny: "too small to read",
  Pushy: "presses players to buy",
  NoSize: "has no size",
  NoImage: "did not load",
  Behind: "hides other pieces",
  HalfHidden: "hides other pieces",
  DeadEnd: "nobody can scroll",
  Emoji: "emoji as an icon",
  UnderTopBar: "top bar",
  OverWorld: "some backgrounds only",
  OnArt: "no number can judge",
  OnJump: "jump button",
};

/** Splits a report into its findings, each a heading with the lines below it. */
const findings = (report) => report.split(/\n(?=FIX|LOOK)/).slice(1);

const studio = await connect();
const plant = async (action) => {
  const studio_id = await findTestPlace(studio);
  await studio.call("execute_luau", { studio_id, datamodel_type: "Edit", code: `local ACTION = "${action}"\n${SCREENS}` });
};

const kept = await inPlace(studio, "keep");
try {
  await inPlace(studio, "town", true);
  const broken = await checkBuild({ container: "Map" });
  for (const line of TOWN) assert.match(broken, line);
  await inPlace(studio, "restore", kept);
  await inPlace(studio, "town", false);
  assert.match(await checkBuild({ container: "Map" }), /No faults found/);
  console.log("check_build: every planted fault named, nothing else");

  await plant("faults");
  const faulty = await checkScreen();
  for (const [piece, words] of Object.entries(FAULTS)) {
    assert.ok(findings(faulty).some((finding) => finding.includes(words) && finding.includes(piece)), `${piece} is missing under "${words}":\n${faulty}`);
  }
  await plant("lookalikes");
  assert.deepEqual(findings(await checkScreen()), []);
  console.log("check_screen: every planted fault named, nothing else");
} finally {
  await plant("none");
  await inPlace(studio, "restore", kept);
  studio.close();
}
