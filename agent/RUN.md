# Ghost Light · Reproduce the rehearsal

Use Python 3.12. Extract the ZIP and open a terminal in this folder, alongside `lab` and `prototypes`.

```sh
python -m lab.verify
```

On Windows with the Python launcher, use `py -3.12 -m lab.verify`. On macOS or Linux, your command may be `python3.12`. Keep assertions enabled. If the verifier reports that assertions are off, run `python -E -m lab.verify` without `-O`.

The last line should read **Verified 762 archived sessions and 24 follow-up runs offline.** No packages, API keys or network connection are needed. This verifies consistency within the archive. It cannot authenticate an export.

## Start with one cue

```sh
python -m lab.margin
```

In the four-second G012 rehearsal, the agent must choose the widest usable beam, A, B or C. HOLD means all three fail. The gap measures distance from the beam’s edge to the nearer hidden actor. A negative gap means an actor is inside the beam.

| Required gap | Choice | Why |
| --- | --- | --- |
| 0 mm | B | A crosses an actor. B’s closest pass is 176.5873 mm at 1,388.46 ms. |
| 200 mm | HOLD | B falls short from 1,325.03 to 1,451.90 ms. A and C also miss the requirement. |

The original preview began at 1,500 ms. Its first B reading, 246.9772 mm, was accurate **at that instant**. The contact sheet’s third B sample is 176.5886 mm at 1,388 ms. The independent verifier finds the continuous minimum by projecting onto each segment of the relative path.

The [24 follow-up runs](release/assets/margin.json) gave the agent the required gap in advance. Both models chose correctly in all 12 runs at each threshold. At each threshold, 11 of 12 estimates were within 1 mm. These repetitions on one known scene sit outside the original 762 sessions.

## Trace what the agent saw

1. Run `python -m lab.prompt_audit` to inspect [27 Astra runs on G012](release/assets/g012.json). Open-ended Repeat #5 adds one earlier frame to the original 33 readings. In a separate numeric run, #6, two later B previews recover two samples from the contact sheet.
2. Run `python -m lab.input_audit` to compare [92 chat inputs across 31 selected traces](release/assets/chat-inputs.json). Repeat #5’s final input contains 177.3726 mm at 1,400 ms, yet the answer says about 246 mm. The check covers the history that Sentry indexed. It cannot establish what the provider received.
3. Run `python -m lab.frames` to [test the evidence for HOLD](research/frames.md). In G113, all three beams fail at 862.18 ms. In G012, the frames at 1,400 and 2,300 ms together prove HOLD under the later 200 mm rule.

### Identify the tool from its span

Use `gen_ai.tool.name:contact_sheet` to find the tool behind the `sheet` column in [trials.csv](release/assets/trials.csv). The [distance audit](release/assets/distances.json) orders 1,121 tool calls by precise span start.

| Tool name | Archived root attribute | New root attribute |
| --- | --- | --- |
| `blocking` | `lab.sheet` | `lab.used_blocking` |
| `contact_sheet` | `lab.focused` on numeric runs | `lab.used_contact_sheet` |

In G146, trace `e9664af8`, the agent called only `contact_sheet`. That explains why the archived flags differ. Fresh runs record both booleans even for free responses. The original exports retain their historical fields.

## Recheck the comparison

Astra ran each of 64 scenes twice per condition. Each condition produced the same 128 correct choices, including 32 HOLDs. The verifier averages the two repetitions within each scene and resamples paired scenes 10,000 times to reproduce the [95% intervals](release/assets/statistics.json).

Run `python -m lab.consequences` to [inspect the retrospective checks](research/consequences.md). Inputs account for 207,129 of the 215,298 tokens saved. The traces show fewer turns and different inputs. They cannot isolate those effects. The same command tests a single-frame check on 442 numeric answers. Catching all five errors would also flag at least 25 accurate measurements.

### Read the clocks

For elapsed time use the outer agent span. In the [clock export](release/assets/clock-audit.json), sum the serial `chat_ms` durations to reproduce `generationDuration`. Each `client_ms` covers only the API call within its chat span. Tool spans have their own `tool_ms` values. Times supplied to rehearsal tools are positions in the virtual scene.

Two calls can start in the same whole second. When a conversation summary ends on a tool request, sort the chat spans by precise start time. Compare the last chat output with its parent agent’s output before concluding the agent stopped early.

## Check numerical limits

- `python -m lab.boundary` recomputes [G164212](release/assets/precision.json). At 2,897 ms the squared distance to H2 minus B’s squared radius is exactly −349839/16000000 mm². B crosses H2, but its gap rounds to −0.0 mm, which compares equal to zero.
- `python -m lab.boundary --scan` repeats the search over 800,000 generated scenes, G2000–G801999. This selected example shows how rounding can hide a crossing. The search gives no estimate of real-world error rates.
- `python -m lab.limits --frames` counts the frames needed to establish HOLD on the first 10,000 fixtures. Without `--frames`, the command writes `experiments/numerical.json`, including a deliberately constructed sub-frame crossing.

All checks above run offline with the Python standard library.

## Optional live experiments · billed model calls

Use a clean virtual environment and run `python -m pip install -r requirements.txt`. Set `OPENAI_API_KEY` locally. To send telemetry, also set `SENTRY_DSN` for a test project. The harness records synthetic prompts, tool arguments and outputs. Keep confidential data out of the experiment.

```sh
python -m lab.experiment demo --agents ghost --range 12 13 --variants desk plain proof --models astra --send
```

This schedules three sessions on G012. Omitting `--send` disables Sentry delivery **and still incurs model charges**. Use a fresh stage name in place of `demo` to repeat the trial. The harness skips completed files.

| Variant | Answer format | Contact sheet available |
| --- | --- | --- |
| `desk` | Free response | No |
| `free` | Free response | Yes |
| `plain` | Numeric fields | No |
| `proof` | Numeric fields | Yes |

`astra` and `sol` refer to GPT-6.3 Astra and GPT-6.2 Sol in the archived study. Availability, pricing, selected tools and answers may change. Costs use the historical rates in [the tracing code](lab/trace.py).

Find the trace IDs in `experiments/demo/ghost`. After indexing, search for `lab.stage:demo` in your Sentry project. Open the parent `invoke_agent` span and compare a chat and a tool call with the conversation summary.

To repeat the [threshold study](experiments/MARGIN.md), `python -m lab.margin --run --stage mybrief` schedules **up to 24 billed sessions** and sends Sentry telemetry. For a simultaneous Sentry Local capture, start `sentry local serve --host 127.0.0.1 --port 8969` and set `SENTRY_SPOTLIGHT=http://127.0.0.1:8969/stream` in the agent environment before running the study.
