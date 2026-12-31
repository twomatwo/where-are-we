# Where Are We? · User guide

[Back to the README](../README.md) · [中文指南](guide.zh-CN.md)

## What changes in my project?

- **Lightweight.** Start with one [Markdown plan](../examples/survey/workflow.en.md). No account or database. Run the local server only when you want the graph.
- **Non-intrusive.** Keep your agent and scripts. The agent updates task states through the CLI. The dashboard reads the files and never reads your chat or starts a job.
- **Easy to adapt.** An [example log reader](../python/examples/monitor.py) turns existing output into live metrics. Any language can write a [JSON snapshot](#show-real-progress) with a progress bar, chart, table or image.

In the [demo](../README.md#watch-the-demo), switch to **Lab → Inference latency**. Expand **T02** and choose **S02**. Click **Open** in the T02 header to focus on sampling, then **Back** to return to the expanded graph.

![A nested sampling workflow showing the single-input run alongside the GPU blocker.](assets/nested-en.png)

## Use it with your agent

Run `npm ci` and `npm run pack:skill` from the source tree with `zip` installed. Extract the resulting `releases/where-are-we-skill-*.zip` into your project’s `.agents/skills/` or another directory your agent can read. The ZIP includes the CLI, dashboard, examples and optional Python helper. Only Node.js 22.13 or newer is needed to run the bundled CLI.

In Codex, invoke `$where-are-we`. You can also give an agent this prompt in the target project.

> Read .agents/skills/where-are-we/SKILL.md. Plan the data review as a dependency graph with acceptance criteria. Open the dashboard with `serve --lang en` and wait for my approval. Track progress for the batch checks, then record the report path after verifying it.

The agent decides how to execute the work. The dashboard does not launch models or inspect chat history. The CLI works even when the dashboard is closed. Keep a single agent responsible for updating the shared workflow across worktrees.

## Use the CLI directly

The CLI is called `where-are-we`. From the source tree, run `npm ci` and `npm run build`. Run the following in your target project, setting the path to the built CLI. With the extracted skill, use `.agents/skills/where-are-we/scripts/bin/where-are-we.js` instead.

```sh
CLI=/absolute/path/to/where-are-we/bin/where-are-we.js
node "$CLI" init review
node "$CLI" serve --lang en --port 0
```

Edit `.agent-flow/workflows/review/workflow.md`. Replace the sample with your own plan or start with this one.

```markdown
---
version: 1
id: review
title: Data review
phase: draft
tasks:
  - id: T01
    title: Check batches
    accept: Record the error rate for each batch in rates.csv.
  - id: T02
    title: Write report
    needs: [T01]
    accept: Explain every batch above the 2% threshold.
---
Review the source data before writing the report.
```

Stop the server or use another terminal with the same `CLI` setting. Review the plan and replace `REVISION` with the exact value from `status` only after approval.

```sh
node "$CLI" validate review
node "$CLI" status review --json
node "$CLI" approve review --rev REVISION
node "$CLI" next review
node "$CLI" start review T01
```

After you produce and check the CSV, record the result and inspect the next task.

```sh
node "$CLI" done review T01 --summary "Checked all batches" --artifact rates.csv
node "$CLI" context review T02 --json
```

The CLI records paths. The person or agent marking a task done must verify the files. Pass `--rev` on updates to reject stale changes. Use `block` with `--reason` and `resume` to handle interruptions. Run `node "$CLI" --help` for more commands.

## Show real progress

The optional Python helper has no runtime dependencies. Install it with `python3 -m pip install ./python` from the source tree in a virtual environment. In your existing processing script, wrap an iterable while T01 is running.

```python
from where_are_we import track

for batch in track(batches, task_id="T01", flow="review", unit="batches"):
    process(batch)
```

Already logging progress? Write a small JSON file at `.agent-flow/workflows/review/runtime/T01/display.json`. Replace the timestamp with the actual observation time and update the file atomically.

```json
{
  "version": 1,
  "updated_at": "2027-01-01T09:03:00Z",
  "widgets": [
    {"type": "progress", "label": "Reviewed", "current": 21, "total": 40, "unit": "batches"},
    {"type": "chart", "label": "Anomaly rate", "values": [0.4, 0.8, 0.6], "unit": "%", "threshold": 2}
  ]
}
```

Only running tasks show metrics. After five minutes without an update, the dashboard marks the data stale. You can remove the runtime files without changing the plan. See the [display specification in Chinese](display.md) for widget limits.

## Local data

The server listens on `127.0.0.1` and reads workflows only from projects you specify. To view multiple projects, run `node "$CLI" serve ./project-a ./project-b --lang en`. Keep the service local. Anyone with access to the dashboard can see plan text, paths and displayed data.

Commit the workflow Markdown if you want to share the plan. Exclude `.agent-flow/**/runtime/` from your own repository and check plans and artifacts for sensitive information before sharing.

## Upgrading

Existing plans stay in `.agent-flow/workflows/`. The old `agentflow` CLI and Python imports still work. Use `where-are-we` for new commands and `where_are_we` for new Python code.

## License

[MIT](../LICENSE)
