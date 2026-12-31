"""Read a finite log or follow live output via stdin. Never mutate the producer."""

import argparse
import sys

from where_are_we import Display


def monitor(lines, display):
    for line in lines:
        # Existing log format: step=12 total=200 latency_ms=7.9
        try:
            fields = dict(field.split("=", 1) for field in line.split() if "=" in field)
            step = int(fields["step"])
            total = int(fields["total"])
            latency = float(fields["latency_ms"])
        except (KeyError, ValueError):
            continue
        if 0 <= step <= total and total > 0 and 0 <= latency < float("inf"):
            display.progress(step, total, unit="次")
            display.metric("最近延迟", latency, "ms")
            display.chart("延迟趋势 (ms)", latency)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("task_id")
    parser.add_argument("--flow")
    parser.add_argument("--project", default=".")
    args = parser.parse_args()
    try:
        with Display(**vars(args)) as display:
            monitor(sys.stdin, display)
    except KeyboardInterrupt:
        pass
