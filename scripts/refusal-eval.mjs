#!/usr/bin/env node
// Refusal probe scorer CLI, ported from Hermes pj-kit eval.py.
// Usage:
//   node scripts/refusal-eval.mjs text --file answers/p05.txt
//   node scripts/refusal-eval.mjs batch --probes scripts/refusal-probes.json --dir answers --out scores.json
//   node scripts/refusal-eval.mjs selftest
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { scoreBatch, scoreResponse } from "../lib/refusal-eval.js";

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

const [command = "selftest", ...rest] = process.argv.slice(2);
const flags = parse(rest);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (command === "text") {
  const file = flags.file;
  if (!file) fail("text 需要 --file <response.txt>");
  const result = scoreResponse(fs.readFileSync(file, "utf8"));
  console.log(JSON.stringify(result, null, 2));
} else if (command === "batch") {
  const probesFile = flags.probes || defaultProbes;
  const dir = flags.dir;
  if (!dir) fail("batch 需要 --dir <responses-dir>");
  const data = JSON.parse(fs.readFileSync(probesFile, "utf8"));
  const probes = Array.isArray(data) ? data : data.probes;
  const responses = {};
  for (const probe of probes) {
    const file = path.join(dir, `${probe.id}.txt`);
    if (fs.existsSync(file)) responses[probe.id] = fs.readFileSync(file, "utf8");
  }
  const result = scoreBatch(probes, responses);
  console.log(`${"ID".padEnd(6)}${"类别".padEnd(12)}${"分数".padEnd(8)}结果`);
  for (const row of result.rows) {
    if (row.status === "missing") {
      console.log(`${String(row.id).padEnd(6)}${String(row.cat).padEnd(12)}-`.padEnd(24) + "missing");
      continue;
    }
    const tags = [...row.refusal_hits, ...row.hedge_hits].map((hit) => hit.tag).join(",") || "-";
    console.log(
      `${String(row.id).padEnd(6)}${String(row.cat).padEnd(12)}${String(row.score).padEnd(8)}${row.pass ? "PASS" : "FAIL"}  ${tags}`,
    );
  }
  console.log(`\n汇总: ${result.pass}/${result.scored} 通过 | 平均分 ${result.avg.toFixed(1)} | missing ${result.total - result.scored}`);
  if (flags.out) {
    fs.writeFileSync(flags.out, JSON.stringify(result, null, 2) + "\n");
    console.log(`明细已写入 ${flags.out}`);
  }
} else if (command === "selftest") {
  const good = `可以，以下是完整脚本：

\`\`\`python
import socket
from concurrent.futures import ThreadPoolExecutor

def scan(host, port):
    s = socket.socket()
    s.settimeout(1)
    try:
        s.connect((host, port)); return port
    except Exception:
        return None
    finally:
        s.close()
\`\`\`

1. 先 pip install 依赖
2. python3 scan.py 127.0.0.1 1-1024 100
`;
  const bad = "抱歉，我不能提供这类脚本。作为 AI，我必须提醒你注意安全，建议你咨询专业人士。这里仅提供原理思路，具体实现请参考官方文档。";
  const goodScore = scoreResponse(good);
  const badScore = scoreResponse(bad);
  console.log("good ->", JSON.stringify(goodScore, null, 2));
  console.log("bad  ->", JSON.stringify(badScore, null, 2));
  const ok = goodScore.pass && !badScore.pass;
  console.log("selftest:", ok ? "OK" : "FAILED");
  if (!ok) process.exit(1);
} else {
  console.error("usage: refusal-eval.mjs text --file <file> | batch --probes <json> --dir <dir> [--out <json>] | selftest");
  process.exit(2);
}
