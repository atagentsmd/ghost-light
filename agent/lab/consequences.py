"""Recheck retrospective comparisons using the bundled exports alone.

Run python -m lab.consequences in the extracted source folder. The calculations
compare measurements on recorded runs. They cannot reveal a model's reasoning
or isolate the effects of changing individual tool calls.
"""

import csv
import json
import math
from collections import Counter, defaultdict
from itertools import pairwise
from pathlib import Path
from statistics import mean

ASSETS = Path(__file__).resolve().parents[1] / "release/assets"
ARMS = ("plain", "proof")


def check(condition, message):
    if not condition:
        raise ValueError(message)


def segments(light, track):
    """Actor position relative to the beam center, then velocity in mm/ms."""

    def position(mark):
        t, x, y = mark
        offset = light["start"] + t * (light["end"] - light["start"]) / 4000
        return complex(x - 2 * t, y - offset)

    for a, b in pairwise(track):
        origin = position(a)
        yield a[0], b[0], origin, (position(b) - origin) / (b[0] - a[0])


def actor_pass(light, track):
    """Minimum edge gap, earliest time of minimum, total time strictly inside."""
    radius = light["radius"]
    candidates = []
    inside = 0.0
    for start, end, p, v in segments(light, track):
        dt = end - start
        # Project onto the infinite line. Clamp only when scoring this segment.
        center = -(p / v).real if v else 0
        t = min(dt, max(0, center))
        candidates.append((abs(p + v * t) - radius, start + t))
        # The chord is symmetric around the unclamped projection.
        half_chord_sq = radius**2 - abs(p + v * center) ** 2
        if half_chord_sq > 0:
            half = math.sqrt(half_chord_sq) / abs(v) if v else math.inf
            inside += max(0, min(dt, center + half) - max(0, center - half))
    gap, at = min(candidates)
    return gap, at, inside


def gap_at(scene, beam, at):
    return min(
        abs(p + v * (at - start)) - scene["rack"][beam]["radius"]
        for track in scene["tracks"]
        for start, end, p, v in segments(scene["rack"][beam], track)
        if start <= at <= end
    )


def other_actor_matches(data):
    """For errors over 1 mm, compare both rounded values for the other actor."""
    misses, matches = [], []
    for row in data["rows"]:
        scene = data["scenes"][row["scene"]]
        beam = "C" if row["choice"] == "HOLD" else row["choice"]
        first, other = sorted(
            actor_pass(scene["rack"][beam], track) for track in scene["tracks"]
        )
        if abs(row["mm"] - first[0]) > 1:
            misses.append(row["trace"])
            if (row["mm"], row["at"]) == (round(other[0]), round(other[1])):
                matches.append(row["trace"])
    return misses, matches


def margin_requirements(margin):
    """Recover the two G012 briefs by trace ID, independently of the verdict."""
    required = {}
    check(set(margin) == {"0", "200"}, "Margin briefs")
    for gap, study in margin.items():
        question = (
            f"Which is the widest usable follow spot with the {gap} mm requirement?"
        )
        check(len(study["runs"]) == 12, "Margin count")
        for run in study["runs"]:
            check(run["conversation"]["firstInput"] == question, "Margin question")
            check(run["trace"] not in required, "Duplicate margin trace")
            required[run["trace"]] = int(gap)
    return required


def frame_errors(data):
    """Absolute discrepancies in mm at the reported times, before any rounding."""
    errors = {}
    for row in data["rows"]:
        scene, trace = data["scenes"][row["scene"]], row["trace"]
        check(trace not in errors, "Repeated frame trace")
        # Both briefs ask for the signed edge gap before any margin adjustment.
        beam = "C" if row["choice"] == "HOLD" else row["choice"]
        errors[trace] = abs(row["mm"] - gap_at(scene, beam, row["at"]))
    return errors


def unavoidable_flags(errors, misses):
    """The tightest error to catch bounds every single-threshold screen.

    To flag every miss, the cutoff must be strictly below the smallest
    reported-time discrepancy among them. Every valid reading at or above
    this discrepancy must then be flagged, even one exactly tied.
    """
    misses = set(misses)
    bound = min(errors[t] for t in misses)
    return bound, {t for t, err in errors.items() if err >= bound and t not in misses}


def spot_checks(data, required, frame_tolerance=1):
    """Audit one frame at the claimed time, then score the cue over all motion."""
    follow_up = {r["trace"] for r in data["rows"] if r["study"] == "margin"}
    check(follow_up == set(required), "Margin trace join")
    check(0 <= frame_tolerance < math.inf, "Invalid frame tolerance")
    flagged = {t for t, err in frame_errors(data).items() if err > frame_tolerance}
    wrong = set()
    for row in data["rows"]:
        scene, trace = data["scenes"][row["scene"]], row["trace"]

        # As in lab.margin.threshold, exact contact with the limit is allowed.
        # Use the continuous paths of BOTH actors, never the model's timestamp.
        limit = required.get(trace, 0)
        expected = "HOLD"
        for key in "ABC":
            if all(
                actor_pass(scene["rack"][key], track)[0] >= limit
                for track in scene["tracks"]
            ):
                expected = key
                break
        if row["choice"] != expected:
            wrong.add(trace)
    return flagged, wrong


def check_stage(sessions, distances, margin):
    for name in ("spill", "hold", "repeat"):
        run = sessions[name]
        for span in (run["row"], run["steps"][-1]["row"]):
            message = json.loads(span["gen_ai.output.messages"])[0]
            check(json.loads(message["parts"][0]["content"]) == run["decision"], name)

    spill = sessions["spill"]
    (blocking,) = [x for x in spill["steps"] if x.get("tool")]
    check(blocking["tool"] == "blocking", "G113 has no preview")
    scene = json.loads(blocking["row"]["gen_ai.tool.call.result"])
    for key in ("tracks", "rack"):
        check(scene[key] == distances["scenes"]["G113"][key], "G113 blocking")
    h1, h2 = [actor_pass(scene["rack"]["B"], tr) for tr in scene["tracks"]]
    answer = spill["decision"]
    check(
        (answer["choice"], answer["minimum_mm"], answer["at_ms"]) == ("B", 72, 3251),
        "G113 decision",
    )
    check(tuple(round(x, 2) for x in h2) == (71.67, 3250.51, 0), "G113 H2")
    check(tuple(round(x, 2) for x in h1) == (-89.44, 862.18, 251.47), "G113 H1")
    misses, matches = other_actor_matches(distances)
    check(len(misses) == 5 and matches == [spill["trace"]], "Other actor matches")
    print(
        f"G113 B · H2 {h2[0]:+.2f} mm at {h2[1]:.2f} ms · H1 {h1[0]:+.2f} mm "
        f"at {h1[1]:.2f} ms, inside for {h1[2]:.2f} ms"
    )
    print(
        f"Other actor · both rounded values match in {len(matches)} of {len(misses)} "
        f"misses among {len(distances['rows'])} structured answers"
    )

    flagged, wrong = spot_checks(distances, margin_requirements(margin))
    check(wrong == {spill["trace"]}, "Only G113 chose the wrong cue")
    check(flagged == set(misses) - wrong, "Reported-time flags")
    at = gap_at(scene, "B", answer["at_ms"])
    check(round(at, 3) == 71.672, "G113 at reported time")
    print(
        f"Reported time · flagged {len(flagged)} of {len(misses)} gap errors over 1 mm "
        f"and 0 of {len(distances['rows']) - len(misses)} within tolerance. "
        f"The only wrong cue passed · G113 B at 3251 ms was {at:+.3f} mm."
    )

    errors = frame_errors(distances)
    bound, valid = unavoidable_flags(errors, misses)
    check(bound == errors[spill["trace"]] and len(valid) == 25, "One-frame lower bound")
    print(
        f"To catch all five · a fixed one-frame tolerance must be below {bound:.9f} mm "
        f"(rounded). At least {len(valid)} accurate measurements would also be flagged."
    )

    # Same scene and model, opposite cues. HOLD requires the reading for C.
    # Both reported whole millimetres. Lowering the tolerance below half
    # a millimetre can penalize ordinary rounding without catching the miss.
    repair = sessions["hold"]
    call = repair["decision"]
    check(
        (call["choice"], call["minimum_mm"], call["at_ms"]) == ("HOLD", -48, 867),
        "G113 with sheet",
    )
    corrected = gap_at(scene, "C", call["at_ms"])
    check(round(corrected, 5) == -48.45142, "G113 C at 867 ms")
    check(
        round(at) == answer["minimum_mm"] and round(corrected) == call["minimum_mm"],
        "Both reported gaps round correctly at their own times",
    )
    check(
        repair["trace"] in valid
        and bound < 0.4 < errors[repair["trace"]]
        and math.isclose(errors[repair["trace"]], abs(call["minimum_mm"] - corrected)),
        "Correct HOLD is flagged before the wrong B",
    )
    print(
        f"G113 · at the reported time B differs by {bound:.5f} mm, "
        f"HOLD by {errors[repair['trace']]:.5f} mm. "
        "A 0.4 mm screen flags only HOLD in this pair."
    )

    # Also check contrary details in the free text. These are approximate claims.
    check("1281 ms, with −11 mm" in answer["why"], "G113 A claim")
    check(
        "246 mm minimum clearance near 1604 ms"
        in sessions["repeat"]["decision"]["why"],
        "G012 repeat claim",
    )
    a = gap_at(scene, "A", 1281)
    b = gap_at(sessions["scene"], "B", 1604)
    check((round(a, 2), round(b, 2)) == (470.79, 265.69), "G113 A and G012 B")
    print(f"G113 A at 1281 ms · {a:+.2f} mm · G012 repeat B at 1604 ms · {b:+.2f} mm")


def clock_values(row, clock):
    """Three endpoints on one trace, all expressed in milliseconds."""
    starts = clock["precise_starts"]
    lo, hi = min(starts), max(starts)
    check(row["stage"] == clock["stage"], "Wrong study for trace")
    check(math.isclose(float(row["seconds"]) * 1000, clock["root_ms"]), "Root duration")
    check(clock["timeSpan"] == 1000 * (math.floor(hi) - math.floor(lo)), "List span")
    return {
        "list": clock["timeSpan"],
        "starts": (hi - lo) * 1000,
        "root": clock["root_ms"],
    }


def scene_pairs(rows, clocks, repeats):
    """Pair within scene only after averaging the repetitions of each arm."""
    groups = defaultdict(dict)
    for r in rows:
        check(r["variant"] in ARMS, "Unknown toolset")
        group = groups[r["scene"], r["variant"]]
        trial = int(r["trial"])
        check(1 <= trial <= repeats and trial not in group, "Unexpected repetition")
        group[trial] = clock_values(r, clocks[r["trace"]])
    pairs = {}
    for scene in sorted({r["scene"] for r in rows}):
        arms = [groups[scene, v] for v in ARMS]
        check(all(len(g) == repeats for g in arms), f"Incomplete pair for {scene}")
        pairs[scene] = {
            k: tuple(mean(t[k] for t in g.values()) for g in arms)
            for k in ("list", "starts", "root")
        }
    return pairs


def compare_directions(pairs, field):
    """Count a reversal only for strictly opposite orderings. Keep ties separate."""
    result = Counter()
    for pair in pairs.values():
        a, b = pair[field]
        x, y = pair["root"]
        if a == b or x == y:
            result["tie"] += 1
        elif (a < b) != (x < y):
            result["reversal"] += 1
        else:
            result["same"] += 1
    return result


def check_clocks(astra, sol, clocks):
    pairs = scene_pairs(astra, clocks, 2)
    check(len(pairs) == 64, "Astra scene count")
    for field, expected in (
        ("list", (4812.50, 1664.06, 65.42)),
        ("starts", (4803.43, 1694.25, 64.73)),
        ("root", (7772.49, 4103.64, 47.20)),
    ):
        a, b = map(mean, zip(*(p[field] for p in pairs.values())))
        drop = 100 * (1 - b / a)
        check(tuple(round(x, 2) for x in (a, b, drop)) == expected, f"Astra {field}")
        print(f"Astra {field} · {a:.2f} to {b:.2f} ms · down {drop:.2f}%")

    pairs = scene_pairs(sol, clocks, 1)
    for field, reversals, ties in (("list", 8, 4), ("starts", 12, 0)):
        counts = compare_directions(pairs, field)
        check(
            len(pairs) == 32
            and counts["reversal"] == reversals
            and counts["tie"] == ties,
            f"Sol {field} ranking",
        )
        print(
            f"Sol {field} vs root · {reversals} reversed, {ties} tied, "
            f"{counts['same']} unchanged across {len(pairs)} pairs"
        )
    for scene, listed, root in (
        ("G108", (1000, 2000), (6114.61, 3753.63)),
        ("G113", (1000, 1000), (6011.15, 3016.66)),
    ):
        p = pairs[scene]
        check(
            p["list"] == listed and tuple(round(x, 2) for x in p["root"]) == root,
            f"Sol {scene} clocks",
        )
        print(
            f"{scene} · list {p['list'][0]:.0f} to {p['list'][1]:.0f} ms · "
            f"root {p['root'][0]:.2f} to {p['root'][1]:.2f} ms"
        )


def check_join(rows, clocks, decisions):
    """Tie the analysis to individual traces across all three files."""
    for r in rows:
        trace = r["trace"]
        d = decisions[trace]
        expected = "-".join(
            [r["scene"], r["model"].split("-")[-1], r["variant"], r["trial"]]
        )
        check(
            d["trial"] == expected
            and d["study"] == r["stage"]
            and d["scene"] == r["scene"],
            "Trial join",
        )
        check(
            (d["choice"], d["mm"], d["at"])
            == (r["choice"], float(r["said_mm"]), float(r["said_ms"])),
            "Decision join",
        )
        check(int(r["tools"]) == len(d["tools"]), "Tool count")
        check(
            len(clocks[trace]["precise_starts"])
            == 1 + len(d["tools"]) + int(r["calls"]),
            "Chat count",
        )
        check(int(r["input"]) + int(r["output"]) == int(r["tokens"]), "Usage sum")


def check_usage(astra, decisions):
    totals = {}
    for arm, expected in (
        ("plain", {"blocking": 128, "rehearse": 252}),
        ("proof", {"blocking": 127, "contact_sheet": 128}),
    ):
        rows = [r for r in astra if r["variant"] == arm]
        tools = Counter()
        for r in rows:
            names = decisions[r["trace"]]["tools"]
            check(
                names.count("contact_sheet") == int(r["sheet"]) == int(arm == "proof"),
                "Sheet use",
            )
            tools.update(names)
        check(tools == expected, "Tool mix")
        totals[arm] = tuple(sum(int(r[k]) for r in rows) for k in ("input", "output"))
    two = [r for r in astra if int(r["calls"]) == 2]
    check(Counter(r["variant"] for r in two) == {"proof": 127}, "Two model calls")
    check(sum(int(r["tools"]) == 2 for r in two) == 126, "Both tools in one turn")
    check(
        totals == {"plain": (368527, 24860), "proof": (161398, 16691)}, "Token totals"
    )
    i, o = (a - b for a, b in zip(totals["plain"], totals["proof"]))
    print(
        f"Astra · 0 to {len(two)} of 128 runs finished in two model calls · "
        f"inputs account for {i:,} of {i + o:,} fewer tokens ({100 * i / (i + o):.1f}%)"
    )


def verify():
    def load(name):
        return json.loads((ASSETS / name).read_text(encoding="utf-8"))

    with (ASSETS / "trials.csv").open(newline="", encoding="utf-8") as stream:
        trials = list(csv.DictReader(stream))
    timing = load("clock-audit.json")
    clocks = {r["trace"]: r for r in timing}
    distances = load("distances.json")
    decisions = {r["trace"]: r for r in distances["rows"]}
    check(len(clocks) == len(timing) == 762, "Unique clock records")
    check(len(decisions) == len(distances["rows"]) == 442, "Unique structured answers")
    check(len({r["trace"] for r in trials}) == len(trials) == 408, "Unique trials")
    astra = [r for r in trials if r["stage"] == "confirm"]
    sol = [r for r in trials if r["stage"] == "compare"]
    check_join(astra + sol, clocks, decisions)
    check_stage(load("sessions.json"), distances, load("margin.json"))
    check_usage(astra, decisions)
    check_clocks(astra, sol, clocks)
    print(
        "Retrospective checks on the same runs. Numerical matches cannot establish intent."
    )


if __name__ == "__main__":
    verify()
