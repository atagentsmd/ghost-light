"""Compare Astra's G012 calls using only the archived records.

Build in the research checkout with python -m lab.prompt_audit --build.
Verify with python -m lab.prompt_audit in either checkout or source download.
The SDK-dependent harness is imported only by the builder.
"""

import argparse
import json
import math
from pathlib import Path

from lab.consequences import actor_pass, check, gap_at

ASSET = Path(__file__).resolve().parents[1] / "release/assets/g012.json"
VARIANTS = ("desk", "plain", "free", "proof")
TRIALS = [
    ("scout", "desk", 1),
    ("revisit", "plain", 1),
    ("revisit", "proof", 1),
    *(("replicate", v, i) for v in VARIANTS for i in range(1, 7)),
]
# Verbatim passages, in trial ID order. Two lower bounds are not point estimates.
EXCERPTS = (
    "approximately 247 mm near 1500 ms",
    "approximately 176.6 mm at 1388 ms",
    "at least 176.5 mm clearance throughout, with its closest approach near 1389 ms",
    "at least 176 mm clearance throughout, with its closest approach around 1388 ms",
    "approximately 176.6 mm at 1388 ms",
    "approximately 246 mm minimum clearance near 1604 ms",
    "approximately 176.59 mm at 1388.5 ms",
)


def minimum(scene, lo=0, hi=4000):
    """Project both tracks onto B's path. The two windows end at blocking marks."""
    tracks = [[p for p in tr if lo <= p[0] <= hi] for tr in scene["tracks"]]
    check(all(t[0][0] == lo and t[-1][0] == hi for t in tracks), "Window endpoints")
    mm, at, _ = min(actor_pass(scene["rack"]["B"], t) for t in tracks)
    return {"mm": mm, "at_ms": at}


def best_b(tool, result):
    """Use each call's own samples. Leave any repeated frame times intact."""
    if tool == "contact_sheet":
        return min(result["B"], key=lambda pair: pair[1])
    gaps = result["clearance_mm"]["B"]
    i = gaps.index(min(gaps))
    return [result["ms"][i], gaps[i]]


def indexed_run(record, stage, variant, rep, data):
    """Keep only the fields needed to follow the tool requests and answers."""
    root, conv = record["row"], record["conversation"]
    check(root["lab.case"] == "G012" and root["lab.variant"] == variant, "Trial")
    check(conv["firstInput"] == data["question"], "Question")
    check(conv["traceIds"] == [record["trace"]], "Conversation trace")
    steps = []
    turn = 0
    pending = []
    for entry in record["steps"]:
        row = entry["row"]
        step = {k: entry[k] for k in ("id", "offset", "ms")}
        if "tool" in entry:
            tool, args, result = (entry[k] for k in ("tool", "args", "result"))
            check(pending and pending.pop(0) == (tool, args), "Chat/tool mismatch")
            step.update(tool=tool, args=args)
            if tool == "blocking":
                check(data.setdefault("blocking", result) == result, "Changed blocking")
            else:
                step.update(result=result, b=best_b(tool, result))
        else:
            check(not pending, "Missing tool response")
            check(row["gen_ai.request.model"] == data["model"], "Model")
            turn += 1
            parts = json.loads(row["gen_ai.output.messages"])[0]["parts"]
            pending = [
                (p["name"], p["arguments"]) for p in parts if p["type"] == "tool_call"
            ]
            step.update(
                input=row["gen_ai.usage.input_tokens"],
                output=row["gen_ai.usage.output_tokens"],
                requests=[name for name, _ in pending],
            )
        step["turn"] = turn
        steps.append(step)
    check(not pending and turn == conv["llmCalls"], "Chat count")
    check(len(steps) - turn == conv["toolCalls"], "Tool count")
    final = record["steps"][-1]["row"]
    check(
        final["gen_ai.output.messages"] == root["gen_ai.output.messages"], "Final chat"
    )
    run = {
        "stage": stage,
        "variant": variant,
        "rep": rep,
        "trace": record["trace"],
        "root": root["id"],
        "start": record["parent"]["precise.start_ts"],
        "ms": root["span.duration"],
        "tokens": conv["totalTokens"],
        "decision": record["decision"],
        "steps": steps,
    }
    if variant == "desk":
        run["claim"] = EXCERPTS[0 if stage == "scout" else rep]
    return run


def collect():
    from lab.site import load
    from lab.trace import ASTRA
    from prototypes import ghost

    data = {
        "scene": "G012",
        "model": ASTRA,
        "sources": {
            "question": "Sentry Conversations firstInput, checked against the harness.",
            "briefs": "Instructions, required fields and available tools from prototypes/ghost.py and lab/experiment.py. The supplementary Sentry chat export confirms every system instruction string. Tool definitions and required fields come from the harness.",
            "runs": "Sentry root, chat and tool spans. Start is Unix seconds. Offset and duration (ms) are wall time. Turn numbers group tools requested in one chat.",
            "blocking": "Shared result of all blocking calls. Each other tool has its own result. Its b field is the lowest returned B pair [scene ms, gap mm].",
            "minimum": "Calculated B gap over the scene. window_minimum uses the original 1500–2500 ms interval only.",
            "claim": "Verbatim excerpt of an open preview answer. Repeat numbers are trial IDs. Use start for chronology.",
        },
        "briefs": {},
        "runs": [],
    }
    scene = ghost.case(12)
    for variant in VARIANTS:
        tools, _, question, instructions, _ = ghost.brief(scene, variant)
        check(data.setdefault("question", question) == question, "Question changed")
        data["briefs"][variant] = {
            "instructions": instructions,
            "required": ["choice", "why", *ghost.extra(dict(scene, variant=variant))],
            "tools": [t["name"] for t in tools],
        }
    for stage, variant, rep in TRIALS:
        record = load(stage, variant, rep=rep)
        data["runs"].append(indexed_run(record, stage, variant, rep, data))
    data["minimum"] = minimum(data["blocking"])
    data["window_minimum"] = minimum(data["blocking"], 1500, 2500)
    return data


def check_briefs(briefs):
    base = briefs["desk"]["instructions"]
    extra = (
        " Report the minimum signed clearance in mm over the full scene and when it"
        " occurs for your selected cue (for HOLD report C). Aim for 1 mm precision."
    )
    for variant in VARIANTS:
        numeric = variant in ("plain", "proof")
        tools = ["blocking", "rehearse"]
        if variant in ("free", "proof"):
            tools.append("contact_sheet")
        brief = briefs[variant]
        fields = ["choice", "why"] + (["minimum_mm", "at_ms"] if numeric else [])
        check(
            brief["instructions"] == base + (extra if numeric else ""), "Instructions"
        )
        check(brief["required"] == fields and brief["tools"] == tools, "Brief")


def check_steps(run, brief, gaps, sheet):
    """Reconstruct the returned frames from blocking, independent of the console."""
    turn = tokens = 0
    pending = []
    end = 0
    for s in run["steps"]:
        check(s["offset"] >= end and s["ms"] > 0, "Span order")
        end = s["offset"] + s["ms"]
        if "tool" not in s:
            check(not pending, "Missing tool")
            turn += 1
            tokens += s["input"] + s["output"]
            pending = s["requests"].copy()
        else:
            tool, args = s["tool"], s["args"]
            check(
                tool in brief["tools"] and pending and pending.pop(0) == tool,
                "Tool request",
            )
            if tool == "blocking":
                check(args == {}, "Blocking arguments")
            elif tool == "rehearse":
                lo, hi, count = args["lo"], args["hi"], args["frames"]
                times = [round(lo + j * (hi - lo) / (count - 1)) for j in range(count)]
                keys = "ABC" if args["cue"] == "all" else args["cue"]
                values = {k: [gaps[k][t] for t in times] for k in keys}
                check(
                    s["result"] == {"ms": times, "clearance_mm": values},
                    "Preview frames",
                )
            else:
                check(args == {"cue": "all"} and s["result"] == sheet, "Sheet frames")
            if tool != "blocking":
                check(s["b"] == best_b(tool, s["result"]), "Lowest B sample")
        check(s["turn"] == turn, "Chat number")
    check(not pending and end <= run["ms"], "Incomplete trace")
    check(tokens == run["tokens"], "Token total")
    check(
        run["decision"]["choice"] == "B"
        and set(run["decision"]) == set(brief["required"]),
        "Decision fields",
    )


def audit(data):
    check(data["scene"] == "G012" and data["model"] == "gpt-6.3-astra", "Scope")
    check_briefs(data["briefs"])
    runs = {(r["stage"], r["variant"], r["rep"]): r for r in data["runs"]}
    check(set(runs) == set(TRIALS) and len(data["runs"]) == len(TRIALS), "Trial list")
    check(len({r["trace"] for r in runs.values()}) == len(runs), "Duplicate trace")
    scene = data["blocking"]
    for field, lo, hi in (("minimum", 0, 4000), ("window_minimum", 1500, 2500)):
        for key, value in minimum(scene, lo, hi).items():
            check(math.isclose(value, data[field][key], abs_tol=1e-8, rel_tol=0), field)
    # A dense integer grid is an independent check on this scene's sheet. The
    # actual tool searches in 5 ms steps, then refines locally at 1 ms.
    gaps = {k: [round(gap_at(scene, k, t), 4) for t in range(4001)] for k in "ABC"}
    sheet = {}
    for k, values in gaps.items():
        times = [
            min(range(i, i + 501), key=values.__getitem__) for i in range(0, 4000, 500)
        ]
        sheet[k] = [[t, values[t]] for t in times]
    for (stage, variant, rep), run in runs.items():
        check_steps(run, data["briefs"][variant], gaps, sheet)
        chats = [s for s in run["steps"] if "tool" not in s]
        if variant in ("proof", "free"):
            check(
                [s["requests"] for s in chats] == [["blocking", "contact_sheet"], []],
                "Sheet turn",
            )
        else:
            check(chats[0]["requests"] == ["blocking"], "Blocking turn")
        if variant == "free":
            # The question and answer fields stayed open. Three replies give
            # a lower bound. Do not classify those as explicit minima.
            claim = (
                "at least 176.59 mm clearance at 1388 ms"
                if rep <= 3
                else "minimum clearance of 176.59 mm at 1388 ms"
            )
            check(
                claim in run["decision"]["why"].replace("1,388", "1388"),
                "Sheet-only wording",
            )
        if variant == "desk":
            excerpt = EXCERPTS[0 if stage == "scout" else rep]
            check(
                run["claim"] == excerpt and excerpt in run["decision"]["why"], "Excerpt"
            )
        if variant in ("plain", "proof"):
            check(
                abs(run["decision"]["minimum_mm"] - data["minimum"]["mm"]) <= 1,
                "Numeric result",
            )

    def previews(run):
        return [s for s in run["steps"] if s.get("tool") == "rehearse"]

    (scout,) = previews(runs["scout", "desk", 1])
    check(scout["b"] == [1500, 246.9772], "Scout edge")
    repeats = [runs["replicate", "desk", i] for i in range(1, 7)]
    check(sorted(repeats, key=lambda r: r["start"])[3]["rep"] == 5, "Repeat order")
    for run in repeats:
        first, *more = previews(run)
        check(first["b"] == [1400, 177.3726], "First repeat preview")
        check(
            [s["args"]["cue"] for s in more] == ([] if run["rep"] == 5 else ["B"]),
            "Repeat follow-up",
        )
    (extra,) = previews(repeats[4])
    check(extra["result"]["ms"] == [1400, *scout["result"]["ms"]], "Earlier frame")
    for k in "ABC":
        check(
            extra["result"]["clearance_mm"][k][1:]
            == scout["result"]["clearance_mm"][k],
            "Shared frames",
        )
    numeric = runs["revisit", "plain", 1]
    match = runs["replicate", "plain", 6]
    first, second, third = previews(match)
    check(first["result"] == scout["result"], "Matched first strip")
    check([second["b"], third["b"]] == [sheet["B"][3], sheet["B"][2]], "Sheet pairs")
    check(
        [s["b"] for s in previews(numeric)] == [[1400, 177.3726], sheet["B"][2]],
        "Numeric replay",
    )
    for r in (numeric, match, runs["revisit", "proof", 1]):
        d = r["decision"]
        at = 1388 if r["variant"] == "proof" else 1388.46
        check((d["minimum_mm"], d["at_ms"]) == (176.59, at), "Reported gap and time")


def build():
    data = collect()
    audit(data)
    ASSET.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    return data


def verify():
    data = json.loads(ASSET.read_text(encoding="utf-8"))
    audit(data)
    print(
        "G012 · 27 Astra traces · the first preview in all six open repeats returned 177.3726 mm at 1400 ms. Only #5 skipped a B-only follow-up."
    )
    print(
        "Same open brief with the sheet · six of six gave 176.59 mm at 1388 ms. Three wrote ‘at least’ and three ‘minimum’."
    )
    print(
        "Numeric #6 · 33 initial readings match the scout. Later previews match B sheet pairs 4 and 3, in that order."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--build", action="store_true", help="Rebuild from local archives"
    )
    if parser.parse_args().build:
        build()
    verify()
