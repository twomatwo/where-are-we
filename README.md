<p align="center"><img src="web/where-are-we.svg" width="84" alt=""></p>
<h1 align="center">Where Are We?</h1>

<p align="center"><strong>A live progress map for your AI agent.</strong></p>
<p align="center"><a href="README.zh-CN.md">简体中文</a> · <strong><a href="https://twomatwo.github.io/where-are-we/">Try it live ↗</a></strong> · <a href="#install-the-skill">Install</a> · <a href="docs/guide.md">User guide</a></p>

> **11:30**　*To your agent*　“Check all 40 batches and write up the results. Take your time. I’m ordering lunch.”<br>
> **11:40**　“Where are we?”<br>
> **11:50**　“Which batch are we on now?”<br>
> **12:00**　*Delivery app*　“Your lunch is two blocks away.”

**My lunch has a live map. I didn’t even have to ask.**

So we gave your agent one, too. It’s scanning batch 21 of 40, but the report is on hold until you provide a device model. The one step that needs a human? Flipping the device over to read the sticker.

![A live graph of 40 batches. Input checks are done, the scan is running, and a missing device model blocks the report. Lightweight local Markdown, a read-only dashboard and optional JSON widgets.](docs/assets/overview-en.svg)

## Everyday prompts

[Install the skill](#install-the-skill), give your agent a few small errands, and add **Use `$where-are-we`** at the end.

**Vibe Coding · A tiny utility**

> Build me a copy of Adobe Photoshop. Just layers, masks and filters for v1. Everything else can wait for v2. I’ll need v2 by Friday. Use $where-are-we

**Vibe Research · One quick question before bed**

> Solve P vs NP. Log where each approach breaks down so we can pick up in a fresh chat tomorrow. Last night we independently discovered the same wrong proof three times. Use $where-are-we

**Vibe Life · A side hustle**

> Start a chip company for me. Map out fundraising, hiring and our first tape-out. If I need to be there in person, make it a weekend. I still have a day job. Use $where-are-we

## Install the skill

Open your project and paste this message into your agent’s chat.

```text
Install this skill in the current project’s .agents/skills/ directory and verify that it runs.
https://github.com/twomatwo/where-are-we/releases/download/v1.1.0/where-are-we-skill-1.1.0.zip
```

## Watch the demo

[Try the interactive experiment](https://twomatwo.github.io/where-are-we/) — Follow a simulated run from setup to the final report. Pause, explore a subflow or replay it anytime. No installation needed.

### All 40 batches are done. Where’s the report?

Watch **R02** hit 100%. **R04** still waits for someone to verify the results before writing the report. *Shown at 2.5× speed.*

![Batch checks continue while a missing device model blocks another branch. The report unlocks after both pass review.](docs/assets/review-en.gif)

### One GPU short. Is the whole experiment stuck?

The memory check needs a second GPU, but latency sampling is still running. **Expand T02** to see both branches. **Open the subflow** to check how many of the 10,000 runs are done. Go back and your selection is still there.

![Expand the latency branch, select S02, open the four-step subflow to check live progress, then return to see why T03 is blocked.](docs/assets/subflow-en.gif)

Run `npm ci` and `npm run demo -- --lang en` from the source directory. Open the local URL for the 36-second review loop. Switch to **Lab → Inference latency** to try the subflow. No agent or API key needed.

## FAQ

**How does the dashboard stay up to date?**

The dashboard watches your local workflow files. Your agent uses the CLI to mark tasks as running, blocked or done. Your [scripts can report progress automatically](docs/guide.md#show-real-progress), so bars and charts update without the agent checking in after every batch.

**Why can’t I edit the graph on the dashboard?**

Why bother dragging boxes around? Just tell your agent, “Run the iOS and Android tests in parallel. Only package the apps once both pass.” The dashboard is read-only. When your agent edits `workflow.md`, the graph updates.

[User guide and CLI](docs/guide.md) · [Python and JSON](docs/guide.md#show-real-progress) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
