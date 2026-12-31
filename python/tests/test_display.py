import json
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from where_are_we import Display, track


class DisplayTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.flow = self.root / ".agent-flow/workflows/latency"
        self.flow.mkdir(parents=True)
        self.plan = self.flow / "workflow.md"
        self.plan.write_text("unchanged")
        self.path = self.flow / "runtime/S02/display.json"

    def snapshot(self):
        return json.loads(self.path.read_text(encoding="utf-8"))

    def test_legacy_import(self):
        import agentflow
        self.assertIs(agentflow.Display, Display)
        self.assertIs(agentflow.track, track)

    def test_no_updates_no_writes(self):
        with Display("S02", project=self.root) as d:
            self.assertEqual(d.path, self.path)
        self.assertFalse((self.flow / "runtime").exists())

    def test_nested_scope_and_all_widgets(self):
        nested = self.flow / "flows/sampling"
        nested.mkdir(parents=True)
        (nested / "workflow.md").write_text("unchanged")
        with self.assertRaises(ValueError):
            Display("S02", project=self.root)
        image = self.root / "plot.png"
        image.write_bytes(b"\x89PNG\r\n\x1a\n")
        with Display("S02", project=self.root, flow="latency/flows/sampling") as d:
            d.progress(3, 10, unit="次")
            d.metric("P50", 8.3, "ms")
            d.chart("趋势", [1, 2])
            d.chart("趋势", 3)
            d.text("日志", "ok")
            d.table("样本", ["ID", "值"], [[1, ""]])
            d.image("预览", image)
        self.assertEqual(d.path, nested / "runtime/S02/display.json")
        snapshot = json.loads(d.path.read_bytes())
        self.assertEqual(set(snapshot), {"version", "updated_at", "widgets"})
        self.assertEqual(snapshot["version"], 1)
        self.assertIsNotNone(datetime.fromisoformat(snapshot["updated_at"]).tzinfo)
        widgets = snapshot["widgets"]
        self.assertEqual([w["type"] for w in widgets],
                         ["progress", "metric", "chart", "text", "table", "image"])
        self.assertEqual(widgets[2]["values"], [1, 2, 3])
        self.assertEqual((d.path.parent / widgets[5]["src"]).read_bytes(), image.read_bytes())
        self.assertEqual((nested / "workflow.md").read_text(), "unchanged")
        self.assertEqual(self.plan.read_text(), "unchanged")

    def test_throttle_and_exception_flush(self):
        with patch("where_are_we.time.monotonic", return_value=0) as clock:
            with self.assertRaisesRegex(RuntimeError, "abort"):
                with Display("S02", project=self.root, min_interval=1) as d:
                    d.metric("X", 1)
                    d.metric("X", 2)
                    self.assertEqual(self.snapshot()["widgets"][0]["value"], 1)
                    clock.return_value = 1
                    d.metric("X", 3)
                    self.assertEqual(self.snapshot()["widgets"][0]["value"], 3)
                    d.chart("series", range(700))
                    d.chart("series", 700)
                    raise RuntimeError("abort")
        self.assertEqual(self.snapshot()["widgets"][1]["values"], list(range(189, 701)))

    def test_track(self):
        items = list(track(range(4), "S02", project=self.root))
        self.assertEqual(items, [0, 1, 2, 3])
        self.assertEqual(self.snapshot()["widgets"][0]["current"], 4)
        d = Display("S02", project=self.root)
        with self.assertRaises(ValueError):
            list(d.track(iter(items)))
        it = d.track(iter(items), total=4)
        next(it)
        next(it)
        it.close()
        self.assertEqual(self.snapshot()["widgets"][0]["current"], 1)

    def test_reject_paths(self):
        for flow in ("../latency", "/latency", "latency/foo/a", "latency/flows/.."):
            with self.assertRaises(ValueError):
                Display("S02", project=self.root, flow=flow)
        with self.assertRaises(ValueError):
            Display("../S02", project=self.root)
        d = Display("S02", project=self.root)
        (self.flow / "runtime").symlink_to(self.root)
        with self.assertRaises(ValueError):
            d.text("X", "data")
        self.assertFalse((self.root / "S02").exists())

    def test_reject_invalid_widgets(self):
        d = Display("S02", project=self.root)
        for invalid in (
            lambda: d.metric("x", float("inf")),
            lambda: d.chart("x", float("nan")),
            lambda: d.progress(4, 3),
            lambda: d.text("x", "🧪" * 2049),
            lambda: d.table("x", ["A"], [[0, 1]]),
            lambda: d.table("x", ["A"], [[1]] * 101),
            lambda: d.image("x", self.plan),
        ):
            with self.assertRaises(ValueError):
                invalid()
        self.assertFalse(self.path.exists())
        for n in range(12):
            d.metric(str(n), n)
        with self.assertRaises(ValueError):
            d.metric("extra", 13)

    def test_image_limits(self):
        d = Display("S02", project=self.root)
        image = self.root / "img"
        image.write_bytes(b"RIFF1234WEBP".ljust(1024 * 1024, b"X"))
        d.image("X", image)
        d.image("Y", image)
        d.image("Y", image)
        with self.assertRaises(ValueError):
            d.image("Z", image)
        image.write_bytes(b"\xff\xd8\xff" + image.read_bytes())
        with self.assertRaises(ValueError):
            d.image("X", image)

    def test_atomic_replace_and_oversize(self):
        d = Display("S02", project=self.root, min_interval=0)
        d.text("X", "before")
        before = self.path.read_bytes()
        with patch("where_are_we.os.replace", side_effect=OSError):
            with self.assertRaises(OSError):
                d.text("X", "after")
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])
        with self.assertRaises(ValueError):
            d.table("large", ["a"] * 12, [["b" * 100] * 12] * 100)
        self.assertEqual(self.path.read_bytes(), before)

    def test_monitor(self):
        package = Path(__file__).resolve().parents[1]
        subprocess.run(
            [sys.executable, str(package / "examples/monitor.py"), "S02"],
            cwd=self.root, env=dict(os.environ, PYTHONPATH=str(package)), check=True,
            input=b"noise\nstep=1 total=3 latency_ms=1.2\nstep=2 total=3 latency_ms=1.4\n",
        )
        self.assertEqual(self.snapshot()["widgets"][2]["values"], [1.2, 1.4])
