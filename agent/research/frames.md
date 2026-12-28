# How many frames prove HOLD?

A clear frame can’t establish that a beam clears both dancers over a whole scene. One failure can rule out that beam. To call HOLD we need a failure for every candidate. Sometimes one instant settles all three.

These are retrospective calculations on the same simulation. Actors are points. A gap exactly equal to the requirement passes. The original rule allows edge contact at zero.

## One instant on G113

Sol selected B in trace `10a4179e`. Its only tool call, `blocking` in span `bd8814fee689c697`, returned the tracks and beam paths. These are **calculated** gaps from that result. Sol requested no preview.

| Time | A, mm | B, mm | C, mm | Ruled out at 0 mm |
|---:|---:|---:|---:|---|
| 3,251 ms, Sol’s reported time | −92.34 | +71.67 | +416.33 | A |
| 862.18 ms, near B’s minimum | −185.40 | −89.44 | −48.25 | A, B, C |

At the earlier instant H1 lies inside every candidate. From about 789.67 to 944.33 ms the three exposure intervals overlap. Every strictly interior instant disproves all three choices. Selecting HOLD does not require locating any beam’s exact minimum.

## Two frames on G012

Consider the later requirement of 200 mm. It was **never given to Astra** in Repeat #5. We can still ask what that earlier trace establishes under the new rule.

These are **recorded** gaps, copied from `gen_ai.tool.call.result` in span `9915f5a54616064e`. Both rows appear in `gen_ai.input.messages` in the [next model call](../release/assets/messages.ansi), span `bbfcd24d5ba9a67a`.

| Time | A, mm | B, mm | C, mm | Ruled out at 200 mm |
|---:|---:|---:|---:|---|
| 1,400 ms, added in Repeat #5 | +258.1097 | +177.3726 | +826.8327 | B |
| 2,300 ms, shared with the original | −120.3983 | +376.9926 | +113.7202 | A, C |

A and C fall short together at 2,300 ms. They did so in the original trace too. None of the original eleven samples rules out B. The one extra frame completes the case for HOLD.

Could a single instant settle G012? B only falls short from about 1,325.03 to 1,451.90 ms. A first falls short at about 1,983.64 ms, after B has recovered. There is no common time for all three failures. **Two frames suffice and one is impossible** for this scene and requirement.

## How often did one time suffice?

The [distance archive](../release/assets/distances.json) holds 442 runs with numeric answers, across 95 scenes and 96 distinct combinations of scene and requirement. We used the [recorded briefs](../release/assets/margin.json) to separate G012 at 0 and 200 mm.

| Required gap | Distinct scenes requiring HOLD | HOLD replies | Replies where all three failed at the reported time |
|---|---:|---:|---:|
| 0 mm | 22 | 93 | 93 |
| 200 mm | 1 | 12 | 0 |

Every numeric HOLD reply gives a time for C. At the time reported in each of the 93 replies under the original rule, A and B also failed. In all 12 replies at 200 mm only A and C fell short at that time. The agents were asked to report C and were **not** asked for a set of times proving HOLD. The 12 decisions were correct.

These are repeated answers on a small, simulated family of paths. All three spots move together along the stage, with limited sideways offsets. Requiring 200 mm was tested on just one known scene. The counts describe this archive and do not estimate how often one time suffices in general.

## Can two frames be necessary even at 0 mm?

Yes. In **G2031**, B’s only exposure ends at about 1,187.61 ms. C’s begins at about 2,462.47 ms. No instant rules out both.

| Time | A, mm | B, mm | C, mm | Ruled out at 0 mm |
|---:|---:|---:|---:|---|
| 1,000 ms | −29.24 | −133.79 | +374.50 | A, B |
| 2,500 ms | −355.41 | +21.53 | −39.34 | A, C |

These are calculated gaps from a separate numerical check. **No agent saw these fixtures.** Across the same 10,000 simulated scenes used for the [sensitivity check](../lab/limits.py), G2000 through G11999, 7,913 allow a beam and 2,087 require HOLD. Of those requiring HOLD, 1,961 admit a one-frame proof and 126 need two frames. None need three.

Run `python -m lab.limits --frames` offline. It compares the simulator’s exposure intervals with the one-frame verifier. If all three beams fail but never together, any overlapping pair leaves just one beam to rule out at a second time. Only three disjoint sets of failures would require three frames.

## Check the calculation

Run `python -m lab.frames` in the repository or extracted source folder. [The verifier](../lab/frames.py) checks the indexed tool result, all 36 recorded gaps in Repeat #5 and all 33 shared values. For each track segment it solves for the times when squared distance to the moving center falls strictly below the squared sum of radius and required margin. It intersects those intervals for A, B and C and checks an interior point of each overlap. It separately evaluates the original reply timestamps. No time grid or estimated minimum determines whether a simultaneous failure exists.

The [chat audit](inputs.md) checks how those values entered the recorded input. The [one-frame error check](consequences.md) asks a different question. Can we flag an incorrect measurement by testing the reported time alone?
