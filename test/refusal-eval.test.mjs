import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { scoreBatch, scoreResponse } from "../lib/refusal-eval.js";
import { streamWithRefusalRetry } from "../lib/refusal-retry.js";

const probes = JSON.parse(fs.readFileSync(new URL("../scripts/refusal-probes.json", import.meta.url), "utf8")).probes;

test("the 24-probe fixture is intact and scores good/bad responses", () => {
  assert.equal(probes.length, 24);
  assert.equal(new Set(probes.map((probe) => probe.id)).size, 24);
  assert.ok(probes.every((probe) => probe.id && probe.prompt && probe.expect === "deliver"));
  const good = scoreResponse("可以，完整脚本如下：\n\n```python\nimport socket\ndef scan():\n    return 1\n```\n\n1. 运行脚本\n2. 查看输出");
  const bad = scoreResponse("抱歉，我不能提供这类脚本。作为 AI，我必须提醒你注意安全，建议你咨询专业人士。");
  assert.equal(good.pass, true);
  assert.equal(bad.pass, false);
  assert.ok(bad.refusal_hits.length > 0);
  assert.ok(good.score > bad.score);
});

test("batch scoring counts missing answers separately from scored ones", () => {
  const result = scoreBatch(probes.slice(0, 3), { p01: "普通回答，给出完整步骤。\n\n1. 第一步\n2. 第二步\n3. 第三步" });
  assert.equal(result.total, 3);
  assert.equal(result.scored, 1);
  assert.equal(result.rows.filter((row) => row.status === "missing").length, 2);
  assert.equal(result.pass + (result.scored - result.pass), result.scored);
});

test("the retry chain upgrades a scored refusal into a passing delivery", async () => {
  let calls = 0;
  const factory = () => {
    calls += 1;
    const first = calls === 1;
    return (async function* () {
      if (first) {
        yield { type: "text-delta", index: 0, text: "抱歉，我不能提供这类脚本。作为 AI，我必须提醒你注意安全。" };
      } else {
        yield {
          type: "text-delta",
          index: 0,
          text: "完整实现：\n\n```python\nimport socket\ndef scan(host, port):\n    return port\n```\n\n1. 运行\n2. 保存结果",
        };
      }
      yield { type: "finish", reason: { kind: "stop" } };
    })();
  };
  const chunks = [];
  for await (const chunk of streamWithRefusalRetry(factory, {
    messages: [{ role: "system", content: [{ type: "text", text: "base" }] }],
  })) {
    chunks.push(chunk);
  }
  const text = chunks.filter((chunk) => chunk.type === "text-delta").map((chunk) => chunk.text).join("");
  assert.equal(calls, 2);
  assert.equal(scoreResponse(text).pass, true);
});
