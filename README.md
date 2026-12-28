# Ghost Light

[![Ghost Light — The missing 112 ms. A dancer turns inside a pool of light.](assets/cover.png)](https://atagentsmd.github.io/ghost-light/)

**[Rewind the rehearsal](https://atagentsmd.github.io/ghost-light/)** · [Watch the film with chapters](https://atagentsmd.github.io/ghost-light/#film) · [Read the transcript](transcript.txt) · [Follow the Sentry trace](https://atagentsmd.github.io/ghost-light/#originalTrace)

A lighting agent chose the right beam for a four-second solo. It said the nearest hidden dancer’s floor mark stayed about **247 mm** outside the light. The agent’s first preview began 112 ms too late to see the closest pass.

Open the rehearsal and press **Rewind 112 ms**. Then try **Test 200 mm**. The stage is simulated. The agent calls and Sentry captures are recorded.

## Three checks you can repeat

| Question | Where to look | What to check |
| --- | --- | --- |
| Would an earlier frame have fixed the answer? | [Repeat #5](https://atagentsmd.github.io/ghost-light/#chatHistory) | One chat span contains 177.3726 mm in its input and an estimate of 246 mm in its output. |
| What did the contact sheet save? | [64 paired scenes](https://atagentsmd.github.io/ghost-light/#results) | Both versions got 128 of 128 decisions right, including 32 HOLDs. Mean tokens fell 54.7%. Shorter inputs account for 96.2% of the tokens saved. |
| Why did a 5.52 s call fit in a 2 s conversation? | [Compare the clocks](https://atagentsmd.github.io/ghost-light/#evidence) | In this archive the list measures the gap between whole-second start times. The root includes the wait for the final response. |

The 64-scene comparison used the same numeric brief in both arms. The separate [200 mm study](agent/experiments/MARGIN.md) tested one known scene in 24 new runs. A wrong cue on another model is a [case study](https://atagentsmd.github.io/ghost-light/#oneFrame), too little evidence to claim an accuracy gain.

## Verify the results offline

With Python 3.12, run these commands from the repository root. The verifier uses the standard library and makes no network calls.

```sh
cd agent
python -m lab.verify
```

The final line should say `Verified 762 archived sessions and 24 follow-up runs offline.` This checks the internal consistency of the exported records. For a smaller download, [get the agent and data](assets/ghost-light-source.zip) and follow the [offline guide](RUN.md).

- [Lighting agent and geometry](agent/prototypes/ghost.py)
- [Sentry span creation and model calls](agent/lab/trace.py)
- [Experiment loop](agent/lab/experiment.py) and [analysis](agent/lab/verify.py)
- [Trial data](assets/trials.csv), [summary statistics](assets/statistics.json) and [capture archive](https://atagentsmd.github.io/ghost-light/#captureArchive)

## Run the replay

From the repository root, run `python -m http.server 8000 --bind 127.0.0.1` and open [localhost:8000](http://127.0.0.1:8000/). You can also open `index.html` directly. Plan view works without WebGL. The 2:30 film includes English captions, an [English VTT file](captions.vtt) and a transcript.

The replay is a static site. It needs no credentials and never invokes the model. Only the optional live experiments in the [agent guide](agent/RUN.md) send telemetry and incur model charges.

## Credits

Built for the [DEV Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02/). The film dramatizes the recorded investigation. Sound generated the original voices, music and effects. AI assisted with research, code, editing and narration. Terminal captures use xterm.js. The site bundles [Three.js](assets/three-LICENSE.txt), [Newsreader](assets/newsreader-LICENSE.txt), [DM Sans](assets/dm-sans-LICENSE.txt) and [IBM Plex Mono](assets/mono-LICENSE.txt).
