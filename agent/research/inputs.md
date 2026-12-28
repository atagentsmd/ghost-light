# Did 177.3726 mm reach the recorded input?

**Yes.** In G012 open-preview Repeat #5, Sentry records a B gap of **177.3726 mm at 1400 ms** in the final chat’s input. The same span’s output says “approximately 246 mm minimum clearance near 1604 ms”. The smaller sample alone contradicts that minimum, even before calculating the gap between frames.

## Follow one measurement

Open [the indexed chat rows](../release/assets/chat-inputs.json) at trace `858fbadefca54211a8b7e3226279c8ac`, conversation `289730fac0e54a9a990102f8b7d8e155`. The fields ending in `.messages` and the response’s `content` are JSON strings. Decode each layer.

| Span | Evidence |
|---|---|
| Chat `a0546130bb9c3ba6` | The assistant requests `rehearse` for all cues from 1400 through 2500 ms with 12 frames. Its call ID is `call_51a2b68aaf85460888a4a03ffb4946e7`. |
| Tool `9915f5a54616064e` | The [earlier indexed result](../evidence/replicate/ghost/G012-astra-desk-5.json) has `ms[0] = 1400` and `clearance_mm.B[0] = 177.3726`. The next sample is 246.9772 mm at 1500 ms. |
| Chat `bbfcd24d5ba9a67a` | In `gen_ai.input.messages`, message 4 (zero-based) contains a `tool_call_response` with that call ID. Its `parts[0].content` matches the complete result string. In `gen_ai.output.messages`, the decision selects B and gives the larger estimate. |

All six open-preview repeats have the pair `[1400, 177.3726]` in the first preview in their final recorded input. The frame indices are 1, 1, 0, 0, 0 and 2 in trial order. Only #5 has no later B-only preview. These are observations about six runs on the same synthetic scene.

## What was compared

| Runs | Traces | Chat inputs | Tool executions | Tool responses across all inputs |
|---|---:|---:|---:|---:|
| Astra G012 | 27 | 82 | 68 | 112 |
| Sol G108 | 2 | 5 | 5 | 6 |
| Sol G113 | 2 | 5 | 3 | 4 |
| Total | 31 | 92 | 76 | 122 |

Later chats include earlier responses again. Across all 92 inputs there are 92 user messages, 107 assistant messages and 122 tool messages. **All 92 complete input strings match** the expected ordered histories byte for byte. The longest is 3,402 UTF-8 bytes. No dropped or truncated history was detected relative to the archived question, calls and results.

The [offline check](../lab/input_audit.py) starts with the common question from [G012](../release/assets/g012.json). It builds each expected history exclusively from earlier indexed assistant outputs and tool spans. Each assistant message stays intact, including multiple calls. One response follows per call in execution order. The tool span exports omit `gen_ai.tool.call.id`, so the check uses the span ID, name, arguments and order to identify the execution. It matches the assistant’s call ID to the recorded response ID and checks the entire response value. A call ID and a span ID serve different purposes.

The [agent loop](../lab/experiment.py) builds two histories. The Sentry input holds an assistant reply with its full list of tool requests, followed by their responses. The API history pairs each call with its result before the next call. Fourteen of the 92 inputs include a reply with multiple requests. Repeat #5 requested one tool at a time. Matching the indexed history neither verifies the API wire format nor proves provider receipt.

For every chat the verifier also compares trace, span ID, conversation, project, operation and output with the earlier export. It checks the requested model there and compares the newly captured system instructions with the relevant G012 brief. Both Sol variants use those same numeric instructions. The new query did not request model names, tool definitions or the output schema. The verifier checks final output against the agent root, the G012 decisions or the four comparison rows in [trials.csv](../release/assets/trials.csv).

The capture preserves each returned row’s fields and values. Lists follow precise start time. In G113 with a sheet, the earlier indexed list placed chat `910e91424394fa15` before `a0d9245828b71713`. Their precise starts and one-message then three-message input histories establish the reverse order. The repository tests check all 31 sequences against the separate clock records and local experiment logs.

### Sol’s two comparisons

| Scene | Final input with preview tools only | Final input with the sheet available |
|---|---|---|
| G108 | Only blocking data. The answer reports C at 639 mm and 3000 ms. | Blocking plus three separate sheet responses. The C sheet includes 198.7378 mm at 3000 ms. The answer reports C at 199 mm and 3000 ms. |
| G113 | Only blocking data. The answer reports B at 72 mm and 3251 ms. | Blocking plus a single all-cue sheet. B includes both 71.6722 mm at 3251 ms and −89.439 mm at 862 ms. The answer selects HOLD and reports C at −48 mm and 867 ms. |

The sheet values belong to the sheet runs. The preview-only G113 input contains no sheet or preview result from which to copy 71.6722 mm.

## Limits of the evidence

[The harness](../lab/experiment.py) builds two parallel representations. [The tracing code](../lab/trace.py) records `messages` in the Sentry SDK before calling the provider with `input=history`. Both representations use the same tool call IDs and serialized results. This audit establishes what Sentry indexed. It cannot establish the exact provider request or receipt, which values the model noticed, or why it gave an answer. The two Sentry reads refer to the same instrumented spans.

## Reproduce

From the repository or extracted source ZIP, run `python -m lab.input_audit` with Python 3.12. This uses only the standard library and bundled files. In the full repository, `python -m unittest tests.test_input_audit` also checks the independent CLI span capture in `release/assets/messages.ansi` against the query’s exact input and output strings. The tests simulate the network command.

An authorized reviewer with the Sentry CLI on PATH can run `python -m lab.input_audit --fetch`. It compares the archive with five read-only GET requests to `organizations/agentsmd/events/` for `project:sentry-challenge`, `span.op:gen_ai.chat` and only the 31 fixed trace IDs. It checks the trace set before querying and leaves the archive untouched. The original seven-day filter and Sentry retention limit when this live comparison can succeed.

The separate single-span command used for the CLI capture was

```sh
sentry span view 858fbadefca54211a8b7e3226279c8ac bbfcd24d5ba9a67a \
  --json --fields span_id,trace_id,data.gen_ai.input.messages,data.gen_ai.output.messages
```
