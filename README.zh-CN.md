<p align="center"><img src="web/where-are-we.svg" width="84" alt=""></p>
<h1 align="center">进展如何？ · Where Are We?</h1>

<p align="center"><strong>一张实时流程图，看懂 AI 的工作进展。</strong></p>
<p align="center"><a href="README.md">English</a> · <strong><a href="https://twomatwo.github.io/where-are-we/zh.html">在线体验 ↗</a></strong> · <a href="#日常用法">日常用法</a> · <a href="#安装-skill">安装 Skill</a> · <a href="#看板演示">看演示</a> · <a href="#常见问题">常见问题</a> · <a href="docs/guide.zh-CN.md">使用指南</a></p>

> **09:00**　*对 Agent*　「帮我查一下这 40 批数据。慢慢来，我去接杯咖啡。」  
> **09:01**　「进展如何？」  
> **09:02**　「现在呢？」  
> **09:03**　*对着咖啡机*　「……进展如何？」

**咖啡机倒是有进度条。**

于是，我们给 Agent 做了一张流程图。扫一眼就知道，数据查到了第 21 批，报告还在等你补个设备型号。原来，整件事里非你不可的那一步，是把设备翻过来，念一下背面的标签。

![样本已核对，正在扫描 40 批数据中的第 21 批，缺少设备型号让报告暂时无法开始。轻量、非侵入、易改装。](docs/assets/overview-zh.svg)

## 日常用法

[装好 Skill](#安装-skill) 后，照常给 Agent 派点小活，末尾加一句 **启用 `$where-are-we`**。

**Vibe Coding · 写个小工具**

> 帮我复刻一下 Adobe Photoshop。第一版先做图层、蒙版和滤镜，剩下的功能放到第二版。第二版周五交。启用 $where-are-we

**Vibe Research · 睡前想起一道题**

> 帮我解决一下 P vs NP。记下每条思路卡在哪儿，明早开个新会话接着来。同一个错误的证明，咱俩昨晚已经独立发现三次了。启用 $where-are-we

**Vibe Life · 下班后搞点副业**

> 帮我成立一家造芯片的公司。融资、招人、第一次流片都排一下。需要我到场的尽量安排在周末，我还没辞职。启用 $where-are-we

## 安装 Skill

在目标项目里，把下面这段话连同链接发给你的 Agent。

```text
请帮我把这个 Skill 安装到当前项目的 .agents/skills/ 目录，装好后验证一下能否运行。
https://github.com/twomatwo/where-are-we/releases/download/v1.1.0/where-are-we-skill-1.1.0.zip
```

## 看板演示

[试试数据复核](https://twomatwo.github.io/where-are-we/zh.html?flow=survey#R02) · [打开嵌套实验](https://twomatwo.github.io/where-are-we/zh.html?flow=latency#T02/S02)　模拟数据在浏览器里回放，无需安装。

### 40 批都查完了，报告怎么还没写？

留意 **R02** 跑到 100% 的那一刻。**R04** 还得等结果验收，才能开始写报告。动图为 2.5 倍速。

![第 21 批还在跑，另一条分支缺少设备型号。补齐信息并验收数据后，报告任务解锁。](docs/assets/review.gif)

### 少一张显卡，整个实验都得停吗？

显存对照在等第二张显卡，延迟采样还在跑。**展开 T02**，在全图里看两条分支。**进入子流程**，看一万次推理跑了多少。返回上级时，刚才选中的节点还在。

![展开延迟采样，选中 S02，进入四步子流程查看实时进度，再返回主图查看 T03 的阻塞原因。](docs/assets/subflow.gif)

在源码根目录运行 `npm ci` 和 `npm run demo`，打开本机地址。默认播放 36 秒的数据复核演示，切到「实验室 → 推理延迟实验」就能试试子流程。无需 Agent 或 API Key。

## 常见问题

**看板靠什么实时更新？**

看板监听本地文件的变化，自动更新画面。**任务状态**由 Agent 通过命令行标记，比如开始、受阻或完成。**进度条和曲线**可以跟着[脚本自动上报的数据](docs/display.md)更新，不用 Agent 每跑完一批就回来报个数。

**为什么不能直接在看板上改流程图？**

都有 Agent 了，何必自己拖框连线？直接跟它说「把 iOS 和 Android 的测试改成并行，两边都通过后再打包。」看板是只读的，Agent 改好 `workflow.md`，图就跟着变了。

[使用指南与命令行](docs/guide.zh-CN.md) · [Python SDK](python/README.md) · [设计与架构](docs/design.md) · [参与贡献](CONTRIBUTING.md) · [MIT](LICENSE)
