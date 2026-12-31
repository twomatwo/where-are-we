# 进展如何？ · Where Are We? Python SDK

仅在长任务需要观察进度、趋势或中间结果时接入。简单任务可跳过。Python 3.9+，无运行时依赖，无需启动服务。仓库根目录执行 `python3 -m pip install ./python`，离线环境可直接使用 `PYTHONPATH=python` 或安装已构建的 wheel。

## 在脚本中使用

默认从当前项目目录的 `.agent-flow/workflows` 查找流程。只有一个且无子流程时可省略 `flow`。在其他目录执行时传入 `project="/项目根目录"`。以下示例假设已有运行中的 `latency/flows/sampling#S02`。

```python
from where_are_we import track

for sample in track(range(100), task_id="S02", flow="latency/flows/sampling", unit="次"):
    pass  # 替换为实际采样
```

要同时展示多个组件，可改用同一个 Display。无长度的迭代器需传入 `total=`。也可以在循环里手动调用 `d.progress(current, total, unit="次", label="进度")`。

```python
from where_are_we import Display

with Display("S02", flow="latency/flows/sampling") as d:
    d.text("配置", "batch size = 1")
    for ms in d.track([8.2, 7.9, 8.3], unit="次"):
        d.metric("最近延迟", ms, "ms")
        d.chart("延迟", ms, x_label="采样序号", unit="ms")
    d.table("汇总", ["批次", "样本数"], [["A", 3]])
    # d.image("预览", "result.png")  # 复制已有的本地图片
```

曲线可以设置可选的横轴标题、纵轴单位和参考线。如 `d.chart("每批异常率", [0.4, 0.8, 0.6], x_label="批次", unit="%", threshold=2)`。单位只用于显示，0.6 代表 0.6%。横轴表示当前窗口中的点序号，后续追加点会沿用已设置的标注。

同类型、同标签的组件原位更新。`chart` 传数值追加，传序列替换，保留最近 512 点。最多 12 个组件，表格最多 12 列、100 行。图片按文件头识别 PNG、JPEG、WebP，每张最多 1 MiB，合计最多 2 MiB。

一个任务同时只用一个写入者。首次更新立即写入，随后有更新时默认至少间隔 0.25 秒，可传 `min_interval=0` 关闭限流。退出上下文或调用 `d.flush()` 会写出暂存更新。无后台线程。快照按 v1 格式原子替换到流程目录的 `runtime/S02/display.json`，上限 64 KiB。SDK 只检查流程路径和数据格式，不解析任务或更改工作流。请核对任务 ID，进度达到 100% 后仍需验收并执行 `done`。

## 临时监控已有程序

无需改动执行脚本。让单独的监控脚本读取已有日志，按实际字段调整 [monitor.py](examples/monitor.py) 中的解析逻辑。以下命令在本仓库根目录执行，假设已安装 SDK。演示日志可用 `printf 'step=1 total=10 latency_ms=7.9\n'` 替换管道左侧。

```sh
tail -n 20 -f /tmp/sampling.log | python3 python/examples/monitor.py S02 --project /项目根目录 --flow latency/flows/sampling
```

按 Ctrl+C 停止监控。脚本跳过不匹配的行，停止时刷出最后一条更新，保留快照供看板判断是否过期。

测试命令为 `PYTHONPATH=python python3 -m unittest discover -s python/tests`。
