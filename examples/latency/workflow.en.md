---
version: 1
id: latency
title: Inference latency
phase: active
tasks:
  - id: T01
    title: Set up baseline
    state: done
    summary: Baseline reproduced
    accept: Record the environment and run inference once.
    artifacts: [results/environment.txt]
  - id: T02
    title: Measure latency
    needs: [T01]
    flow: flows/sampling
    accept: Compare latency distributions across two batch sizes.
  - id: T03
    title: Check GPU memory
    needs: [T01]
    state: blocked
    reason: Waiting for GPU 2
    accept: Measure peak memory on one and two GPUs with the same batch size.
    checklist: [Check GPU availability, Record memory usage]
  - id: T04
    title: Compare results
    needs: [T02, T03]
    accept: Explain differences in latency and memory. Note any uncertainty.
  - id: T05
    title: Deliver report
    needs: [T04]
    accept: Include commands, measurements and findings.
---
Demo · Measure latency and GPU memory in parallel, then combine the results.
