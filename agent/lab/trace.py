"""One explicit Sentry span per real operation. Inputs are synthetic or public fixtures."""

import json
import os
from contextlib import contextmanager
from datetime import datetime, timezone
from time import perf_counter
from uuid import uuid4

import sentry_sdk as sdk
from sentry_sdk.transport import HttpTransport, Transport

ASTRA, SOL = "gpt-6.3-astra", "gpt-6.2-sol"
# Standard short-context text rates per million tokens as of Dec 26 2026.
# Input, read, write (30m), write (12h), output including reasoning.
RATES = {ASTRA: (8, 0.40, 10, 20, 40), SOL: (2, 0.10, 2.50, 5, 10)}
J = lambda x: json.dumps(x, separators=(",", ":"), ensure_ascii=False)
receipts = []


class Receipt(HttpTransport):
    def _request(self, *args, **kwargs):
        result = super()._request(*args, **kwargs)
        receipts.append(result.status)
        return result


class Offline(Transport):
    def capture_envelope(self, envelope):
        pass


def setup(send=False):
    if send and not os.getenv("SENTRY_DSN"):
        raise RuntimeError("Supply SENTRY_DSN to use --send.")
    sdk.init(
        dsn=os.environ["SENTRY_DSN"] if send else "https://public@example.invalid/1",
        traces_sample_rate=1.0,
        environment="challenge",
        server_name="lab",
        transport=Receipt if send else Offline,
        max_value_length=40000,
        default_integrations=False,
        auto_enabling_integrations=False,
        enable_backpressure_handling=False,
        send_client_reports=False,
        auto_session_tracking=False,
        ca_certs=os.getenv("SSL_CERT_FILE") or os.getenv("REQUESTS_CA_BUNDLE"),
    )


def price(model, usage):
    i, cache, w, longw, o = RATES[model]
    d = usage.get("input_tokens_details") or {}
    read = d.get("cached_tokens", 0) or 0
    written = d.get("cache_write_tokens", 0) or 0
    long = (d.get("cache_write_tokens_details") or {}).get("ttl_12h_tokens", 0) or 0
    raw = usage["input_tokens"] - read - written
    if raw < 0 or usage["input_tokens"] > 272000:
        raise ValueError("Check pricing tier or cache accounting.")
    return round(
        (
            i * raw
            + read * cache
            + w * (written - long)
            + longw * long
            + o * usage["output_tokens"]
        )
        / 1e6,
        9,
    )


def msg(role, part):
    if isinstance(part, str):
        part = {"type": "text", "content": part}
    return {"role": role, "parts": [part]}


def attrs(span, **fields):
    for name, value in fields.items():
        if value is not None:
            span.set_attribute(
                name, J(value) if isinstance(value, (list, dict)) else value
            )


class Run:
    def __init__(self, name, model, case, variant, stage):
        self.id = uuid4().hex
        self.base = {
            "gen_ai.agent.name": name,
            "gen_ai.conversation.id": self.id,
            "lab.case": case,
            "lab.variant": variant,
            "lab.stage": stage,
        }
        self.model = model
        self.name = name
        self.started = perf_counter()
        self.data = dict(
            agent=name,
            model=model,
            case=case,
            variant=variant,
            stage=stage,
            utc=datetime.now(timezone.utc).isoformat(),
            session=self.id,
            steps=[],
        )

    @contextmanager
    def op(self, kind, label, **fields):
        meta = {
            **self.base,
            "sentry.op": "gen_ai." + kind,
            "gen_ai.operation.name": kind,
            **fields,
        }
        with sdk.start_span(name=kind + " " + label, attributes=meta) as span:
            try:
                yield span
            except Exception as e:
                span.status = "error"
                attrs(span, **{"error.type": type(e).__name__})
                raise

    @contextmanager
    def agent(self, question):
        self.started = perf_counter()
        with sdk.isolation_scope() as scope:
            scope.set_new_propagation_context()
            with self.op("invoke_agent", self.name) as root:
                self.data.update(
                    trace=root.trace_id, span=root.span_id, question=question
                )
                attrs(root, **{"gen_ai.input.messages": [msg("user", question)]})
                yield root
                if "answer" in self.data:
                    attrs(
                        root,
                        **{
                            "gen_ai.output.messages": [
                                msg("assistant", self.data["answer"])
                            ]
                        },
                    )
                self.data["ms"] = round(1000 * (perf_counter() - self.started), 2)

    def chat(self, client, messages, instructions, history, tools, **options):
        model = self.model
        with self.op(
            "chat",
            model,
            **{"gen_ai.request.model": model, "gen_ai.provider.name": "openai"},
        ) as s:
            attrs(
                s,
                **{
                    "gen_ai.input.messages": messages,
                    "gen_ai.system_instructions": instructions,
                    "gen_ai.tool.definitions": tools,
                },
            )
            start = perf_counter()
            res = client.responses.create(
                model=model,
                instructions=instructions,
                input=history,
                tools=tools,
                store=False,
                **options,
            )
            ms = round((perf_counter() - start) * 1000, 2)
            usage = res.usage.model_dump()
            cost = price(model, usage)
            parts = []
            for item in res.output:
                if item.type == "function_call":
                    parts.append(
                        {
                            "type": "tool_call",
                            "name": item.name,
                            "id": item.call_id,
                            "arguments": json.loads(item.arguments),
                        }
                    )
                elif item.type == "message":
                    parts.append({"type": "text", "content": res.output_text})
            d = usage.get("input_tokens_details") or {}
            attrs(
                s,
                **{
                    "gen_ai.response.model": res.model,
                    "gen_ai.response.id": res.id,
                    "gen_ai.output.messages": [{"role": "assistant", "parts": parts}],
                    "gen_ai.usage.input_tokens": usage["input_tokens"],
                    "gen_ai.usage.output_tokens": usage["output_tokens"],
                    "gen_ai.usage.cache_read.input_tokens": d.get("cached_tokens"),
                    "gen_ai.usage.cache_creation.input_tokens": d.get(
                        "cache_write_tokens"
                    ),
                    "gen_ai.usage.reasoning.output_tokens": (
                        usage.get("output_tokens_details") or {}
                    ).get("reasoning_tokens"),
                    "gen_ai.cost.total_tokens": cost,
                    "lab.response_status": res.status,
                },
            )
            self.data["steps"].append(
                dict(
                    kind="chat",
                    span=s.span_id,
                    ms=ms,
                    offset=round(1000 * (start - self.started), 2),
                    used=res.model,
                    usage=usage,
                    usd=cost,
                    parts=parts,
                )
            )
            return res, parts

    def tool(self, call, fn):
        args = json.loads(call.arguments)
        with self.op(
            "execute_tool",
            call.name,
            **{"gen_ai.tool.name": call.name, "gen_ai.tool.call.id": call.call_id},
        ) as s:
            attrs(s, **{"gen_ai.tool.call.arguments": args})
            start = perf_counter()
            value = fn(s, **args)
            ms = round(1000 * (perf_counter() - start), 3)
            attrs(s, **{"gen_ai.tool.call.result": J(value)})
            self.data["steps"].append(
                dict(
                    kind="tool",
                    tool=call.name,
                    span=s.span_id,
                    offset=round(1000 * (start - self.started), 2),
                    ms=ms,
                    args=args,
                    result=value,
                )
            )
            return value


def smoke():
    from openai import OpenAI

    client = OpenAI(max_retries=0)
    setup(True)
    question = "How wide is the red ribbon? Use the lookup tool and reply with only a number and a unit."
    tools = [
        dict(
            type="function",
            name="read_width",
            description="Get ribbon width by color",
            strict=True,
            parameters=dict(
                type="object",
                properties={"color": {"type": "string"}},
                required=["color"],
                additionalProperties=False,
            ),
        )
    ]
    for model in (ASTRA, SOL):
        r = Run("InstrumentCheck", model, "ribbon", "first", "setup")
        h = [dict(role="user", content=question)]
        m = [msg("user", question)]
        with r.agent(question):
            for _ in range(2):
                out, parts = r.chat(
                    client,
                    m,
                    "Look up measurements.",
                    h,
                    tools,
                    reasoning={"effort": "low"},
                    max_output_tokens=600,
                )
                if out.output_text:
                    r.data["answer"] = out.output_text
                    break
                call = next(o for o in out.output if o.type == "function_call")
                result = r.tool(call, lambda s, color: {"red": "37 mm"}[color])
                h.extend(
                    [
                        call,
                        dict(
                            type="function_call_output",
                            call_id=call.call_id,
                            output=J(result),
                        ),
                    ]
                )
                m.extend(
                    [
                        msg("assistant", parts[0]),
                        msg(
                            "tool",
                            dict(
                                type="tool_call_response",
                                name=call.name,
                                id=call.call_id,
                                content=J(result),
                            ),
                        ),
                    ]
                )
        sdk.flush(timeout=15)
        print(J(r.data), flush=True)
        assert r.data["answer"].replace(" ", "") == "37mm"
    print(receipts)


if __name__ == "__main__":
    smoke()
