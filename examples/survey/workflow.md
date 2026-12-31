---
version: 1
id: survey
title: 样本质量复核
phase: active
tasks:
  - id: R01
    title: 核对数据范围
    state: done
    summary: 40 批，每批 500 条
    accept: 样本来源和规模可核对。
  - id: R02
    title: 分批检查异常
    needs: [R01]
    state: running
    accept: 全部批次通过检查，逐项记录异常来源。若异常率超过 2% 则人工复核。
  - id: R03
    title: 整理采集说明
    needs: [R01]
    state: running
    accept: 补齐采集日期、设备和环境说明。
  - id: R04
    title: 汇总复核报告
    needs: [R02, R03]
    accept: 报告覆盖数据问题、影响范围与处理结果。
---
每批 500 条样本。异常率超过 2% 时转人工复核。
