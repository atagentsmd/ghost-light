"""Run with python -m lab.experiment. No model calls are made during replay."""

import argparse
import importlib
import json
import pathlib
import random
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed

from .trace import ASTRA, SOL, J, Run, attrs, msg, receipts, sdk, setup

BASE = pathlib.Path(__file__).resolve().parents[1]
AGENTS = ("ghost",)
worker = threading.local()


def spec(name, description, **properties):
    return dict(
        type="function",
        name=name,
        description=description,
        strict=True,
        parameters=structure(properties),
    )


def structure(properties):
    return dict(
        type="object",
        properties=properties,
        required=list(properties),
        additionalProperties=False,
    )


def choice(*values):
    return dict(type="string", enum=list(values))


def number(lo, hi):
    return dict(type="integer", minimum=lo, maximum=hi)


def solve(module, case, model, variant, stage, repetition=1):
    from openai import OpenAI

    if not hasattr(worker, "client"):
        worker.client = OpenAI(max_retries=0, timeout=100)
    tools, actions, question, instructions, options = module.brief(case, variant)
    case = dict(case, variant=variant)
    r = Run(module.NAME, model, case["id"], variant, stage)
    r.data.update(repetition=repetition)
    history = [dict(role="user", content=question)]
    messages = [msg("user", question)]
    fmt = dict(
        type="json_schema",
        name="decision",
        strict=True,
        schema=structure(
            {
                "choice": choice(*options),
                "why": {"type": "string"},
                **getattr(module, "extra", lambda c: {})(case),
            }
        ),
    )
    with r.agent(question) as root:
        attrs(root, **{"lab.model": model, "lab.rep": repetition})
        for turn in range(8):
            res, parts = r.chat(
                worker.client,
                messages,
                instructions,
                history,
                tools,
                reasoning={"effort": "low"},
                text={"format": fmt},
                max_output_tokens=1800,
                tool_choice="none" if turn == 7 else "auto",
            )
            if res.status != "completed":
                raise RuntimeError("Response status " + res.status)
            calls = [o for o in res.output if o.type == "function_call"]
            if not calls:
                r.data["answer"] = res.output_text
                r.data["decision"] = json.loads(res.output_text)
                break
            messages.append(dict(role="assistant", parts=parts))
            for call in calls:
                out = r.tool(call, actions[call.name])
                history.extend(
                    [
                        call,
                        dict(
                            type="function_call_output",
                            call_id=call.call_id,
                            output=J(out),
                        ),
                    ]
                )
                messages.append(
                    msg(
                        "tool",
                        dict(
                            type="tool_call_response",
                            name=call.name,
                            id=call.call_id,
                            content=J(out),
                        ),
                    )
                )
        d = r.data
        verdict = module.evaluate(case, d["decision"]["choice"], d["steps"])
        if hasattr(module, "audit"):
            verdict.update(module.audit(case, d["decision"], d["steps"]))
        verdict["result"] = "pass" if verdict["correct"] else "miss"
        d["check"] = verdict
        chats = [s for s in d["steps"] if s["kind"] == "chat"]
        d.update(
            cost=round(sum(s["usd"] for s in chats), 9),
            calls=len(chats),
            tokens=sum(s["usage"]["total_tokens"] for s in chats),
        )
        attrs(
            root,
            **{"lab." + k: v for k, v in verdict.items()},
            **{
                "lab.choice": d["decision"]["choice"],
                "lab.tokens": d["tokens"],
                "lab.calls": d["calls"],
                "lab.usd": d["cost"],
            },
        )
    return r.data


def run_job(job):
    module, case, model, variant, stage, n, target = job
    if target.exists():
        return
    result = solve(module, case, model, variant, stage, n)
    temp = target.with_suffix(".part")
    temp.write_text(J(result) + "\n", encoding="utf-8", newline="\n")
    temp.replace(target)
    print(
        target.stem,
        result["decision"]["choice"],
        result["check"]["expected"],
        round(result["ms"]),
        result["cost"],
        flush=True,
    )


def main():
    p = argparse.ArgumentParser()
    p.add_argument("stage")
    p.add_argument(
        "--range", nargs=2, type=int, metavar=("START", "STOP"), required=True
    )
    p.add_argument("--agents", nargs="+", choices=AGENTS, default=AGENTS)
    p.add_argument("--variants", nargs="+", default=["desk"])
    p.add_argument("--models", nargs="+", choices=["astra", "sol"], default=["astra"])
    p.add_argument("--repeat", type=int, default=1)
    p.add_argument("--workers", type=int, default=6)
    p.add_argument("--send", action="store_true")
    args = p.parse_args()
    jobs = []
    for name in args.agents:
        mod = importlib.import_module("prototypes." + name)
        out = BASE / "experiments" / args.stage / name
        out.mkdir(exist_ok=True, parents=True)
        for idx in range(*args.range):
            c = mod.case(idx)
            for model in args.models:
                for v in args.variants:
                    for n in range(1, args.repeat + 1):
                        path = out / f"{c['id']}-{model}-{v}-{n}.json"
                        if not path.exists():
                            jobs.append(
                                (
                                    mod,
                                    c,
                                    ASTRA if model == "astra" else SOL,
                                    v,
                                    args.stage,
                                    n,
                                    path,
                                )
                            )
    random.Random(46225).shuffle(jobs)
    print(len(jobs), "new jobs", flush=True)
    setup(args.send)
    failures = 0
    with ThreadPoolExecutor(args.workers) as pool:
        todo = {pool.submit(run_job, job): job[-1] for job in jobs}
        for f in as_completed(todo):
            if f.exception():
                failures += 1
                err = f.exception()
                print(
                    "FAILED",
                    todo[f].stem,
                    type(err).__name__,
                    getattr(err, "status_code", ""),
                    getattr(err, "code", ""),
                    flush=True,
                )
    sdk.flush(timeout=60)
    print(
        "failed jobs",
        failures,
        "HTTP",
        dict((s, receipts.count(s)) for s in set(receipts)),
    )
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
