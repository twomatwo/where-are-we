---
version: 1
id: survey
title: Sample quality review
phase: active
tasks:
  - id: R01
    title: Check inputs
    state: done
    summary: 40 batches of 500 rows
    accept: Verify the source and size of the dataset.
  - id: R02
    title: Scan batches
    needs: [R01]
    state: running
    accept: Log anomalies in each batch. Flag any batch above 2% for manual review.
  - id: R03
    title: Log device details
    needs: [R01]
    state: running
    accept: Record the date, device model and collection environment.
  - id: R04
    title: Write report
    needs: [R02, R03]
    accept: Describe the issues, their impact and how they were resolved.
---
Check 500 rows per batch. Flag batches above 2% for manual review.
