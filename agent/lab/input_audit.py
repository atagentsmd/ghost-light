"""Compare the recorded Sentry chat inputs with the earlier indexed spans.

python -m lab.input_audit runs offline. The optional --fetch flag repeats
the read-only Sentry query and compares its results without writing files.
"""

import argparse
import csv
import hashlib
import json
import re
import subprocess
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "release/assets"
ASSET = ASSETS / "chat-inputs.json"
PROJECT = "sentry-challenge"
INPUT = "gen_ai.input.messages"
OUTPUT = "gen_ai.output.messages"
SYSTEM = "gen_ai.system_instructions"
CONVERSATION = "gen_ai.conversation.id"
FIELDS = ("trace", "span.op", CONVERSATION, INPUT, OUTPUT, SYSTEM)
REPEAT = "858fbadefca54211a8b7e3226279c8ac"
FINAL = "bbfcd24d5ba9a67a"
# Pin the scope of the optional query to the original 31 trace IDs.
SCOPE = "2c5b7734c712f01e12426f64e27a7f13bcf347fbb1d3755dc478feedac5c715a"
ASTRA = [
    ("scout", "desk", 1),
    ("revisit", "plain", 1),
    ("revisit", "proof", 1),
    *(
        ("replicate", v, n)
        for v in ("desk", "plain", "free", "proof")
        for n in range(1, 7)
    ),
]
# Non-root span IDs by precise.start_ts, checked against evidence/clocks in
# the repository tests. The earlier indexed rows can arrive out of order.
SOL = {
    ("G108", "plain"): ["842fed5b2d303750", "936aa549b12165d9", "866d0ec09043cef8"],
    ("G108", "proof"): [
        "bede46c2732508ff",
        "804459879b42e158",
        "b99aac1156f9727e",
        "8cf6fd20f6348ab7",
        "81613549ea498d8a",
        "854ece8ed33f2a60",
        "b155d4cfb86901fc",
    ],
    ("G113", "plain"): ["bab110548359841c", "bd8814fee689c697", "a485955b68a9584f"],
    ("G113", "proof"): [
        "a0d9245828b71713",
        "8a5d7feda7fb60a5",
        "910e91424394fa15",
        "9e4de4d8bacfa227",
        "95b638cbe03b86f9",
    ],
}


def evidence_paths():
    """Original indexed records required in the offline download."""
    return [
        *(f"evidence/{s}/ghost/G012-astra-{v}-{n}.json" for s, v, n in ASTRA),
        *(f"evidence/compare/ghost/{scene}-sol-{v}-1.json" for scene, v in SOL),
    ]


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def compact(value):
    # Same JSON representation as the SDK attributes in lab.trace.
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def references(data):
    """Resolve every trace and step independently of the new input export."""
    check(data["scene"] == "G012" and data["model"] == "gpt-6.3-astra", "Astra scope")
    astra = {(r["stage"], r["variant"], r["rep"]): r for r in data["runs"]}
    check(len(data["runs"]) == len(ASTRA) and set(astra) == set(ASTRA), "Astra runs")
    with (ASSETS / "trials.csv").open(encoding="utf-8", newline="") as stream:
        rows = [
            r
            for r in csv.DictReader(stream)
            if r["stage"] == "compare" and r["scene"] in ("G108", "G113")
        ]
    sol = {(r["scene"], r["variant"]): r for r in rows}
    check(len(rows) == len(SOL) and sol.keys() == SOL.keys(), "Sol runs")
    paths = iter(evidence_paths())
    for key in ASTRA:
        run = astra[key]
        order = [s["id"] for s in run["steps"]]
        yield run, "G012", data["model"], order, read(ROOT / next(paths))
    for key, order in SOL.items():
        run = sol[key]
        check(run["model"] == "gpt-6.2-sol" and run["trial"] == "1", "Sol scope")
        yield run, run["scene"], run["model"], order, read(ROOT / next(paths))


def check_trial(run, decision, root, steps, data):
    """Check the earlier span values against the separate trial downloads."""
    chats = [r for r in steps if r["span.op"] == "gen_ai.chat"]
    tools = [r for r in steps if r["span.op"] == "gen_ai.execute_tool"]
    check(chats[-1][OUTPUT] == root[OUTPUT], "Root output")
    check(decision["choice"] == root["lab.choice"], "Root choice")
    if run["stage"] == "compare":
        check(
            (int(run["calls"]), int(run["tools"])) == (len(chats), len(tools)),
            "Sol counts",
        )
        check(root["lab.expected"] == run["expected"], "Sol expected cue")
        check(
            (decision["choice"], decision["minimum_mm"], decision["at_ms"])
            == (run["choice"], float(run["said_mm"]), float(run["said_ms"])),
            "Sol answer",
        )
        for kind in ("input", "output"):
            tokens = sum(r[f"gen_ai.usage.{kind}_tokens"] for r in chats)
            check(tokens == int(run[kind]), f"Sol {kind} tokens")
        return
    check(run["root"] == root["id"] and decision == run["decision"], "Astra answer")
    for step, row in zip(run["steps"], steps, strict=True):
        if "tool" in step:
            result = data["blocking"] if step["tool"] == "blocking" else step["result"]
            check(
                row["span.op"] == "gen_ai.execute_tool"
                and step["tool"] == row["gen_ai.tool.name"]
                and compact(step["args"]) == row["gen_ai.tool.call.arguments"]
                and compact(result) == row["gen_ai.tool.call.result"],
                f"Astra tool {row['id']}",
            )
        else:
            check(row["span.op"] == "gen_ai.chat", "Astra chat")
            parts = json.loads(row[OUTPUT])[0]["parts"]
            names = [p["name"] for p in parts if p["type"] == "tool_call"]
            check(names == step["requests"], "Astra requests")


def check_trace(rows, data, run, scene, model, order, original):
    trace, variant = run["trace"], run["variant"]
    brief = data["briefs"][variant]
    index = {r["id"]: r for r in original}
    (root,) = [r for r in original if r["span.op"] == "gen_ai.invoke_agent"]
    check(
        len(original) == len(index) == len(order) + 1
        and set(index) == {root["id"], *order},
        f"Indexed spans {trace}",
    )
    for row in original:
        check(
            row["trace"] == trace
            and row["project.name"] == PROJECT
            and row[CONVERSATION] == root[CONVERSATION]
            and row["lab.case"] == scene
            and row["lab.variant"] == variant,
            f"Indexed scope {trace}",
        )
    steps = [index[k] for k in order]
    ids = [r["id"] for r in steps if r["span.op"] == "gen_ai.chat"]
    check([r["id"] for r in rows] == ids, f"Chat span IDs or order {trace}")
    captured = {r["id"]: r for r in rows}

    # No input from the new export is used to construct expected history.
    history = [
        {"role": "user", "parts": [{"type": "text", "content": data["question"]}]}
    ]
    pending, used = [], set()
    counts = Counter()
    for source in steps:
        sid = source["id"]
        if source["span.op"] == "gen_ai.execute_tool":
            check(pending, f"Unexpected tool {sid}")
            call = pending.pop(0)
            name = source["gen_ai.tool.name"]
            check(
                name == call["name"]
                and name in brief["tools"]
                and source["gen_ai.tool.call.arguments"] == compact(call["arguments"]),
                f"Tool request {sid}",
            )
            # The earlier tool rows lack call.id. The preceding assistant
            # output supplies it. The next input must carry that same ID.
            content = source["gen_ai.tool.call.result"]
            check(isinstance(json.loads(content), dict), f"Tool value {sid}")
            response = {
                "type": "tool_call_response",
                "name": name,
                "id": call["id"],
                "content": content,
            }
            history.append({"role": "tool", "parts": [response]})
            counts[name] += 1
            continue
        check(
            not pending and source["span.op"] == "gen_ai.chat",
            f"Missing response {sid}",
        )
        row = captured[sid]
        check(set(row) == {*FIELDS, "id", "project.name"}, f"Chat fields {sid}")
        for key in ("trace", "project.name", "span.op", CONVERSATION, OUTPUT):
            check(row[key] == source[key], f"{key} {sid}")
        check(source["gen_ai.request.model"] == model, f"Requested model {sid}")
        check(row[SYSTEM] == brief["instructions"], f"Instructions {sid}")
        check(row[INPUT] == compact(history), f"Ordered input history {sid}")
        counts.update(m["role"] for m in json.loads(row[INPUT]))
        (assistant,) = json.loads(source[OUTPUT])
        check(assistant["role"] == "assistant", f"Assistant {sid}")
        parts = assistant["parts"]
        if sid == order[-1]:
            (answer,) = parts
            check(answer["type"] == "text", f"Final output {sid}")
            decision = json.loads(answer["content"])
            check(set(decision) == set(brief["required"]), f"Decision fields {sid}")
            check_trial(run, decision, root, steps, data)
        else:
            check(parts, f"Empty request {sid}")
            for part in parts:
                check(
                    part["type"] == "tool_call"
                    and part["id"] not in used
                    and re.fullmatch("call_[0-9a-f]{32}", part["id"]),
                    f"Call ID {sid}",
                )
                used.add(part["id"])
            pending = parts.copy()
            history.append(assistant)
    check(order[-1] == ids[-1], f"Missing final chat {trace}")
    return counts


def repeat_reading(rows):
    """Read the frame directly from the indexed final chat's INPUT."""
    (final,) = [r for r in rows if r["id"] == FINAL]
    history = json.loads(final[INPUT])
    call, response = [m["parts"][0] for m in history[-2:]]
    check(
        response["type"] == "tool_call_response"
        and response["name"] == "rehearse"
        and response["id"] == call["id"] == "call_51a2b68aaf85460888a4a03ffb4946e7",
        "Repeat #5 response",
    )
    result = json.loads(response["content"])
    answer = json.loads(json.loads(final[OUTPUT])[0]["parts"][0]["content"])
    check(
        "approximately 246 mm minimum clearance near 1604 ms" in answer["why"],
        "Repeat #5 claim",
    )
    return result["ms"][0], result["clearance_mm"]["B"][0]


def check_scope(chats):
    digest = hashlib.sha256("\n".join(sorted(chats)).encode()).hexdigest()
    check(len(chats) == 31 and digest == SCOPE, "Expected the original 31 traces")


def audit(chats):
    check_scope(chats)
    data = read(ASSETS / "g012.json")
    cases = list(references(data))
    check({r["trace"] for r, *_ in cases} == set(chats), "Trial trace IDs")
    counts = Counter()
    for run, *reference in cases:
        rows = chats[run["trace"]]
        counts.update(check_trace(rows, data, run, *reference))
        if run["stage"] == "replicate" and run["variant"] == "desk":
            # Inspect the first preview in each final input. Five also
            # contain a second preview, so the last response alone won't do.
            previews = [
                json.loads(part["content"])
                for message in json.loads(rows[-1][INPUT])
                for part in message["parts"]
                if part["type"] == "tool_call_response" and part["name"] == "rehearse"
            ]
            check(
                len(previews) == (1 if run["rep"] == 5 else 2)
                and (1400, 177.3726)
                in zip(
                    previews[0]["ms"], previews[0]["clearance_mm"]["B"], strict=True
                ),
                f"Preview in final input #{run['rep']}",
            )
    check(repeat_reading(chats[REPEAT]) == (1400, 177.3726), "Repeat #5 input")
    check(
        counts
        == Counter(
            user=92, assistant=107, tool=122, blocking=31, rehearse=28, contact_sheet=17
        ),
        "History totals",
    )
    return counts


def verify():
    counts = audit(read(ASSET))
    print(
        f"Chat inputs · {counts['user']} chats in 31 traces · 76 tool calls."
        f" All {counts['tool']} tool responses, including repeats in later inputs, match."
    )
    print(
        "Repeat #5 · Sentry records B at 177.3726 mm at 1400 ms in the final input. The answer says approximately 246 mm near 1604 ms."
    )


def fetch(chats):
    """Compare an optional fresh read with the archive, ignoring API row order."""
    check_scope(chats)
    traces = list(chats)
    for start in range(0, len(traces), 7):
        group = traces[start : start + 7]
        cmd = [
            "sentry",
            "api",
            "organizations/agentsmd/events/",
            "-X",
            "GET",
            "-f",
            "dataset=spans",
            "-f",
            "per_page=100",
            "-f",
            "statsPeriod=7d",
            "-f",
            f"query=project:{PROJECT} trace:[{','.join(group)}] span.op:gen_ai.chat",
        ]
        for name in FIELDS:
            cmd.extend(["-f", "field=" + name])
        rows = json.loads(subprocess.check_output(cmd))["data"]
        expected = {(t, r["id"]): r for t in group for r in chats[t]}
        actual = {(r["trace"], r["id"]): r for r in rows}
        check(
            len(actual) == len(rows) and expected == actual,
            "Incomplete or changed Sentry rows",
        )
    print("Fresh Sentry rows match the archive.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--fetch", action="store_true", help="Also repeat the read-only CLI query"
    )
    args = parser.parse_args()
    verify()
    if args.fetch:
        fetch(read(ASSET))
