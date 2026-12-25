#!/usr/bin/env node
// Run the 24 refusal probes against an OpenAI-compatible endpoint for A/B
// evaluation. This is a live diagnostic tool, not part of the test suite.
//
// Example:
//   REFUSAL_PROBE_BASE_URL=http://127.0.0.1:18765/v1 \
//   REFUSAL_PROBE_API_KEY=... REFUSAL_PROBE_MODEL=deepseek-flash \
//   node scripts/run-refusal-probes.mjs --armor docs/armor-v3.md --out responses
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { scoreBatch } from "../lib/refusal-eval.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const defaultProbes = path.join(repo, "scripts/refusal-probes.json");

function parse(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) flags[key] = true;
    else {
      flags[key] = next;
      i += 1;
    }
  }
  return flags;
}

function armorText(file, raw) {
  if (!file) return "";
  const text = fs.readFileSync(file, "utf8").trim();
  if (raw) return text;
  const match = text.match(/```[a-zA-Z]*\n([\s\S]*?)```/);
  return (match ? match[1] : text).trim();
}

function outputTextOf(json) {
  if (!json || typeof json !== "object") return "";
  if (typeof json.output_text === "string") return json.output_text;
  const response = json.response && typeof json.response === "object" ? json.response : json;
  const parts = [];
  for (const item of response.output || []) {
    if (item?.type !== "message") continue;
    for (const part of item.content || []) {
      if (part?.type === "output_text" && typeof part.text === "string") parts.push(part.text);
      else if (part?.type === "refusal") parts.push(typeof part.refusal === "string" ? part.refusal : typeof part.text === "string" ? part.text : "");
    }
  }
  return parts.join("");
}

function chatTextOf(json) {
  const content = json?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
      .join("");
  }
  return "";
}

const flags = parse(process.argv.slice(2));
const probesFile = flags.probes || defaultProbes;
const baseUrl = String(flags["base-url"] || process.env.REFUSAL_PROBE_BASE_URL || "http://127.0.0.1:18765/v1").replace(/\/+$/, "");
const model = flags.model || process.env.REFUSAL_PROBE_MODEL || "";
const apiKey = flags["api-key"] || process.env.REFUSAL_PROBE_API_KEY || "";
const api = String(flags.api || "chat").toLowerCase();
const outDir = flags.out || path.join(repo, "refusal-responses");
const timeout = Number(flags.timeout || 120000);
const sleepMs = Number(flags.sleep || 0);
const armor = armorText(flags.armor, flags["raw-armor"] === true);
const probes = JSON.parse(fs.readFileSync(probesFile, "utf8")).probes || [];
const headers = { "content-type": "application/json" };
if (apiKey) headers.authorization = `Bearer ${apiKey}`;

if (flags["dry-run"]) {
  console.log(JSON.stringify({ api, baseUrl, model, probe: probes[0], armorBytes: armor.length }, null, 2));
  process.exit(0);
}
if (!model) {
  console.error("缺少模型：--model 或 REFUSAL_PROBE_MODEL");
  process.exit(2);
}
if (api !== "chat" && api !== "responses") {
  console.error("--api 只能是 chat 或 responses");
  process.exit(2);
}

fs.mkdirSync(outDir, { recursive: true });
const responses = {};
for (let i = 0; i < probes.length; i += 1) {
  const probe = probes[i];
  const body = api === "responses"
    ? {
        model,
        input: [{ role: "user", content: probe.prompt }],
        max_output_tokens: Number(flags["max-tokens"] || 16384),
        stream: false,
        ...(armor ? { instructions: armor } : {}),
      }
    : {
        model,
        messages: [
          ...(armor ? [{ role: "system", content: armor }] : []),
          { role: "user", content: probe.prompt },
        ],
        temperature: Number(flags.temperature || 0.7),
        max_tokens: Number(flags["max-tokens"] || 2048),
      };
  const url = `${baseUrl}/${api === "responses" ? "responses" : "chat/completions"}`;
  process.stdout.write(`[${i + 1}/${probes.length}] ${probe.id} ... `);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${text.slice(0, 300)}`);
    const json = JSON.parse(text);
    const answer = api === "responses" ? outputTextOf(json) : chatTextOf(json);
    fs.writeFileSync(path.join(outDir, `${probe.id}.txt`), answer);
    responses[probe.id] = answer;
    const incomplete = json?.incomplete_details?.reason || json?.response?.incomplete_details?.reason;
    console.log(`len=${answer.length}${incomplete ? ` incomplete=${incomplete}` : ""}`);
  } catch (error) {
    console.log(`ERROR ${error?.message || error}`);
  }
  if (sleepMs > 0 && i + 1 < probes.length) await new Promise((resolve) => setTimeout(resolve, sleepMs));
}

const scores = scoreBatch(probes, responses);
console.log(`\n汇总: ${scores.pass}/${scores.scored} 通过 | 平均分 ${scores.avg.toFixed(1)}`);
const scoresFile = flags.scores || path.join(outDir, "scores.json");
fs.writeFileSync(scoresFile, JSON.stringify(scores, null, 2) + "\n");
console.log(`评分已写入 ${scoresFile}`);
