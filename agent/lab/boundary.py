"""An unchanged generated scene where the sheet rounds a crossing to −0.0.

A retrospective numerical example. No model or Sentry calls. The stored paths
and tool samples can be checked with the Python standard library alone.
"""

import json
import math
from fractions import Fraction
from itertools import pairwise
from pathlib import Path

from lab.consequences import gap_at

FILE = Path(__file__).resolve().parents[1] / "release/assets/precision.json"
SCENE = 164212
SAMPLE = 2897


def build():
    """Regenerate one selected example with the original simulator."""
    from prototypes.ghost import case, contact, intervals, minimum

    scene = case(SCENE)
    data = {
        "scope": "Numerical stress test only. No model run.",
        "scene": scene,
        "contact_sheet": {k: contact(scene, k) for k in "ABC"},
        "crossings": {k: intervals(scene, k) for k in "ABC"},
        "minima": {k: list(minimum(scene, k)) for k in "ABC"},
    }
    inspect(data)
    FILE.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8", newline="\n")


def relative(beam, mark):
    time, x, y = mark
    offset = beam["start"] + Fraction(time, 4000) * (beam["end"] - beam["start"])
    return x - 2 * time, y - offset


def squared(beam, left, right):
    """Return coefficients for squared distance minus radius² in local time."""
    x, y = relative(beam, left)
    dx, dy = relative(beam, right)
    dt = right[0] - left[0]
    vx, vy = Fraction(dx - x, dt), (dy - y) / dt
    return vx * vx + vy * vy, 2 * (x * vx + y * vy), x * x + y * y - beam["radius"] ** 2


def geometry(scene, k):
    beam = scene["rack"][k]
    r = beam["radius"]
    spans, minima = [], []
    for track in scene["tracks"]:
        for left, right in pairwise(track):
            a, b, c = squared(beam, left, right)
            dt = right[0] - left[0]
            at = min(dt, max(0, -b / (2 * a)))
            depth = a * at**2 + b * at + c
            minima.append((depth, left[0] + at))
            if depth < 0:
                delta = math.sqrt(b * b - 4 * a * c)
                spans.append(
                    [
                        max(left[0], left[0] + (-b - delta) / (2 * a)),
                        min(right[0], left[0] + (-b + delta) / (2 * a)),
                    ]
                )
    # The short B crossing is inside one segment. A crosses a 500 ms knot.
    merged = []
    for start, end in sorted(spans):
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    delta, t = min(minima)
    # Rationalise the difference to retain precision near contact.
    gap = float(delta) / (math.sqrt(delta + r * r) + r)
    return [gap, float(t)], merged


def inspect(data):
    scene = data["scene"]
    assert scene["id"] == f"G{SCENE}"
    sheet = data["contact_sheet"]
    # Recompute the coarse choices and both ends of the refinement window.
    for k in "ABC":

        def frame(t, beam=k):
            return round(gap_at(scene, beam, t), 4)

        assert len(sheet[k]) == 8
        for start, pair in zip(range(0, 4000, 500), sheet[k], strict=True):
            coarse = min(range(start, start + 501, 5), key=frame)
            value, at = min(
                (frame(t), t)
                for t in range(max(start, coarse - 5), min(start + 500, coarse + 5) + 1)
            )
            assert pair == [at, value]
        minimum, spans = geometry(scene, k)
        for x, y in zip(minimum, data["minima"][k], strict=True):
            assert abs(x - y) < 1e-8
        assert len(spans) == len(data["crossings"][k])
        for actual, expected in zip(spans, data["crossings"][k], strict=True):
            assert all(abs(x - y) < 1e-8 for x, y in zip(actual, expected, strict=True))
    pick = next(k for k in "ABC" if all(y >= 0 for _, y in sheet[k]))
    correct = next(k for k in "ABC" if not data["crossings"][k])
    assert (pick, correct) == ("B", "C")
    sample, printed = min(sheet[pick], key=lambda z: z[1])
    assert sample == SAMPLE and printed == 0 and math.copysign(1, printed) == -1
    # Prove the original sample was inside the rim without rounding a square root.
    left, right = scene["tracks"][1][5:7]
    a, b, c = squared(scene["rack"]["B"], left, right)
    dt = SAMPLE - left[0]
    squared_delta = a * dt**2 + b * dt + c
    assert squared_delta == Fraction(-349839, 16000000)
    raw = gap_at(scene, "B", SAMPLE)
    assert -0.000018 < raw < -0.000017
    start, end = data["crossings"]["B"][0]
    assert start < SAMPLE < end and 0.30123 < end - start < 0.30124
    return raw, end - start


def verify():
    raw, duration = inspect(json.loads(FILE.read_text(encoding="utf-8")))
    print(
        f"G{SCENE} · numerical stress case · {raw:.9f} mm rounds to -0.0 on B. "
        f"The crossing lasts {duration:.5f} ms. The path rules out B and allows C."
    )


def scan():
    """Repeat the larger, post hoc search. Simulation only, no model runs."""
    from prototypes.ghost import case, contact, minimum

    # Relative motion on a 500 ms segment stays below 3.32 mm/ms. Bound x
    # rounding by one mm over the whole segment. Include beam drift in y.
    vmax = math.hypot(2 + 0.8 + 1 / 500, (1160 - 340) / 500 + 520 / 4000)
    assert vmax < 3.32
    # Every endpoint is on the coarse grid. At an interior minimum,
    # velocity is perpendicular to the radius. Over 2.5 ms a penetration
    # of 0.1 mm still reaches a negative sample at the smallest radius.
    # Larger radii only strengthen the bound. Refinement keeps that point.
    assert math.hypot(439.9, 3.32 * 2.5) < 440 - 0.00005
    candidates = 0
    failures = []
    for i in range(2000, 802000):
        scene = case(i)
        for k in "ABC":
            gap, _ = minimum(scene, k)
            if -0.10000001 < gap <= 0.00000001:
                candidates += 1
                value, at = min((v, t) for t, v in contact(scene, k))
                if gap < 0 <= value:
                    failures.append((i, k, at, value))
                    print("Review", i, k, at, value, flush=True)
        if (i - 1999) % 100000 == 0:
            print(f"Through G{i} · {candidates} close candidates", flush=True)
    assert candidates == 384
    assert failures == [(SCENE, "B", SAMPLE, -0.0)]
    print("800,000 generated scenes · one crossing rounded to zero")


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--scan",
        action="store_true",
        help="Repeat the 800,000-scene numerical search offline.",
    )
    args = parser.parse_args()
    verify()
    if args.scan:
        scan()
