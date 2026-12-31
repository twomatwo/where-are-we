---
version: 1
id: mvp
title: Where Are We? First release
phase: draft
tasks:
  - id: M1
    title: Define the format
    accept: Validate simple and nested plans with errors pointing to files and tasks.
    checklist: [Define fields, Reject cycles and bad paths, Add regression cases]
  - id: M2
    title: Offline CLI
    needs: [M1]
    accept: Query and update plans without a server. Reject stale writes.
    checklist: [Validate queries, Test state changes, Check atomic writes]
  - id: M3
    title: Live graph
    needs: [M1]
    accept: Update one node as the file changes. Keep the last valid view on errors.
    checklist: [Watch files, Show task details, Recover from bad edits]
  - id: M4
    title: Test subflows
    needs: [M2, M3]
    accept: Switch workflows, enter a subflow and verify the CLI agrees with the graph.
    checklist: [Restore the view, Aggregate task states, Reconnect after a disconnect]
  - id: M5
    title: Trial run
    needs: [M4]
    accept: Resume work in a fresh session with only the skill and project files.
    checklist: [Write the skill, Try a real project, Document setup]
---
Plan the first release of Where Are We? Each task has a result you can verify.
