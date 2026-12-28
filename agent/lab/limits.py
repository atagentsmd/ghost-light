"""Numerical checks only. No agent sees these sensitivity fixtures."""

import argparse
import json
from collections import Counter
from copy import deepcopy
from itertools import combinations, product
from pathlib import Path

from lab.consequences import check, gap_at
from lab.frames import simultaneous
from prototypes.ghost import case, contact, intervals, minimum

FIXTURES = range(2000, 12000)


def sample(c, k):
    return min(z for _, z in contact(c, k))


def limits():
    n = 0
    chosen = []
    for i in FIXTURES:
        c = case(i)
        for k in "ABC":
            z, t = minimum(c, k)
            n += 1
            if abs(z) <= 1:
                chosen.append(dict(case=i, beam=k, exact=z, at=t, preview=sample(c, k)))
    # Construct a sub-frame mathematical limit at the measured G012 minimum.
    c = deepcopy(case(12))
    k = "B"
    z, t = minimum(c, k)
    c["rack"][k]["radius"] += z + 0.0005
    x = intervals(c, k)
    boundary = dict(
        radius=c["rack"][k]["radius"],
        exact=minimum(c, k)[0],
        preview=sample(c, k),
        exposure=x,
        duration=x[0][1] - x[0][0],
    )
    assert boundary["exact"] < 0 < boundary["preview"]
    result = dict(
        candidateBeams=n,
        withinOneMM=len(chosen),
        signMismatch=sum((row["exact"] < 0) != (row["preview"] < 0) for row in chosen),
        constructedLimit=boundary,
        naturalCloseCases=chosen,
    )
    Path("experiments").mkdir(exist_ok=True)
    Path("experiments/numerical.json").write_text(
        json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n"
    )
    return result


def overlaps(windows):
    # Sharing an endpoint is allowed. Require a positive-length intersection.
    return any(
        max(a for a, _ in group) < min(b for _, b in group)
        for group in product(*windows)
    )


def proof_size(scene):
    """Fewest instants proving HOLD at 0 mm, or None for a usable beam."""
    windows = [intervals(scene, k) for k in "ABC"]
    if not all(windows):
        return None
    # Cross-check the per-segment verifier against the simulator's merged spans.
    one = overlaps(windows)
    check(one == any(simultaneous(scene, 0)), f"Overlap mismatch on {scene.get('id')}")
    if one:
        return 1
    # A pair at one instant leaves just one other beam to rule out.
    return 2 if any(overlaps(pair) for pair in combinations(windows, 2)) else 3


def frame_counts():
    return Counter(proof_size(case(i)) for i in FIXTURES)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--frames", action="store_true", help="Count HOLD proofs without writing files"
    )
    if parser.parse_args().frames:
        counts = frame_counts()
        print(f"{counts.total():,} fixtures at 0 mm · {counts[None]:,} allow a beam")
        print(
            f"{counts.total() - counts[None]:,} require HOLD · "
            f"{counts[1]:,} need one frame · {counts[2]:,} need two · {counts[3]:,} need three"
        )
        scene = case(2031)
        for k in "BC":
            for start, end in intervals(scene, k):
                print(
                    f"{scene['id']} · {k} exposure from {start:,.2f} to {end:,.2f} ms"
                )
        for t in (1000, 2500):
            gaps = " · ".join(f"{k} {gap_at(scene, k, t):+.2f} mm" for k in "ABC")
            print(f"{scene['id']} at {t:,} ms · {gaps}")
    else:
        r = limits()
        del r["naturalCloseCases"]
        print(r)
