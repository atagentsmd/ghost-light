"""Verify the companion's measurements with just the Python standard library.

In the standalone download, run python -m lab.verify in the extracted folder.
In the research repository the same command uses release/assets.
"""

import csv
import itertools
import json
import math
import random
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
from statistics import mean

from lab.boundary import verify as check_boundary
from lab.consequences import verify as check_comparisons
from lab.frames import verify as check_frames
from lab.input_audit import verify as check_inputs
from lab.prompt_audit import verify as check_prompts

ASSETS = Path(__file__).resolve().parents[1] / "release/assets"


def load(name, **options):
    return json.loads((ASSETS / name).read_text(encoding="utf-8"), **options)


def closest(scene, beam):
    """Compute relative positions at marks, then minimize each straight segment."""
    light = scene["rack"][beam]

    def relative(mark):
        t, x, y = mark
        offset = light["start"] + (light["end"] - light["start"]) * t / 4000
        return complex(x - 2 * t, y - offset)

    candidates = []
    for track in scene["tracks"]:
        for left, right in itertools.pairwise(track):
            a, b = relative(left), relative(right)
            v = b - a
            u = 0 if not v else min(1, max(0, -(a / v).real))
            candidates.append(
                (abs(a + v * u) - light["radius"], left[0] + u * (right[0] - left[0]))
            )
    return min(candidates)


def check_generation(clocks, later):
    """Use the exported decimal milliseconds themselves, without a tolerance."""
    originals = load("clock-audit.json", parse_float=Decimal)
    assert {c["trace"] for c in originals} == set(clocks)
    assert sum(len(c["chat_ms"]) for c in originals) == 2046
    assert sum(len(c["tool_ms"]) for c in originals) == 1796
    for c in originals:
        chat, tools, client = c["chat_ms"], c["tool_ms"], c["client_ms"]
        assert len(c["precise_starts"]) == 1 + len(chat) + len(tools)
        assert all(0 < a < b for a, b in zip(client, chat, strict=True))
        assert all(t > 0 for t in tools)
        assert sum(chat) == c["generationDuration"]
        assert sum(chat) + sum(tools) < c["root_ms"]
    rows = [r for study in later.values() for r in study["runs"]]
    assert len(rows) == 24 and all(r["trace"] not in clocks for r in rows)
    calls = 0
    for r in rows:
        chats = [s["row"]["span.duration"] for s in r["steps"] if "tool" not in s]
        calls += len(chats)
        assert sum(chats) == r["conversation"]["generationDuration"]
        assert sum(chats) < r["parent"]["span.duration"]
    assert calls == 78
    print(
        "generationDuration · exact sum of chat spans in 762 original and 24 later runs"
    )


def check_margin(scene, report):
    """Independent closest point calculation. Derive the crossing times from speed."""
    traces = set()
    mismatches = []
    tied_starts = []
    for b, study in report.items():
        threshold = int(b)
        minima = {k: closest(scene, k) for k in "ABC"}
        expected = next((k for k in "ABC" if minima[k][0] >= threshold), "HOLD")
        assert study["expected"] == expected
        for k in minima:
            row = study["checks"][k]
            assert abs(minima[k][0] - row["gap"]) < 1e-8
        refs = minima["C" if expected == "HOLD" else expected]
        cells = Counter()
        errors = []
        for r in study["runs"]:
            traces.add(r["trace"])
            root = r["parent"]["precise.start_ts"]
            starts = [root] + [root + s["offset"] / 1000 for s in r["steps"]]
            conv = r["conversation"]
            assert conv["timeSpan"] == 1000 * (
                math.floor(max(starts)) - math.floor(root)
            )
            chat = [s for s in r["steps"] if "tool" not in s]
            final_two = [root + s["offset"] / 1000 for s in chat[-2:]]
            if math.floor(final_two[0]) == math.floor(final_two[1]):
                tied_starts.append(r["trace"])
            if json.loads(conv["lastOutput"]) != r["decision"]:
                mismatches.append(r["trace"])
                assert json.loads(conv["lastOutput"]) == json.loads(
                    chat[-2]["row"]["gen_ai.output.messages"]
                )
                assert r["decision"]["choice"] == "B"
                assert abs((final_two[1] - final_two[0]) - 0.874531) < 2e-6
            cells[r["model"], r["toolset"]] += 1
            d = r["decision"]
            for s in [r["row"], r["steps"][-1]["row"]]:
                parts = json.loads(s["gen_ai.output.messages"])[0]["parts"]
                assert (
                    json.loads(next(p["content"] for p in parts if p["type"] == "text"))
                    == d
                )
            assert d["choice"] == expected
            if abs(d["minimum_mm"] - refs[0]) > 1:
                errors.append((r["model"], r["toolset"]))
        assert len(cells) == 4 and set(cells.values()) == {3}
        assert errors == [("astra" if threshold else "sol", "plain")]
        print(
            f"New brief · {b} mm · 12/12 {expected}, 11/12 numeric estimates within 1 mm"
        )
    assert len(traces) == 24
    assert mismatches == tied_starts == ["5a7a53d6dee3416fa73337a54762f91f"]
    print(
        "New brief · 24 start ranges match · one tied pair, list returned previous tool request"
    )
    lo, hi = scene["tracks"][0][2:4]
    beam = scene["rack"]["B"]
    speed = math.hypot(
        (hi[1] - lo[1]) / 500 - 2,
        (hi[2] - lo[2]) / 500 - (beam["end"] - beam["start"]) / 4000,
    )
    gap, t = minima["B"]
    delta = math.sqrt((beam["radius"] + 200) ** 2 - (beam["radius"] + gap) ** 2) / speed
    intervals = report["200"]["checks"]["B"]["below"]
    assert len(intervals) == 1 and lo[0] < t - delta < t + delta < hi[0]
    assert max(abs(x - y) for x, y in zip(intervals[0], (t - delta, t + delta))) < 1e-7
    sol = next(r for r in report["0"]["runs"] if r["trace"].startswith("efd2ae92"))
    assert sol["decision"]["minimum_mm"] == round(gap + beam["radius"]) == 817
    assert [s["tool"] for s in sol["steps"] if "tool" in s] == ["blocking"]
    print(
        f"B · {200 - gap:.2f} mm short for {2 * delta:.2f} ms · center distance {gap + beam['radius']:.2f} mm"
    )


def distance_check():
    src = load("distances.json")
    assert len({r["trace"] for r in src["rows"]}) == len(src["rows"]) == 442
    misses = []
    matches = []
    for row in src["rows"]:
        s = src["scenes"][row["scene"]]
        key = "C" if row["choice"] == "HOLD" else row["choice"]
        g, t = closest(s, key)
        if abs(row["mm"] - g) <= 1:
            continue
        misses.append(row["trace"])
        if abs(row["at"] - t) <= 1 and round(g + s["rack"][key]["radius"]) == row["mm"]:
            assert row["tools"] == ["blocking"]
            matches.append(row["trace"][:8])
    assert len(misses) == 5 and sorted(matches) == ["efd2ae92", "f354d143"]
    print("442 numeric answers · 5 misses beyond 1 mm · 2 fit center distance and time")


def verify():
    if not __debug__:
        raise RuntimeError(
            "Verification needs assertions. Run python -E -m lab.verify without -O."
        )
    distance_check()
    a = load("sessions.json")
    orig, repeat = [
        next(s["result"] for s in a[k]["steps"] if s.get("tool") == "rehearse")
        for k in ("original", "repeat")
    ]
    assert repeat["ms"] == [1400] + orig["ms"] and len(orig["ms"]) == 11
    for k in "ABC":
        assert repeat["clearance_mm"][k][1:] == orig["clearance_mm"][k]
    assert repeat["clearance_mm"]["B"][0] == 177.3726
    print("33 shared values identical · repeat #5 adds one earlier frame")

    sessions = load("sessions.json")
    original = sessions["original"]
    gap, t = closest(sessions["scene"], "B")
    strip = next(x for x in original["steps"] if x.get("tool") == "rehearse")
    result = json.loads(strip["row"]["gen_ai.tool.call.result"])
    assert result["ms"][0] == 1500
    assert result["clearance_mm"]["B"][0] == 246.9772
    assert "247 mm" in original["decision"]["why"]
    assert abs(gap - 176.5873) < 0.0001
    print(
        f"G012 · first B sample 246.9772 mm · minimum {gap:.4f} mm at {t:.4f} ms · missed by {1500 - t:.2f} ms"
    )
    frames = next(
        x for x in sessions["revised"]["steps"] if x.get("tool") == "contact_sheet"
    )["result"]["B"]
    assert (
        len(frames) == 8
        and frames[2] == [1388, 176.5886]
        and min(frames, key=lambda pt: pt[1]) == frames[2]
    )
    check_margin(sessions["scene"], load("margin.json"))
    assert all(closest(sessions["other"], k)[0] < 0 for k in "ABC")
    print("G113 · all beams cross a hidden actor")
    clocks = {x["trace"]: x for x in load("clock-audit.json")}
    check_generation(clocks, load("margin.json", parse_float=Decimal))
    order = load("order-audit.json")["runs"]
    assert len(clocks) == len(order) == 762
    assert {r["trace"] for r in order} == set(clocks)
    for c in clocks.values():
        starts = [math.floor(s) for s in c["precise_starts"]]
        assert c["timeSpan"] == 1000 * (max(starts) - min(starts))
    assert (
        sum(1000 * round(c["root_ms"] / 1000) == c["timeSpan"] for c in clocks.values())
        == 0
    )
    assert (
        sum(
            1000 * math.floor(c["root_ms"] / 1000) == c["timeSpan"]
            for c in clocks.values()
        )
        == 7
    )
    deltas = [
        (max(c["precise_starts"]) - min(c["precise_starts"]), c["timeSpan"])
        for c in clocks.values()
    ]
    assert sum(1000 * round(d) == s for d, s in deltas) == 572
    assert sum(1000 * math.floor(d) == s for d, s in deltas) == 361
    print(
        "List matches · root rounded 0, root truncated 7, start range truncated 361, start range rounded 572, whole-second starts 762"
    )
    kinds = Counter()
    for r in order:
        starts = r["starts"]
        tied = len(starts) == 2 and math.floor(starts[0]) == math.floor(starts[1])
        assert tied == r["tied"]
        kinds[tied, r["listMatched"]] += 1
        if r["listMatched"] != "answer":
            assert r["lastOutput"] == r["previousOutput"] == r["secondRead"]
            assert r["lastOutput"] != r["finalAnswer"]
    assert kinds == {
        (True, "answer"): 3,
        (True, "preceding call"): 3,
        (False, "answer"): 756,
    }
    print("Six final-call ties · three summaries returned the preceding call")
    with (ASSETS / "trials.csv").open(encoding="utf-8", newline="") as f:
        trials = list(csv.DictReader(f))
    assert len({r["trace"] for r in trials}) == len(trials) == 408
    groups = defaultdict(list)
    for row in trials:
        assert int(row["input"]) + int(row["output"]) == int(row["tokens"])
        assert (
            abs(1000 * float(row["seconds"]) - clocks[row["trace"]]["root_ms"])
            < 0.00001
        )
        if row["stage"] == "confirm":
            groups[row["scene"], row["variant"]].append(row)
            assert row["choice"] == row["expected"]
            assert abs(float(row["minimum"]) - float(row["said_mm"])) <= 1
    assert len(groups) == 128 and all(len(v) == 2 for v in groups.values())
    scenes = sorted({k for k, _ in groups})
    assert len(scenes) == 64
    for variant in ("plain", "proof"):
        choices = Counter(
            row["choice"] for scene in scenes for row in groups[scene, variant]
        )
        assert choices == {"A": 12, "B": 32, "C": 52, "HOLD": 32}
    print("Astra · 64 paired scenes · each condition chose A 12, B 32, C 52, HOLD 32")
    for metric in ("tokens", "seconds", "usd"):

        def values(v, metric=metric):
            return [mean(float(r[metric]) for r in groups[k, v]) for k in scenes]

        a, b = values("plain"), values("proof")
        assert all(y < x for x, y in zip(a, b))
        rng = random.Random(86109)
        distribution = []
        for _ in range(10000):
            sample = rng.choices(range(len(a)), k=len(a))
            distribution.append(
                100 * (1 - sum(b[j] for j in sample) / sum(a[j] for j in sample))
            )
        distribution.sort()
        low, high = (distribution[int(q * 9999)] for q in (0.025, 0.975))
        rate = 100 * (1 - mean(b) / mean(a))
        reported = load("statistics.json")["confirm"][metric]
        assert abs(reported["reduction"] - rate) < 1e-6
        assert all(
            abs(x - y) < 1e-6 for x, y in zip(reported["reductionCI"], [low, high])
        )
        print(
            f"Astra {metric} · {mean(a):.5f} to {mean(b):.5f} · down {rate:.1f}% · 95% interval {low:.1f}–{high:.1f}%"
        )
    check_comparisons()
    check_prompts()
    check_inputs()
    check_frames()
    check_boundary()
    print("Verified 762 archived sessions and 24 follow-up runs offline.")


if __name__ == "__main__":
    verify()
