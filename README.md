<p align="center"><img src="web/where-are-we.svg" width="84" alt=""></p>
<h1 align="center">Where Are We?</h1>

<p align="center"><strong>A live progress map for your AI agent.</strong></p>
<p align="center"><a href="README.zh-CN.md">简体中文</a> · <a href="#everyday-prompts">Everyday prompts</a> · <a href="#install-the-skill">Install</a> · <a href="#watch-the-demo">Demo</a> · <a href="docs/guide.md">User guide</a></p>

> **9:00**　*To your agent*　“Check all 40 batches. Take your time. I’m getting coffee.”  
> **9:01**　“Where are we?”  
> **9:02**　“Where are we?”  
> **9:03**　*To the coffee machine*　“Where are we?”

**At least the coffee machine has a progress bar.**

So we gave your agent a map. You can see it scanning batch 21 of 40. You can also see why the report is stuck. Your agent needs a device model, and you’re the only one who can flip the thing over and read the sticker.

![A live graph of 40 batches. Input checks are done, the scan is running, and a missing device model blocks the report. Lightweight local Markdown, a read-only dashboard and optional JSON widgets.](docs/assets/overview-en.svg)

## Everyday prompts

Once you’ve [installed the skill](#install-the-skill), ask Codex as usual. Just add **Use `$where-are-we`** at the end.

**It’s Friday. Finance wants your receipts. Again.**

> Match receipts to my card statement. Group expenses by trip and flag missing receipts. Use $where-are-we

**One little button. A few more tests.**

> Add CSV export for filtered orders. Test non-English text and empty results. Use $where-are-we

**Yesterday’s chat was 200 messages long. Today’s is empty.**

> Pick up yesterday’s CSV export. Check which tests passed and tell me what still needs my input. Use $where-are-we

For a new task, review the graph before your agent starts. In a fresh chat, the agent can pick up where you left off using the Markdown plan in your project.

## Install the skill

You’ll need Node.js 22.13 or newer. [Download the skill ZIP](https://github.com/twomatwo/where-are-we/releases/download/v1.1.0/where-are-we-skill-1.1.0.zip), create `.agents/skills/` in your project and extract the ZIP there.

Starting from source? Give your agent this prompt with your project path.

> In this repo, run `npm ci` and `npm run pack:skill`. Extract the resulting skill ZIP into `my-project/.agents/skills/` (create it if needed) and check that you can read `where-are-we/SKILL.md` there.

## Watch the demo

### All 40 batches are done. Where’s the report?

Watch **R02** hit 100%. **R04** still waits for someone to verify the results before writing the report. *Shown at 2.5× speed.*

![Batch checks continue while a missing device model blocks another branch. The report unlocks after both pass review.](docs/assets/review-en.gif)

### One GPU short. Is the whole experiment stuck?

The memory check needs a second GPU, but latency sampling is still running. **Expand T02** to see both branches. **Open the subflow** to check how many of the 10,000 runs are done. Go back and your selection is still there.

![Expand the latency branch, select S02, open the four-step subflow to check live progress, then return to see why T03 is blocked.](docs/assets/subflow-en.gif)

Run `npm ci` and `npm run demo -- --lang en` from the source directory. Open the local URL for the 36-second review loop. Switch to **Lab → Inference latency** to try the subflow. No agent or API key needed.

[User guide and CLI](docs/guide.md) · [Python and JSON](docs/guide.md#show-real-progress) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
