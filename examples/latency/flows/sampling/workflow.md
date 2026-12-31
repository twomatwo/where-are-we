---
version: 1
id: sampling
title: 延迟采样
tasks:
  - id: S01
    title: 预热模型
    state: done
    summary: 预热 100 次
    accept: 模型完成预热，连续运行无异常。
  - id: S02
    title: 单样本推理
    needs: [S01]
    state: running
    accept: 采集 10,000 个有效延迟样本并保存原始记录。
    checklist: [排除预热数据, 采集延迟, 校验有效样本数]
  - id: S03
    title: 批量推理
    needs: [S01]
    accept: 在 batch size 8 下采集相同数量的有效样本。
  - id: S04
    title: 汇总分位数
    needs: [S02, S03]
    accept: 输出两组实验的 P50、P95 和 P99。
---
比较不同批量大小下的推理延迟。
