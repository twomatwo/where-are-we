<p align="center"><img src="web/where-are-we.svg" width="84" alt=""></p>
<h1 align="center">进展如何？ · Where Are We?</h1>

<p align="center"><strong>一张实时流程图，看懂 AI 的工作进展。</strong></p>
<p align="center"><a href="README.md">English</a> · <a href="#日常用法">日常用法</a> · <a href="#安装-skill">安装 Skill</a> · <a href="#看板演示">看演示</a> · <a href="docs/guide.zh-CN.md">使用指南</a></p>

> **09:00**　*对 Agent*　「帮我查一下这 40 批数据。慢慢来，我去接杯咖啡。」  
> **09:01**　「进展如何？」  
> **09:02**　「现在呢？」  
> **09:03**　*对着咖啡机*　「……进展如何？」

**咖啡机倒是有进度条。**

于是，我们给 Agent 做了一张流程图。扫一眼就知道，数据查到了第 21 批，报告还在等你补个设备型号。原来，整件事里非你不可的那一步，是把设备翻过来，念一下背面的标签。

![样本已核对，正在扫描 40 批数据中的第 21 批，缺少设备型号让报告暂时无法开始。轻量、非侵入、易改装。](docs/assets/overview-zh.svg)

## 日常用法

[装好 Skill](#安装-skill) 后，照常跟 Codex 说你想做什么，末尾加一句 **启用 `$where-are-we`**。

**周五下班前，财务又催报销了。**

> 帮我把这个月的发票按出差日期整理成报销表，跟支付记录对一下。缺票的单独列出来。启用 $where-are-we

**给产品加个功能，顺手把测试也补了。**

> 订单页加个导出 CSV 的按钮，只导出筛选后的结果。记得测一下中文和空列表。启用 $where-are-we

**昨天聊了两百条，今天开了个新窗口。**

> 接着昨天的导出功能往下做。先看看哪些测试已经过了，还有什么等我拍板。启用 $where-are-we

新任务先看流程图，确认计划后再开工。换个会话，Agent 也能从项目里的 Markdown 接着做。

## 安装 Skill

需要 Node.js 22.13 或更高版本。[下载 Skill 便携包](https://github.com/twomatwo/where-are-we/releases/download/v1.1.0/where-are-we-skill-1.1.0.zip)，在目标项目中创建 `.agents/skills/` 目录，将压缩包解压到里面。

手头只有源码？把下面这句话发给 Agent，换成你的项目路径就行。

> 在这个仓库里运行 `npm ci` 和 `npm run pack:skill`，在 `我的项目/.agents/skills/` 下解压生成的 Skill 包（目录不存在就先创建），确认能读到 `where-are-we/SKILL.md`。

## 看板演示

### 40 批都查完了，报告怎么还没写？

留意 **R02** 跑到 100% 的那一刻。**R04** 还得等结果验收，才能开始写报告。动图为 2.5 倍速。

![第 21 批还在跑，另一条分支缺少设备型号。补齐信息并验收数据后，报告任务解锁。](docs/assets/review.gif)

### 少一张显卡，整个实验都得停吗？

显存对照在等第二张显卡，延迟采样还在跑。**展开 T02**，在全图里看两条分支。**进入子流程**，看一万次推理跑了多少。返回上级时，刚才选中的节点还在。

![展开延迟采样，选中 S02，进入四步子流程查看实时进度，再返回主图查看 T03 的阻塞原因。](docs/assets/subflow.gif)

在源码根目录运行 `npm ci` 和 `npm run demo`，打开本机地址。默认播放 36 秒的数据复核演示，切到「实验室 → 推理延迟实验」就能试试子流程。无需 Agent 或 API Key。

[使用指南与命令行](docs/guide.zh-CN.md) · [Python SDK](python/README.md) · [设计与架构](docs/design.md) · [参与贡献](CONTRIBUTING.md) · [MIT](LICENSE)
