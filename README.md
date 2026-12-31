<p align="center"><img src="web/where-are-we.svg" width="84" alt=""></p>
<h1 align="center">Where Are We?</h1>

<p align="center"><strong>A live progress map for your AI agent.</strong></p>
<p align="center"><a href="README.zh-CN.md">简体中文</a> · <a href="#everyday-prompts">Everyday prompts</a> · <a href="#install-the-skill">Install</a> · <a href="#watch-the-demo">Demo</a> · <a href="#faq">FAQ</a> · <a href="docs/guide.md">User guide</a></p>

> **9:00**　*To your agent*　“Check all 40 batches. Take your time. I’m getting coffee.”  
> **9:01**　“Where are we?”  
> **9:02**　“Where are we?”  
> **9:03**　*To the coffee machine*　“Where are we?”

**At least the coffee machine has a progress bar.**

So we gave your agent a map. You can see it scanning batch 21 of 40. You can also see why the report is stuck. Your agent needs a device model, and you’re the only one who can flip the thing over and read the sticker.

![A live graph of 40 batches. Input checks are done, the scan is running, and a missing device model blocks the report. Lightweight local Markdown, a read-only dashboard and optional JSON widgets.](docs/assets/overview-en.svg)

## Everyday prompts

Does the work run overnight, split into parallel tasks or span several chats? [Install the skill](#install-the-skill) and add **Use `$where-are-we`** to your prompt.

**The product review is Monday. You have 80 interviews to read.**

> Read five interviews and propose some categories. Wait for my feedback before processing the rest in batches. Make slides comparing the top complaints from new and returning users. Link each finding to a quote in the original transcript. Use $where-are-we

**One new orders API. Three clients to migrate.**

> Compare the old and new APIs. Once we agree on the fields, update web, iOS and Android in parallel. Run the same test orders through all three and check that totals and statuses match. Use $where-are-we

**The benchmarks ran all night. Half the results are missing.**

> Pick up yesterday’s model evaluation. Check the logs and result files so we don’t restart completed or active runs. Flag anything waiting for a GPU and compare accuracy, latency and cost for the runs that finished. Use $where-are-we

## Install the skill

Open your project and paste this message into your agent’s chat.

```text
Install this skill in the current project’s .agents/skills/ directory and verify that it runs.
https://github.com/twomatwo/where-are-we/releases/download/v1.1.0/where-are-we-skill-1.1.0.zip
```

## Watch the demo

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
