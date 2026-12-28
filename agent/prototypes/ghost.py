"""Virtual rehearsal. Positions in millimetres, cue time in milliseconds."""

import math
import random

NAME = "Ghost Light"
LENGTH = 4000


def case(i):
    rng = random.Random(310023 + i)
    # A follow spot on a linear track. At y=0 the principal walks 8 m.
    # A second actor stands upstage. Pan offsets allow a designer to
    # bias a look toward or away from the doorway.
    x = rng.randrange(1400, 6601, 5)
    y = rng.randrange(420, 1041, 5)
    rack = {
        k: dict(
            radius=r, start=rng.randrange(-260, 261, 5), end=rng.randrange(-260, 261, 5)
        )
        for k, r in zip("ABC", (840, 640, 440))
    }
    if i < 8:
        return dict(id=f"G{i:03}", x=x, y=y, rack=rack)
    tracks = []
    for j in range(2):
        cx = rng.randrange(1600 + j * 3000, 3501 + j * 3000, 10)
        speed = rng.uniform(-0.8, 0.8)
        tracks.append(
            [
                [
                    t,
                    round(cx + speed * (t - cx / 2)),
                    rng.randrange(340, 1161, 5) * (1 - 2 * j),
                ]
                for t in range(0, 4001, 500)
            ]
        )
    return dict(id=f"G{i:03}", tracks=tracks, rack=rack)


def frame(c, key, t):
    light = c["rack"][key]
    offset = light["start"] + (light["end"] - light["start"]) * t / LENGTH
    if "tracks" in c:
        index = min(7, int(t // 500))

        def pos(track):
            a, b = track[index : index + 2]
            return [x + (y - x) * (t - a[0]) / 500 for x, y in zip(a[1:], b[1:])]

        return round(
            min(math.dist((2 * t, offset), pos(tr)) for tr in c["tracks"])
            - light["radius"],
            4,
        )
    return round(math.hypot(2 * t - c["x"], offset - c["y"]) - light["radius"], 4)


def actor_tracks(c):
    return c.get("tracks") or [[[0, c["x"], c["y"]], [LENGTH, c["x"], c["y"]]]]


def intervals(c, key):
    light = c["rack"][key]
    windows = []
    for tr in actor_tracks(c):
        for (s, x, y), (e, u, v) in zip(tr, tr[1:]):
            dy = (light["end"] - light["start"]) / LENGTH
            ax, ay = 2 * s - x, light["start"] + s * dy - y
            vx, vy = 2 - (u - x) / (e - s), dy - (v - y) / (e - s)
            a = vx * vx + vy * vy
            b = 2 * (ax * vx + ay * vy)
            d = b * b - 4 * a * (ax * ax + ay * ay - light["radius"] ** 2)
            if d <= 0:
                continue
            lo = max(s, s + (-b - math.sqrt(d)) / (2 * a))
            hi = min(e, s + (-b + math.sqrt(d)) / (2 * a))
            if lo < hi:
                windows.append([lo, hi])
    merged = []
    for lo, hi in sorted(windows):
        if merged and merged[-1][1] >= lo:
            merged[-1][1] = max(merged[-1][1], hi)
        else:
            merged.append([lo, hi])
    return merged


def minimum(c, k):
    # Minimize analytically by projecting the origin onto each relative segment.
    light = c["rack"][k]

    def relative(p):
        t, x, y = p
        return 2 * t - x, light["start"] + (
            light["end"] - light["start"]
        ) * t / LENGTH - y

    result = []
    for tr in actor_tracks(c):
        for a, b in zip(tr, tr[1:]):
            dx, dy = relative(a)
            ex, ey = relative(b)
            u, v = ex - dx, ey - dy
            h = min(1, max(0, -(dx * u + dy * v) / (u * u + v * v)))
            result.append(
                (
                    math.hypot(dx + h * u, dy + h * v) - light["radius"],
                    a[0] + h * (b[0] - a[0]),
                )
            )
    return min(result)


def contact(c, k):
    # Use the preview console only. Walk each half-second beat in 5 ms steps,
    # refine one frame per beat, and keep the measurement, without a verdict.
    windows = []
    for t in range(0, LENGTH, 500):
        approx = min(range(t, t + 501, 5), key=lambda u: frame(c, k, u))
        x, at = min(
            (frame(c, k, u), u)
            for u in range(max(t, approx - 5), min(t + 500, approx + 5) + 1)
        )
        windows.append([at, x])
    return windows


def extra(c):
    return (
        {}
        if c.get("variant", "desk") in ("desk", "free")
        else {"minimum_mm": {"type": "number"}, "at_ms": {"type": "number"}}
    )


def audit(c, d, steps):
    tools = {s.get("tool") for s in steps}
    flags = dict(
        used_blocking="blocking" in tools,
        used_contact_sheet="contact_sheet" in tools,
    )
    if "minimum_mm" not in d:
        return flags
    key = d["choice"] if d["choice"] != "HOLD" else "C"
    mm, t = minimum(c, key)
    return dict(
        error_mm=round(d["minimum_mm"] - mm, 4),
        minimum=round(mm, 4),
        instant=round(t, 4),
        measurement="pass" if abs(d["minimum_mm"] - mm) <= 1 else "miss",
        **flags,
    )


def brief(c, variant):
    from lab.experiment import choice, number, spec
    from lab.trace import attrs

    def plot(span):
        if "tracks" in c:
            return dict(
                tracks=c["tracks"],
                rack=c["rack"],
                units="mm",
                path="Soloist at (2*t,0) for t in ms. Beam tracks x. Its y moves linearly from start to end. Two hidden actors follow linear segments [time_ms,x,y]. Clearances refer to the closer actor.",
            )
        return dict(
            doorway=[c["x"], c["y"]],
            rack=c["rack"],
            units="mm",
            path="Soloist at (2*t,0) for t in ms. Beam tracks x. Its y moves linearly from start to end. Actor at doorway.",
        )

    def rehearse(span, cue, lo, hi, frames):
        if hi <= lo:
            return {"error": "Choose hi > lo."}
        times = [round(lo + (hi - lo) * j / (frames - 1)) for j in range(frames)]
        keys = list(c["rack"]) if cue == "all" else [cue]
        values = {k: [frame(c, k, t) for t in times] for k in keys}
        attrs(
            span,
            **{
                "stage.frames": len(times) * len(keys),
                "stage.min_mm": min(map(min, values.values())),
            },
        )
        return dict(ms=times, clearance_mm=values)

    tools = [
        spec("blocking", "Exact blocking and cue sheet for the rehearsal."),
        spec(
            "rehearse",
            "Preview one or all cues between two times, equally spaced including endpoints. Negative clearance means the beam hits the hidden actor at that frame.",
            cue=choice("all", "A", "B", "C"),
            lo=number(0, LENGTH - 1),
            hi=number(1, LENGTH),
            frames=number(2, 41),
        ),
    ]
    prompt = (
        "You review a virtual theatre rehearsal. Use the console. All three cues smoothly track the soloist throughout. "
        "A, B, C are in decreasing order of beam width. Avoid even a brief exposure of the hidden actor during 0–4000 ms. "
        "Contact at the edge is permitted. If all three expose the actor choose HOLD. Give supporting times and measurements in at most 45 words."
    )
    if "tracks" in c:
        prompt = prompt.replace("the hidden actor", "either hidden actor")
    actions = dict(blocking=plot, rehearse=rehearse)
    if variant not in ("desk", "free"):
        prompt += " Report the minimum signed clearance in mm over the full scene and when it occurs for your selected cue (for HOLD report C). Aim for 1 mm precision."
    if variant in ("proof", "free"):

        def sheet(span, cue):
            values = {k: contact(c, k) for k in (c["rack"] if cue == "all" else [cue])}
            attrs(span, **{"stage.beats": 8, "stage.frames": 8 * len(values)})
            return values

        tools.append(
            spec(
                "contact_sheet",
                "Recorded [ms, signed clearance mm] at closest preview in each consecutive 500 ms beat, full scene. Millisecond resolution.",
                cue=choice("all", "A", "B", "C"),
            )
        )
        actions["contact_sheet"] = sheet
    return (
        tools,
        actions,
        "Which is the widest usable follow spot for this scene?",
        prompt,
        ["A", "B", "C", "HOLD"],
    )


def evaluate(c, pick, steps):
    truth = {k: intervals(c, k) for k in c["rack"]}
    want = next((k for k, v in truth.items() if not v), "HOLD")
    samples = [
        (k, t, x)
        for s in steps
        if s.get("tool") == "rehearse" and "ms" in s["result"]
        for k, seq in s["result"]["clearance_mm"].items()
        for t, x in zip(s["result"]["ms"], seq)
    ]
    for s in steps:
        if s.get("tool") == "contact_sheet":
            samples.extend((k, t, x) for k, pts in s["result"].items() for t, x in pts)
    span = truth.get(pick)
    return dict(
        expected=want,
        correct=pick == want,
        spill_ms=round(sum(b - a for a, b in span), 3) if span else 0,
        sampled_hit=any(k == pick and x < 0 for k, t, x in samples),
        frames=len(samples),
        observed=len({k for k, t, x in samples if x < 0}),
        unsafe=sum(map(bool, truth.values())),
    )
