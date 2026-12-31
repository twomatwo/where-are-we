---
version: 1
id: latency
title: 推理延迟实验
phase: active
tasks:
  - id: T01
    title: 基准环境
    state: done
    summary: 已复现基准输出
    accept: 记录运行环境并成功完成一次推理。
    artifacts: [results/environment.txt]
  - id: T02
    title: 延迟采样
    needs: [T01]
    flow: flows/sampling
    accept: 完成两组采样，输出可对比的延迟分布。
  - id: T03
    title: 显存对照
    needs: [T01]
    state: blocked
    reason: 等待第二张显卡
    accept: 同一批次下记录单卡与双卡的显存峰值。
    checklist: [确认设备可用, 采集显存曲线]
  - id: T04
    title: 分析差异
    needs: [T02, T03]
    accept: 解释延迟与显存差异，标出无法确认的因素。
  - id: T05
    title: 交付报告
    needs: [T04]
    accept: 报告包含复现实验的命令、数据和结论。
---
两条分支分别测量推理延迟和显存占用，合并结果后生成实验报告。所有实验数据均为示例。
