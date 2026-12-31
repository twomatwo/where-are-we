"""Optional runtime displays for Where Are We? One writer per task."""

import json
import math
import os
import re
import sys
import tempfile
import time
from collections import deque
from collections.abc import Sized
from datetime import datetime, timezone
from itertools import islice
from pathlib import Path

__all__ = ["Display", "track"]

_ID = re.compile(r"[A-Za-z0-9_-]+")
_MIB = 1024 * 1024


def _directory(parent, name, create=False):
    path = parent / name
    if create:
        path.mkdir(exist_ok=True)
    if path.is_symlink() or not path.is_dir():
        raise ValueError(f"expected a directory without symlinks: {path}")
    return path


def _scope(project, flow):
    root = _directory(_directory(project, ".agent-flow"), "workflows")
    if flow is None:
        roots = [p for p in root.iterdir() if p.is_dir() and _ID.fullmatch(p.name)]
        if len(roots) != 1 or (roots[0] / "flows").exists():
            raise ValueError("specify flow= for a project with multiple or nested workflows")
        flow = roots[0].name
    parts = flow.split("/")
    if len(parts) % 2 == 0 or any(not _ID.fullmatch(p) for p in parts[::2]) or any(
        p != "flows" for p in parts[1::2]
    ):
        raise ValueError("expected flow ID or ID/flows/ID")
    for part in parts:
        root = _directory(root, part)
    plan = root / "workflow.md"
    if plan.is_symlink() or not plan.is_file():
        raise ValueError(f"expected a regular file: {plan}")
    return flow, root


def _atomic(path, content):
    if path.is_symlink():
        raise ValueError(f"refusing symlink: {path}")
    tmp = tempfile.NamedTemporaryFile(dir=path.parent, suffix=".tmp", delete=False)
    try:
        with tmp:
            tmp.write(content)
        os.replace(tmp.name, path)
    finally:
        Path(tmp.name).unlink(missing_ok=True)


def _string(value, limit, blank=False):
    # The board measures strings in UTF-16 code units.
    if not isinstance(value, str) or (not blank and not value.strip()) or len(
        value.encode("utf-16-le")
    ) > limit * 2:
        raise ValueError(f"invalid string (limit {limit})")
    return value


def _number(value):
    if type(value) not in (float, int) or not abs(value) <= sys.float_info.max:
        raise ValueError("expected a finite number")
    return value


def _value(value, blank=False):
    return _string(value, 256, blank) if isinstance(value, str) else _number(value)


def _items(values, minimum, maximum):
    if isinstance(values, (str, bytes)):
        raise ValueError("expected a sequence")
    result = list(islice(values, maximum + 1))
    if not minimum <= len(result) <= maximum:
        raise ValueError(f"expected {minimum} to {maximum} items")
    return result


def _image(path):
    path = Path(path)
    if path.is_symlink() or not path.is_file():
        raise ValueError(f"expected a local image file: {path}")
    with path.open("rb") as source:
        data = source.read(_MIB + 1)
    if len(data) > _MIB:
        raise ValueError("image exceeds 1 MiB")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png", data
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg", data
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "webp", data
    raise ValueError("expected PNG, JPEG or WebP")


class Display:
    """Write a task's current widgets. Matching type and label update in place."""

    def __init__(self, task_id, *, flow=None, project=".", min_interval=0.25):
        if not _ID.fullmatch(task_id):
            raise ValueError("invalid task ID")
        if _number(min_interval) < 0:
            raise ValueError("min_interval must be nonnegative")
        self._project = Path(project).resolve()
        self._flow, scope = _scope(self._project, flow)
        self._task_id = task_id
        self.path = scope / "runtime" / task_id / "display.json"
        self._interval = min_interval
        self._last = -math.inf
        self._widgets = {}
        self._images = {}
        self._pending = {}
        self._dirty = False

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.flush()

    def _key(self, kind, label):
        key = (kind, _string(label, 80))
        if key not in self._widgets and len(self._widgets) >= 12:
            raise ValueError("at most 12 widgets per display")
        return key

    def _set(self, kind, label, **fields):
        self._widgets[self._key(kind, label)] = dict(type=kind, label=label, **fields)
        self._dirty = True
        if time.monotonic() - self._last >= self._interval:
            self.flush()

    def flush(self):
        """Publish pending images before replacing the JSON snapshot."""
        if not self._dirty:
            return
        snapshot = dict(version=1, updated_at=datetime.now(timezone.utc).isoformat(),
                        widgets=list(self._widgets.values()))
        data = json.dumps(snapshot, ensure_ascii=False, allow_nan=False,
                          separators=(",", ":")).encode("utf-8")
        if len(data) > 65536:
            raise ValueError("display.json exceeds 64 KiB")
        _, scope = _scope(self._project, self._flow)
        folder = _directory(_directory(scope, "runtime", True), self._task_id, True)
        for name, content in self._pending.values():
            _atomic(folder / name, content)
        _atomic(folder / "display.json", data)
        self._pending.clear()
        self._dirty = False
        self._last = time.monotonic()

    def progress(self, current, total, unit="项", label="进度"):
        if not 0 <= _number(current) <= _number(total) or total <= 0:
            raise ValueError("expected 0 <= current <= total and total > 0")
        self._set("progress", label, current=current, total=total, unit=_string(unit, 32))

    def metric(self, label, value, unit=None):
        fields = {} if unit is None else {"unit": _string(unit, 32)}
        self._set("metric", label, value=_value(value), **fields)

    def chart(self, label, values, *, x_label=None, unit=None, threshold=None):
        """Append a sample or replace the series, keeping the latest 512 points."""
        if isinstance(values, (int, float)):
            previous = self._widgets.get(self._key("chart", label), {}).get("values", [])
            points = previous[-511:] + [_number(values)]
        else:
            points = list(deque((_number(v) for v in values), maxlen=512))
            if not points:
                raise ValueError("empty chart")
        last = self._widgets.get(self._key("chart", label), {})
        fields = {k: last[k] for k in ("x_label", "unit", "threshold") if k in last}
        if x_label is not None:
            fields["x_label"] = _string(x_label, 32)
        if unit is not None:
            fields["unit"] = _string(unit, 32)
        if threshold is not None:
            fields["threshold"] = _number(threshold)
        self._set("chart", label, values=points, **fields)

    def text(self, label, text):
        self._set("text", label, text=_string(text, 4096))

    def table(self, label, columns, rows):
        columns = [_string(c, 80) for c in _items(columns, 1, 12)]
        n = len(columns)
        rows = [[_value(v, blank=True) for v in _items(row, n, n)]
                for row in _items(rows, 0, 100)]
        self._set("table", label, columns=columns, rows=rows)

    def image(self, label, path):
        """Copy a local image under a generated, single-component filename."""
        self._key("image", label)
        ext, data = _image(path)
        if sum(self._images.values()) - self._images.get(label, 0) + len(data) > 2 * _MIB:
            raise ValueError("images exceed 2 MiB combined")
        self._images[label] = len(data)
        name = f"image-{list(self._images).index(label)}.{ext}"
        self._pending[label] = name, data
        self._set("image", label, src=name)

    def track(self, iterable, *, total=None, label="进度", unit="项"):
        """Count completed iterations, flushing on exhaustion or generator close."""
        if total is None:
            if not isinstance(iterable, Sized):
                raise ValueError("supply total= for an iterable with no length")
            total = len(iterable)
            if not total:
                return
        self.progress(0, total, unit, label)
        try:
            for i, item in enumerate(iterable, 1):
                yield item
                self.progress(i, total, unit, label)
        finally:
            self.flush()


def track(iterable, task_id, *, flow=None, project=".", min_interval=0.25,
          total=None, label="进度", unit="项"):
    """Shortcut for a display containing a single progress widget."""
    display = Display(task_id, flow=flow, project=project, min_interval=min_interval)
    return display.track(iterable, total=total, label=label, unit=unit)
