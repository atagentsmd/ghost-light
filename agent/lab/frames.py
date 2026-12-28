"""Which instants, if any, can prove that *none* of these beams works?

For the retrospective check, use the positions, sampled results and briefs
in the archive. No new tool call or classifier is involved. All thresholds
refer to the signed distance from the beam rim, in millimetres.
"""

import json
from collections import Counter
from itertools import product
from math import sqrt

from lab.consequences import (
    ASSETS,
    actor_pass,
    check,
    gap_at,
    margin_requirements,
    segments,
)


def violations(scene, key, margin):
    """Yield the start and end of each positive-length violation.

    Equality with the requested margin is permitted. Adjacent intervals
    remain separate so a single tangent contact cannot prove a violation.
    """
    light = scene["rack"][key]
    radius = light["radius"] + margin
    for track in scene["tracks"]:
        for left, right, delta, velocity in segments(light, track):
            # |delta + velocity * t|² < radius², in this segment's local time
            a = (velocity.conjugate() * velocity).real
            b = (delta.conjugate() * velocity).real
            c = (delta.conjugate() * delta).real - radius**2
            if not a:
                if c < 0:
                    yield left, right
                continue
            det = b * b - a * c
            if det <= 0:
                continue
            start = max(left, left + (-b - sqrt(det)) / a)
            end = min(right, left + (-b + sqrt(det)) / a)
            if start < end:
                yield start, end


def simultaneous(scene, margin):
    """One interval per overlap. Different beams may expose different actors."""
    windows = [list(violations(scene, k, margin)) for k in "ABC"]
    for triple in product(*windows):
        start = max(v[0] for v in triple)
        end = min(v[1] for v in triple)
        if start < end:
            yield start, end


def ruled_out(scene, at, margin):
    return {k for k in "ABC" if gap_at(scene, k, at) < margin}


def recorded(sessions, name, tool):
    (step,) = (s for s in sessions[name]["steps"] if s.get("tool") == tool)
    indexed = json.loads(step["row"]["gen_ai.tool.call.result"])
    check(indexed == step["result"], f"{step['id']} result changed")
    return indexed


def check_examples(sessions):
    repeat = recorded(sessions, "repeat", "rehearse")
    original = recorded(sessions, "original", "rehearse")
    check(repeat["ms"] == [1400] + original["ms"], "Earlier preview")
    check(sessions["repeat"]["steps"][-1]["id"] == "bbfcd24d5ba9a67a", "Repeat #5")
    ruled = {}
    for run in ("repeat", "spill"):
        scene = recorded(sessions, run, "blocking")
        check(
            all(
                scene[k] == sessions["scene" if run == "repeat" else "other"][k]
                for k in ("rack", "tracks")
            ),
            f"{run} blocking",
        )
        if run == "repeat":
            for i, t in enumerate(repeat["ms"]):
                for k in "ABC":
                    value = repeat["clearance_mm"][k][i]
                    check(round(gap_at(scene, k, t), 4) == value, f"{k} at {t} ms")
                    if i:
                        check(
                            value == original["clearance_mm"][k][i - 1], "Shared sample"
                        )
                ruled[t] = ruled_out(scene, t, 200)
            check(
                set.union(*(ruled[t] for t in original["ms"])) == {"A", "C"},
                "Original preview",
            )
            check(ruled[1400] == {"B"} and ruled[2300] == {"A", "C"}, "Two samples")
            check(not list(simultaneous(scene, 200)), "No common G012 instant")
            check(not ruled_out(scene, 1400, 0), "Use the right rule")
        else:
            check(sessions["spill"]["decision"]["at_ms"] == 3251, "Sol time")
            check(ruled_out(scene, 3251, 0) == {"A"}, "Reported frame")
            check(ruled_out(scene, 862.18, 0) == set("ABC"), "G113 at 862.18")
            gaps = [round(gap_at(scene, k, 862.18), 2) for k in "ABC"]
            check(gaps == [-185.40, -89.44, -48.25], "G113 gaps")
            start, end = next(simultaneous(scene, 0))
            check(round(start, 2) == 789.67 and round(end, 2) == 944.33, "G113 overlap")


def audit(data, required):
    """Count distinct scene/brief pairs. Replicates are never new scenes."""
    pairs = {(r["scene"], required.get(r["trace"], 0)) for r in data["rows"]}
    shared, separate = {}, set()
    for name, margin in sorted(pairs):
        scene = data["scenes"][name]
        invalid = {
            k
            for k in "ABC"
            if any(
                actor_pass(scene["rack"][k], track)[0] < margin
                for track in scene["tracks"]
            )
        }
        check(invalid == {k for k in "ABC" if list(violations(scene, k, margin))}, name)
        if len(invalid) != 3:
            continue
        overlap = list(simultaneous(scene, margin))
        if not overlap:
            separate.add((name, margin))
            continue
        # Verify an interior instant in each reported intersection.
        for start, end in overlap:
            check(ruled_out(scene, (start + end) / 2, margin) == invalid, name)
        shared[name, margin] = overlap
    return pairs, shared, separate


def hold_frames(data, required):
    # The numeric brief asks for a time on C when the decision is HOLD.
    # Evaluate the other two beams at that exact time, not at their minima.
    counts = Counter()
    for row in data["rows"]:
        if row["choice"] != "HOLD":
            continue
        limit = required.get(row["trace"], 0)
        scene = data["scenes"][row["scene"]]
        blocked = "".join(sorted(ruled_out(scene, row["at"], limit)))
        counts[limit, blocked] += 1
    return counts


def verify():
    def read(name):
        return json.loads((ASSETS / name).read_text(encoding="utf-8"))

    check_examples(read("sessions.json"))
    data = read("distances.json")
    required = margin_requirements(read("margin.json"))
    counts = hold_frames(data, required)
    check(
        counts == {(0, "ABC"): 93, (200, "AC"): 12},
        "HOLD readings at the reported instant",
    )
    pairs, shared, separate = audit(data, required)
    check(len(data["rows"]) == 442 and len(pairs) == 96, "Count unique briefs")
    check(
        len(
            {
                r["scene"]
                for r in data["rows"]
                if r["choice"] == "HOLD" and not required.get(r["trace"])
            }
        )
        == 22,
        "HOLD answer scenes",
    )
    check(len(shared) == 22 and all(limit == 0 for _, limit in shared), "Shared frames")
    check(separate == {("G012", 200)}, "Only G012 with margin requires two")
    print(
        "At the 93 reported HOLD times with no margin, all three beams fail. With 200 mm, 12 of 12 show only A and C failing at that time."
    )
    print("G113 · 862.18 ms rules out A, B and C at the original 0 mm threshold.")
    print(
        "G012 · Repeat #5 at 1,400 and 2,300 ms proves HOLD under the later 200 mm rule."
    )
    print(
        "Of 96 scene/threshold pairs, 23 require HOLD. All 22 at 0 mm allow a one-frame proof."
    )


if __name__ == "__main__":
    verify()
