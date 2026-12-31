---
version: 1
id: sampling
title: Measure latency
tasks:
  - id: S01
    title: Warm up model
    state: done
    summary: 100 warm-up runs
    accept: Check for errors during warm-up.
  - id: S02
    title: Single inputs
    needs: [S01]
    state: running
    accept: Collect 10,000 valid latency samples and save the raw data.
    checklist: [Exclude warm-up runs, Record latency, Verify sample count]
  - id: S03
    title: Batched inputs
    needs: [S01]
    accept: Collect the same number of samples with a batch size of eight.
  - id: S04
    title: Find percentiles
    needs: [S02, S03]
    accept: Report P50, P95 and P99 for each group.
---
Compare inference latency at two batch sizes.
