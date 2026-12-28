# Verify Ghost Light offline

[Download the source and recorded runs](assets/ghost-light-source.zip) and extract the ZIP. Open a terminal in the folder that contains `lab`, `prototypes` and `RUN.md`. With Python 3.12, run

```sh
python -m lab.verify
```

On Windows, `py -3.12 -m lab.verify` also works with the Python launcher. You need no packages, API keys or network connection. Keep assertions enabled.

The last line should read **Verified 762 archived sessions and 24 follow-up runs offline.** The checks establish consistency within the export. They cannot authenticate its origin.

## Follow one measurement

The agent chose beam B and reported about **247 mm** of clearance. The first preview began at 1,500 ms. The closest pass had already happened, **111.54 ms earlier**.

| Run from the same folder | What to look for |
| --- | --- |
| `python -m lab.margin` | B comes within 176.5873 mm. A 200 mm requirement changes the decision from B to HOLD. |
| `python -m lab.prompt_audit` | [Repeat #5](assets/g012.json) adds a frame at 1,400 ms and preserves all 33 later readings. |
| `python -m lab.input_audit` | In [the final chat input](assets/chat-inputs.json), B reads 177.3726 mm. The answer still says about 246 mm. |
| `python -m lab.frames` | Two frames from that repeat suffice to rule out all three beams at 200 mm. |
| `python -m lab.consequences` | Check [Sol’s reported instant](assets/distances.json), compare [three clocks](assets/clock-audit.json) and trace the token savings. |
| `python -m lab.boundary` | A negative gap [rounds to zero](assets/precision.json). Add `--scan` to repeat the full 800,000-scene numerical search. |

All commands above run locally. The guide inside the ZIP lists the optional paid experiments separately.

[Return to the replay](index.html) · [Try the 0.4 mm check](index.html#frameCheck)
