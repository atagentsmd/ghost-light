"""G012 follow-up with a minimum gap given to the model before its first call."""

import argparse
import random
import sys
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from pathlib import Path

from prototypes import ghost

NAME = "Ghost Light"
extra = ghost.extra
audit = ghost.audit


def brief(c, variant):
    mode, gap = variant.split("-")
    tools, actions, _, prompt, options = ghost.brief(c, mode)
    prompt = prompt[: prompt.index("Avoid even")] + (
        "The designer requires a minimum gap of "
        + gap
        + " mm between the beam edge and each hidden actor throughout 0–4000 ms. "
        "Exactly meeting this minimum is allowed. If no beam qualifies choose HOLD. "
        "Give supporting times and measurements in at most 45 words. "
        "Report the minimum signed clearance in mm from the beam edge, before subtracting the required gap, "
        "and when it occurs for your selected cue (for HOLD report C). Aim for 1 mm precision."
    )
    return (
        tools,
        actions,
        f"Which is the widest usable follow spot with the {gap} mm requirement?",
        prompt,
        options,
    )


def threshold(c, gap):
    enlarged = deepcopy(c)
    for beam in enlarged["rack"].values():
        beam["radius"] += gap
    expected = "HOLD"
    checks = {}
    for key in "ABC":
        minimum, t = ghost.minimum(c, key)
        periods = ghost.intervals(enlarged, key)
        if expected == "HOLD" and minimum >= gap:
            expected = key
        checks[key] = dict(
            gap=minimum,
            closest=t,
            below=periods,
            duration=sum(b - a for a, b in periods),
        )
    return expected, checks


def evaluate(c, choice, steps):
    required = int(c["variant"].split("-")[1])
    expected, checks = threshold(c, required)
    return dict(
        expected=expected,
        correct=choice == expected,
        required=required,
        short_ms=0 if choice == "HOLD" else checks[choice]["duration"],
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--run",
        action="store_true",
        help="Make up to 24 paid sessions and send telemetry",
    )
    parser.add_argument("--stage", default="margin")
    args = parser.parse_args()
    if not args.run:
        scene = ghost.case(12)
        for gap in (0, 200):
            choice, checks = threshold(scene, gap)
            print(f"G012 · required gap {gap} mm · choose {choice}")
            for beam, row in checks.items():
                print(
                    f"  {beam}  {row['gap']:9.4f} mm at {row['closest']:7.2f} ms"
                    f"  ·  {row['duration']:6.2f} ms below the requirement"
                )
        return
    from lab.experiment import run_job
    from lab.trace import ASTRA, SOL, sdk, setup

    folder = Path("experiments") / args.stage / "ghost"
    folder.mkdir(exist_ok=True, parents=True)
    setup(True)
    jobs = []
    for label, model in (("astra", ASTRA), ("sol", SOL)):
        for mode in ("plain", "proof"):
            for limit in (0, 200):
                for i in (1, 2, 3):
                    k = f"{mode}-{limit}"
                    dest = folder / f"G012-{label}-{k}-{i}.json"
                    jobs.append(
                        (
                            sys.modules[__name__],
                            ghost.case(12),
                            model,
                            k,
                            args.stage,
                            i,
                            dest,
                        )
                    )
    random.Random(128047).shuffle(jobs)
    try:
        with ThreadPoolExecutor(3) as pool:
            list(pool.map(run_job, jobs))
    finally:
        sdk.flush(timeout=40)


if __name__ == "__main__":
    main()
