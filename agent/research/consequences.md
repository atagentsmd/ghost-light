# How much faster was the rehearsal?

On G108 the Conversations list went from **one second to two** when Sol got a contact sheet. The enclosing agent spans went from **6.11 seconds to 3.75**. The choice of clock reverses the comparison.

These are retrospective checks on the archived calls. Reproduce them offline with Python 3.12 by running `python -m lab.consequences` from the repository or extracted source folder. The [verifier](../lab/consequences.py) joins [trial rows](../release/assets/trials.csv) to [clock records](../release/assets/clock-audit.json) by full trace ID. The G108 traces begin `f354d143` and `f6cd9f30`.

## What the two endpoints change

For each of Astra’s 64 scenes, average the two repetitions per toolset. Compare the means across scenes. The only change between rows is which duration we read from the same 256 runs.

| Mean duration | Ordinary tools | Sheet available | Reduction |
|---|---:|---:|---:|
| List `timeSpan` | 4,812.50 ms | 1,664.06 ms | 65.42% |
| Last start minus first start, keeping fractions | 4,803.43 ms | 1,694.25 ms | 64.73% |
| Sum of model spans, also `generationDuration` | 7,768.09 ms | 4,087.64 ms | 47.38% |
| Agent root, start to finish | 7,772.49 ms | 4,103.64 ms | **47.20%** |

The list matches subtracting whole-second starts. Restoring fractions still leaves out the final call’s runtime. Treating the list as elapsed time would overstate the percentage drop by 18.2 points, while understating the seconds saved (3.15 versus 3.67). The root measures this serial harness, including tools and provider delays.

In the separate 32 Sol pairs, the list reversed eight comparisons relative to the roots and tied four. The other 20 agreed. Keeping fractional starts gave 12 reversals and no ties. G113 tied at one second each while the roots measured 6.01 and 3.02 seconds.

## What Sol’s 72 mm describes

In the [G113 recording](../release/assets/sessions.json), `spill` shows one blocking call and no preview. Sol chose B and reported 72 mm at 3,251 ms. Projecting each actor’s path separately gives H2 **+71.67 mm at 3,250.51 ms**. Both numbers round to Sol’s answer. H1 had already spent **251.47 ms inside B**, reaching −89.44 mm at 862.18 ms.

Of [442 structured answers](../release/assets/distances.json) across seven studies, five missed the chosen beam’s minimum by more than 1 mm. For HOLD we check C. Only G113 matched both rounded values for the other actor. This pattern cannot establish Sol’s reasoning. Its separate claim about A was −11 mm at 1,281 ms, where the gap was actually +470.79 mm. In G012, `repeat` says roughly 246 mm near 1,604 ms. At that exact time the gap was +265.69 mm.

## Would checking the reported instant catch the mistake?

At **3,251 ms**, Sol’s chosen time, the gap really was **+71.672 mm**. A check of the quoted 72 mm would pass. Rewind to 862 ms and H1 is in the light.

I tried that single-frame check retrospectively on all 442 structured answers. For each one, I calculated the smaller of the two actors’ edge gaps at the exact reported time. I flagged a discrepancy over 1 mm, the existing measurement tolerance. I then compared each answer with the minimum over the entire four seconds. Here are all five errors over 1 mm against that continuous minimum.

| Trial | Beam | Reported time (ms) | Reported gap (mm) | At that time (mm) | Whole-scene minimum (mm) | Flagged |
|---|---|---:|---:|---:|---:|---|
| G108 · Sol | C | 3,000 | 639 | 198.74 | 198.74 | Yes |
| G109 · Sol | B | 1,026 | 17.4 | 14.84 | 14.84 | Yes |
| G113 · Sol | B | 3,251 | 72 | 71.67 | −89.44 | No |
| G012 · Astra, 200 mm | C for HOLD | 2,305.2 | 113.6 | 112.47 | 109.48 | Yes |
| G012 · Sol, 0 mm | B | 1,388 | 817 | 176.59 | 176.59 | Yes |

The check flagged four of the five errors and none of the 437 measurements within tolerance. **The one it missed was the only wrong cue in these 442 answers.** I scored that separately by finding the widest beam whose continuous gap met the requirement for both actors, allowing equality. If all three failed, the correct cue was HOLD. The [original brief](../prototypes/ghost.py) allowed 0 mm. For the 24 [follow-up runs](../release/assets/margin.json), I matched trace IDs to the recorded 0 or 200 mm questions and used the [follow-up rule](../lab/margin.py). Both briefs ask for the actual edge gap, before subtracting any requirement.

This analysis reuses recorded runs across different prompts and repeated scenes. The single-frame check ran offline. It made no decisions during rehearsal. A correct distance at one instant cannot certify the whole movement.

### Could a tighter cutoff catch all five?

It can, at a cost. Keep the original **1 mm** tolerance for judging the full path. Change only the threshold used to flag a mismatch between the answer and its chosen instant.

| One-frame threshold | Errors caught out of 5 | Valid measurements flagged out of 437 | Wrong cue caught |
|---:|---:|---:|---|
| 1 mm | 4 | 0 | No |
| 0.5 mm | 4 | 1 | No |
| 0.4 mm | 4 | 19 | No |
| 0.328 mm | 4 | 25 | No |
| 0.327 mm | 5 | 25 | Yes |
| 0.300 mm | 5 | 32 | Yes |

The smallest one-frame discrepancy among the five errors was G113, about 0.327774 mm. A rule that flags a reading only when its absolute discrepancy exceeds a fixed cutoff must set that cutoff below the G113 discrepancy to catch every error. **25 valid measurements had at least that much discrepancy.** They all have to be flagged too. The verifier compares unrounded values. The two adjacent cutoffs above bracket the switch on the replay’s 0.001 mm grid.

This bound applies to this one rule on these 442 answers. The thresholds were explored after seeing the results. They are not settings recommended for another dataset.

### The correct cue gets flagged first

The [verification code](../lab/consequences.py) tests 0.4 mm on the paired G113 results. Sol’s two final Sentry chats provide the structured answers. Each run has its own blocking result. The prompt calls for C’s minimum when the cue is HOLD. For each row we replayed the same frame from that result and took the smaller of the two distances to the edge.

| Final chat | Cue | Time | Reported | At that time | Absolute difference | At 0.4 mm |
|---|---|---:|---:|---:|---:|---|
| [a485955b68a9584f](../evidence/compare/ghost/G113-sol-plain-1.json) | B | 3,251 ms | 72 mm | 71.67223 mm | 0.32777 mm | Pass |
| [95b638cbe03b86f9](../evidence/compare/ghost/G113-sol-proof-1.json) | HOLD | 867 ms | −48 mm | −48.45142 mm | 0.45142 mm | Flag |

Both figures round correctly. The correct HOLD has the larger discrepancy, so tightening a shared cutoff on this one value can never catch the wrong B first. This is one pair of calls with the same model in a randomized comparison. The sheet session ran first. At 0.4 mm ordinary rounding can trip the check.

Check the free text and a different error comes to light. The standard answer cites −11 mm for A at 1,281 ms. At that moment the nearer dancer was 470.79 mm clear. A 1 mm check there would flag the answer even though the two required fields passed. That check would still miss the reason B was unusable. Sentry recorded the inputs and answers. The signs and discrepancies above come from the archived geometry.

## Where the token difference came from

Astra finished in two model calls in **127 of 128** sheet runs and **zero of 128** ordinary runs. All 128 sheet runs used it once. In 126, one model turn requested both the sheet and blocking. Input tokens fell from 368,527 to 161,398 and outputs from 24,860 to 16,691. Inputs account for **96.2%** of the 215,298-token difference. The [agent loop](../lab/experiment.py) sends history with each request. The observations cannot separate fewer turns from changes in the content sent each turn.
