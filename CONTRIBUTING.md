# Contributing to Where Are We?

Use Node.js 22.13+ and Python 3.9+. Run these commands from the repository root. Server tests need permission to listen on the loopback interface.

```sh
npm ci
npm run build
npm test
PYTHONPATH=python python3 -m unittest discover -s python/tests
npm run test:interop
```

For changes to the CLI, sample projects or dashboard, check the data review and latency examples in both English (`npm run demo -- --lang en`) and Chinese (`npm run demo`). Use the matching language for each README’s screenshots. For packaging changes, use `npm run pack:skill` and then `node scripts/check-skill.mjs` with `zip` and `unzip` available.

- Keep plans usable from the CLI with the server stopped. The web server only reads project files.
- Add a regression test for bug fixes. For display changes, verify that ordinary tasks without runtime data still work.
- Use synthetic examples. Remove private paths, transcripts, keys and project data from screenshots and bug reports.
- Include the problem, steps to reproduce, and checks you ran in your pull request. Include a screenshot for visible changes.

If you find a security issue, please use GitHub's private vulnerability reporting option when available. Keep sensitive details out of public issues.

## Interactive demo

Run `npm run build:site` and `node scripts/check-site.mjs`, then preview with `python3 -m http.server 8080 --bind 127.0.0.1 --directory site-dist`. Open `/` for English or `/zh.html` for Chinese. Check pause, replay, subflow navigation and the transition from blocked to running. The build simulates the latency experiment in a temporary directory and exports static snapshots. Only `site-dist/` goes to GitHub Pages after verification on the main branch.
