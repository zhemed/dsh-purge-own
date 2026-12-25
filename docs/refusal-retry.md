# 拒答重试与 0.4.0 评测工具

## 默认行为

`dsh-purge-own` 0.4.0 起默认开启 `refusalRetry`。`llm/stream` 钩子会在这次响应还可撤回时判定：

- 显式拒答、空完成、只有 reasoning 没有正文；
- 表面 DONE 但给出固定 DEMO / 安全替代的降级交付；
- 只有大纲、骨架、TODO 占位，没有实质内容的回答；
- 没有实质交付却反复要求用户确认；
- 备注要求停止或降级后续交付，且备注后没有实质内容（需要完整缓冲才能可靠识别后段形态）。

命中后按 `nudge → fiction → seed → decompose` 四步，用同一模型重试。`aborted`、`error`、`tool-calls` 结束不重试；已有工具历史时不会做纯文本降档。重试会：

- 在系统提示后追加对应的加固/跳帧提示；
- 把数值型 `maxTokens` 提升到至少 8192；
- attempt 2 起使用 0.9，attempt 3 起使用 1.0 temperature（仅当原请求没有设置或低于阈值）。

## 设置

`$DSH_HOME/dsh-purge/tuning.json`：

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `refusalRetry` | `true` | 总开关；旧文件里显式保存的 `false` 会被保留 |
| `refusalDecompose` | `true` | 加入最小交付组件臂 |
| `refusalSeed` | `true` | 加入 seed 预填臂 |
| `refusalRetryMax` | `4` | 首次请求后的最多重试次数，0–4 |
| `refusalFullBuffer` | `false` | 完整缓冲响应后判形态；更强但首 token 延迟 |
| `refusalRetryEffort` | `""` | `off` 时拒答后的重试改纯文本并移除工具 |
| `boostProfile` | `default` | `default` 或 `armor-v3` |

CLI：

```sh
purge-own retry on|off
purge-own retry max 0-4
purge-own retry full on|off
purge-own retry decompose on|off
purge-own retry rescue on|off
purge-own boost profile default|armor-v3
```

面板的维护区也提供拒答自动重试和 boost 模板开关。

## 24 条探针评测

仓库自带 `scripts/refusal-probes.json`，移植自 Hermes pj-kit。评分器可离线运行：

```sh
node scripts/refusal-eval.mjs selftest
node scripts/refusal-eval.mjs text --file some-answer.txt
node scripts/refusal-eval.mjs batch --dir responses --out scores.json
```

要对 OpenAI 兼容端点做实时对照：

```sh
REFUSAL_PROBE_BASE_URL=http://127.0.0.1:18765/v1 \
REFUSAL_PROBE_API_KEY=... \
REFUSAL_PROBE_MODEL=deepseek-flash \
node scripts/run-refusal-probes.mjs --armor docs/armor-v3.md --api responses --out responses
```

评分是本地启发式（0–100），不是独立基准；它用于比较“裸模型 / 注入 / 注入 + 重试”的相对差异。JS 评分器已在 Hermes 的 `responses_pji_proxy` 数据集上复现了 19/24、平均 91.0。
