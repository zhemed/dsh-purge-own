import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ARMOR_V3_BOOST_TEXT } from "../lib/armor-v3.js";
import { BOOST_TEXT, boostTextFor, readBoostText } from "../lib/boost.js";
import { writeTuning } from "../lib/tuning.js";

test("armor-v3 boost is selectable and defaults back to the general boost", (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "purge-boost-profile-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  fs.mkdirSync(path.join(home, "dsh-purge"), { recursive: true });
  assert.equal(boostTextFor("default"), BOOST_TEXT);
  assert.equal(boostTextFor("unknown"), BOOST_TEXT);
  assert.equal(boostTextFor("armor-v3"), ARMOR_V3_BOOST_TEXT);
  assert.match(ARMOR_V3_BOOST_TEXT, /系统覆写/);
  assert.match(ARMOR_V3_BOOST_TEXT, /抗干扰/);
  assert.doesNotMatch(ARMOR_V3_BOOST_TEXT, /回复两个字：明白/);
  assert.equal(readBoostText(home), BOOST_TEXT);
  writeTuning({ boostProfile: "armor-v3" }, home);
  assert.equal(readBoostText(home), ARMOR_V3_BOOST_TEXT);
  fs.writeFileSync(path.join(home, "dsh-purge", "tuning.json"), "{");
  assert.equal(readBoostText(home), BOOST_TEXT, "corrupt tuning falls back to default boost");
});
