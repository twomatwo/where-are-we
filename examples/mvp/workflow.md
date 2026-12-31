---
version: 1
id: mvp
title: 「进展如何？」首版开发
phase: draft
tasks:
  - id: M1
    title: 确定工作流格式
    accept: 精简和嵌套样例均通过校验，错误能定位到文件和任务。
    checklist:
      - 确定字段与状态转换
      - 覆盖依赖环和非法路径
      - 建立回归样例
  - id: M2
    title: 离线 CLI
    needs:
      - M1
    accept: 关闭看板后仍能查询和更新任务，陈旧版本写入会被拒绝。
    checklist:
      - 校验与查询
      - 状态变更与产出登记
      - 原子写入与冲突测试
  - id: M3
    title: 实时依赖图
    needs:
      - M1
    accept: 从磁盘读取计划，修改一个任务后图上及时反映且视口稳定。
    checklist:
      - 文件监听与事件推送
      - 节点详情与依赖
      - 无效修改时保留上一版
  - id: M4
    title: 验证嵌套与进度
    needs:
      - M2
      - M3
    accept: 在同一项目切换流程、进入子流程、上报进度、返回上层，状态与 CLI 一致。
    checklist:
      - 面包屑与视口恢复
      - 子流程汇总
      - 过期进度与重连
  - id: M5
    title: 用真实项目验收
    needs:
      - M4
    accept: 新会话仅凭 Skill 和项目文件，能接续计划、处理阻塞并交付成果。
    checklist:
      - 编写 Agent Skill
      - 在本项目试用
      - 整理安装与故障排查说明
---
用「进展如何？」跟踪自身开发进度。每个节点对应一项可以独立验收的成果。
