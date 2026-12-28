"use strict";
const $ = (id) => document.getElementById(id),
  set = (id, v) => {
    const node = $(id);
    if (node.textContent !== String(v)) node.textContent = v;
  };
const fixed = (v, n = 2) =>
  Number(v).toLocaleString("en-US", {
    minimumFractionDigits: n,
    maximumFractionDigits: n,
  });
const millis = (t) => fixed(t, 0) + " ms";
const tag = (key) =>
  key === "original"
    ? other
      ? "Standard tools"
      : "Original"
    : key === "repeat"
      ? "Repeat #5"
      : "Contact sheet";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
// Classic local scripts also work when index.html opens from disk. Share
// pending requests between navigation, model spans and the 3D toggle.
const scripts = new Map();
function loadScript(src) {
  if (!scripts.has(src)) {
    const script = document.createElement("script");
    script.src = src;
    const pending = new Promise((resolve, reject) => {
      script.onload = () => resolve();
      script.onerror = () => {
        scripts.delete(src);
        reject(new Error("Could not load " + src));
      };
    });
    scripts.set(src, pending);
    document.head.append(script);
  }
  return scripts.get(src);
}
// The first view uses a single frame of this rig, shot at 1,500 ms.
// Decoding it costs less than compiling shaders for an idle rehearsal.
const frameCamera = {
  width: 12,
  height: 8.4,
  density: 240,
  yaw: 1.117,
  angle: 0.318,
  aim: [3.645, 0.976, 0],
};
// The 30° camera in the filmed replay sees 5.8371 m vertically at
// its aim point. Keep that exact optical centre on a different screen.
function openingFov(height) {
  return (
    (360 / Math.PI) * Math.atan((Math.tan(Math.PI / 12) * height) / 5.8371)
  );
}
const firstPose = new Image();
let openingLoad;
function loadPose() {
  if (!openingLoad) {
    firstPose.src = "assets/g012-b-1500.webp";
    openingLoad = firstPose.decode().catch(() => {});
  }
  return openingLoad;
}
function loadTheatre() {
  return Promise.all(
    ["assets/three.min.js", "dancers.js", "theatre.js"].map(loadScript),
  );
}
async function loadStudy() {
  await Promise.all(
    ["results.js", "evidence-data.js", "chats.js", "clocks.js"].map(loadScript),
  );
  await loadScript("report.js");
}
let opened = false;
const splitStory = matchMedia(
  "(min-width: 1040px), (min-width: 560px) and (max-height: 560px)",
);
const shortStage = matchMedia("(max-height: 560px)");
function positionJump(change) {
  const button = $("jump"),
    focus = document.activeElement;
  const intro = document.querySelector(".playbill .intro");
  const visibleIntro = getComputedStyle(intro).display !== "none";
  const follow = !!intro.querySelector(".follow");
  button.classList.toggle("secondary", visibleIntro && follow);
  const hero =
    splitStory.matches && visibleIntro && (!follow || shortStage.matches);
  const target = hero ? intro : document.querySelector(".timeline > .row");
  if (button.parentElement !== target) {
    target.append(button);
    if (focus === button) button.focus({ preventScroll: true });
  } else if (!change) return;
  // Rotating can move the focused stage control outside the new viewport.
  if (focus?.closest(".stage"))
    requestAnimationFrame(() => {
      if (focus !== document.activeElement) return;
      if (
        focus === $("seek") &&
        focus.closest(".stage").offsetHeight <= innerHeight
      )
        return focusStage(focus);
      const r = focus.getBoundingClientRect();
      if (r.top < 5 || r.bottom > innerHeight - 5)
        focus.scrollIntoView({ block: "center", behavior: "instant" });
    });
}
positionJump();
splitStory.addEventListener("change", positionJump);
shortStage.addEventListener("change", positionJump);
$("readFrames").onclick = () =>
  document.querySelector("#spans .active")?.click();

function explainRun() {
  let lead, summary;
  if (other) {
    if (mode === "revised") {
      const duration = fixed(exposureMs(scene.intervals[cue]), 0);
      lead = `Sol kept the light off. Beam ${cue} would expose ${cue === "A" ? "dancers" : "H1"} for ${duration} ms.`;
      summary =
        "All three beams would expose a dancer. For HOLD, Sol reports the minimum for the narrowest beam, C.";
    } else {
      lead =
        cue === "B"
          ? "Sol chose B without a preview. Did the other dancers stay in the dark?"
          : `Sol chose B. Beam ${cue} would also expose a dancer.`;
      summary =
        "H1 crossed B from 736.44 to 987.92 ms. Sol’s 72 mm matches H2’s closest pass after rounding.";
    }
  } else if (mode === "revised") {
    lead =
      "I added the sheet and required a minimum and time. Astra got within 0.01 mm.";
    summary =
      "The third frame for B reads 176.5886 mm. Astra returned 176.59 mm and wrote 177 mm.";
  } else if (mode === "repeat") {
    lead =
      "The input included 177.37 mm. Astra still reported a minimum of 246 mm.";
    summary =
      "The first sample in Repeat #5 was 100 ms earlier. Its gap already contradicted the answer.";
  } else if (opened) {
    lead = "Astra said 247 mm. It was 176.59 mm.";
    summary =
      "H1 came closest at 1,388.46 ms. The rehearsal tool’s first sample came 111.54 ms later.";
  } else {
    lead =
      "Astra says beam B missed the nearest dancer’s mark by 247 mm. Did it?";
    summary =
      "The first frame for B shows 246.9772 mm. That rounds to Astra’s estimate.";
  }
  if (lens) {
    lead = "All three beams fail the 200 mm rule. B falls 23.41 mm short.";
    summary =
      "This trace used the original 0 mm brief. The dashed ring tests the new requirement.";
  }
  // The quote and trace belong to B. The player can test the alternatives
  // without making a claim about B look like a measurement for A or C.
  if (!other && cue !== "B") {
    if (cue === "A")
      lead = "A is wider than B, but its path crosses H2’s floor mark.";
    else
      lead = lens
        ? "C is narrower, but takes a different path. It clears H2 by only 109.48 mm."
        : "C misses both dancers. Its narrower beam takes a different path from B.";
  }
  set("lede", lead.replace(/(\d) (m[ms])\b/g, "$1\u00a0$2"));
  if (lens) {
    const follow = document.createElement("button");
    follow.className = "follow";
    follow.id = "inspectBrief";
    follow.textContent = "12/12 HOLD · View runs";
    follow.setAttribute("aria-controls", "brief");
    follow.onclick = () => {
      $("brief").focus({ preventScroll: true });
      $("brief").scrollIntoView({
        block: "start",
        behavior: reducedMotion.matches ? "instant" : "smooth",
      });
    };
    $("lede").append(" ", follow);
  } else if (
    opened &&
    !other &&
    cue === "B" &&
    (mode === "original" || mode === "repeat")
  ) {
    const next = document.createElement("a");
    next.href = "#chatHistory";
    next.className = "follow";
    next.textContent =
      mode === "original"
        ? "Would one more frame help?"
        : "Check the final chat.";
    $("lede").append(" ", next);
  }
  positionJump();
  set("summary", summary);
  $("readFrames").hidden = lens;
}
function reveal() {
  if (opened) return;
  opened = true;
  $("replay").classList.remove("sealed");
  $("verifyGap").hidden = true;
  $("truth").hidden = false;
  $("extraFrame").hidden = other;
  explainRun();
}
// Fade only the old view. The live canvas, its anchors and every number still
// come from the same point in time, including during a rewind.
function view(plan) {
  if (plan === Stage.plan) return;
  const canvas = $("stage");
  if (!reducedMotion.matches && canvas.animate && canvas.clientWidth) {
    const still = document.createElement("canvas");
    still.width = canvas.width;
    still.height = canvas.height;
    still.getContext("2d").drawImage(canvas, 0, 0);
    still.className = "still";
    still.setAttribute("aria-hidden", "true");
    // Keep the outgoing frame in its own aperture when the plan has a different width.
    const projection = canvas.parentElement;
    still.style.left = projection.offsetLeft + "px";
    still.style.width = projection.clientWidth + "px";
    projection.after(still);
    const fade = still.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 175,
      easing: "ease-out",
    });
    fade.onfinish = fade.oncancel = () => still.remove();
  }
  Stage.setPlan(plan);
  draw(stamp);
}
$("view").onclick = async () => {
  if ($("lift")) stop();
  if (!Stage.plan) return view(true);
  const current = visit;
  set("viewText", "Loading…");
  try {
    await loadTheatre();
  } catch {
    if (current !== visit || lens) return;
    set("viewText", "Retry 3D");
    set("speak", "Couldn’t load the miniature. Try 3D view again.");
    return;
  }
  if (visit !== current || lens) return;
  const focused = document.activeElement === $("view");
  view(false);
  if ($("view").dataset.lost) {
    if (focused) $("seek").focus({ preventScroll: true });
    set("speak", "3D is unavailable here. All measurements work in plan view.");
  }
};
function focusStage(button) {
  button.focus({ preventScroll: true });
  const stage = document.querySelector(".stage");
  const bounds = stage.getBoundingClientRect();
  if (bounds.bottom + window.scrollY <= innerHeight) window.scrollTo(0, 0);
  else if (bounds.top < 0 || bounds.bottom > innerHeight)
    stage.scrollIntoView({ block: "center" });
  // On a landscape phone even the stage alone can be taller than the screen.
  // Keep the destination and its focus outline visible after centering.
  const { top, bottom } = button.getBoundingClientRect();
  if (top < 8) window.scrollBy(0, top - 8);
  else if (bottom > innerHeight - 8)
    window.scrollBy(0, bottom - innerHeight + 8);
}
$("verifyGap").onclick = () => {
  if (cue !== "B") beam("B");
  focusStage($("jump"));
  $("jump").click();
};
let mode = "original",
  cue = "B",
  stamp = 1500,
  scene = ARCHIVE.scene,
  run = ARCHIVE.original;
let action = 0,
  playing = false,
  actual = 0,
  claim = 0,
  samples = [],
  first = 1500,
  other = false,
  lens = false;
const glyph = {
  model: '<path d="M8 1 10 6 15 8 10 10 8 15 6 10 1 8 6 6Z"/>',
  tool: '<path d="m6 4-4 4 4 4m4-8 4 4-4 4"/>',
  more: '<path d="m6 4 4 4-4 4"/>',
};
const icon = (k) =>
  `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">${glyph[k]}</svg>`;
function values(key) {
  let pts = [];
  for (const s of run.steps) {
    if (s.tool === "rehearse" && s.result.clearance_mm?.[key])
      s.result.ms.forEach((t, i) =>
        pts.push([t, s.result.clearance_mm[key][i]]),
      );
    if (s.tool === "contact_sheet") pts.push(...(s.result[key] || []));
  }
  return pts;
}
// The same millisecond coordinates drive the slider, curve and tool markers.
// Draw the SVG in CSS pixels so a sample remains a circle on a phone.
const timeline = { start: 0, end: 4000, width: 800, markers: [] };
const x = (t) =>
  ((t - timeline.start) * timeline.width) / (timeline.end - timeline.start);
function zoomAround(t) {
  const focus = t !== null;
  timeline.start = focus
    ? Math.max(0, Math.min(3600, Math.round(t / 100) * 100 - 200))
    : 0;
  timeline.end = timeline.start + (focus ? 400 : 4000);
  const button = $("zoom");
  button.setAttribute("aria-pressed", focus);
  const label = focus ? "Zoom out" : "Zoom in";
  button.querySelector("span").textContent = label;
  button.setAttribute("aria-label", label);
  button.title = focus
    ? "Show all four seconds"
    : "Show 400 ms around the playhead";
  $("seek").min = timeline.start;
  $("seek").max = timeline.end;
  $("seek").value = stamp;
  graph();
}
$("zoom").onclick = () => {
  stop();
  zoomAround(timeline.end - timeline.start === 4000 ? stamp : null);
};
// Label the same physical zero at both zoom levels. Keep the gap independent
// of the brief, including when the extra 200 mm requirement is active.
function gapScale(gaps, w, h) {
  const max = Math.max(lens ? 200 : 100, ...gaps),
    unit = max > 1000 ? 500 : 100,
    ceiling = Math.ceil(max / unit) * unit,
    floor = Math.floor(Math.min(0, ...gaps) / 100) * 100,
    bottom = h - 14,
    y = (g) => bottom - ((g - floor) * (bottom - 10)) / (ceiling - floor);
  const lines = [],
    labels = [],
    size = w < 480 ? 10 : 12,
    step = size + 3;
  const tick = (value, text, color, pos = y(value), dash = "") => {
    const at = y(value);
    labels.push(pos);
    lines.push(
      `<text x="-12" y="${pos + size * 0.34}" fill="${color}">${text}</text>`,
      `<path d="M-9 ${pos} L-2 ${at} H${w}" fill="none" stroke="${color}" stroke-opacity="${value === 0 || (lens && value === 200) ? 0.8 : 0.2}" stroke-dasharray="${dash || "none"}"/>`,
    );
  };
  tick(0, '<tspan font-family="DM">0 = edge</tspan>', "#ddd5e7");
  // In the full rehearsal the 200 mm line can be a few pixels above the
  // beam edge. Offset its label alone, keeping the dashed rule to scale.
  if (lens) tick(200, "200", "#a9ddff", Math.min(y(200), y(0) - step), "4 3");
  for (const n of [ceiling, floor, ceiling / 2]) {
    const pos = n < 0 ? Math.max(y(n), y(0) + step) : y(n);
    if (pos <= bottom + 3 && labels.every((p) => Math.abs(p - pos) >= step))
      tick(n, fixed(n, 0).replace("-", "−"), "#bfb7d1", pos);
  }
  const axis = `<g text-anchor="end" font-family="Plex" font-size="${size}">${lines.join("")}</g>`;
  return { bottom, y, axis };
}
const exposureMs = (intervals) =>
  intervals.reduce((sum, [a, b]) => sum + b - a, 0);
function graph() {
  if ($("replay").hidden) return;
  const plot = $("plot"),
    w = (timeline.width = plot.clientWidth || 800),
    h = plot.clientHeight || 72,
    { start, end } = timeline,
    focus = end - start < 4000,
    step = (end - start) / 400,
    low = scene.minima[cue],
    points = [];
  // Include the analytic minimum even between the regularly spaced points.
  for (let i = 0; i <= 400; i++) {
    const t = start + i * step;
    if (low[1] > t - step && low[1] < t && i) points.push([low[1], low[0]]);
    points.push([t, Stage.measure(t, cue).gap]);
  }
  const { bottom, y, axis } = gapScale(
      points.map((p) => p[1]),
      w,
      h,
    ),
    path = points
      .map(
        ([t, g], i) =>
          (i ? " L" : "M") + x(t).toFixed(2) + " " + y(g).toFixed(2),
      )
      .join("");
  const shapes = [
    '<defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#b095ff" stop-opacity=".30"/><stop offset="1" stop-color="#b095ff" stop-opacity=".02"/></linearGradient></defs>',
    `<path d="${path} V${y(0)}H0Z" fill="url(#fade)"/>`,
  ];
  let readings = "";
  // Use actual stage time for the bracket. No fabricated samples in the shaded interval.
  if (
    focus &&
    opened &&
    !lens &&
    !other &&
    mode === "original" &&
    cue === "B" &&
    start <= actual &&
    first <= end
  ) {
    const a = x(actual),
      b = x(first),
      mid = (a + b) / 2;
    const size = w < 270 ? 10 : w < 400 ? 11 : 12,
      capY = 10,
      label = fixed(first - actual) + " ms";
    shapes.push(
      `<rect x="${a}" y="2" width="${b - a}" height="${bottom - 2}" fill="#ffcb80" opacity=".087"/>`,
      `<path d="M${a} ${y(low[0])}V${capY} H${mid - size * 3} M${mid + size * 3} ${capY} H${b} V${y(samples[0][1])}" fill="none" stroke="#e8b975" stroke-dasharray="2 2"/>`,
    );
    // Both readouts are anchored to their measured points. A user can also
    // zoom one step earlier or later, putting either mark close to an edge.
    const pad = size * 2.8,
      left = Math.max(pad, a - 9 - pad),
      right = Math.min(w - pad, b + 7 + pad),
      v = samples[0][1],
      above = (g) => y(g) - 9,
      below = (g) => y(g) + size + 5;
    readings = `<g text-anchor="middle" font-family="Plex" font-size="${size}" stroke="#100e16" stroke-width="3" stroke-linejoin="round" paint-order="stroke">
        <text x="${mid}" y="${capY + 4}" fill="#ffd18b">${label}</text>
        <text x="${left}" y="${below(low[0]) < bottom - 2 ? below(low[0]) : above(low[0])}" fill="#ffd18b">${fixed(low[0])} mm</text>
        <text x="${right}" y="${first === end ? below(v) : above(v)}" fill="#e4d1ff">${fixed(v)} mm</text>
      </g>`;
  }
  const highlights = [];
  const band = ([a, b], exposure) => {
    const color = exposure ? "#ff9588" : "#8dd6ff";
    if (a > end || b < start) return;
    const left = x(Math.max(start, a)),
      right = x(Math.min(end, b));
    const clip = "interval-" + highlights.length;
    highlights.push(
      `<clipPath id="${clip}"><rect x="${left}" y="0" width="${right - left}" height="${h}"/></clipPath><path d="${path}" clip-path="url(#${clip})" fill="none" stroke="${color}" stroke-width="2"/>`,
    );
    shapes.push(
      `<rect x="${left}" y="5" width="${right - left}" height="${bottom - 5}" fill="${exposure ? "url(#exposureHatch)" : color}" fill-opacity="${exposure ? 1 : 0.18}"/><path d="M${left} ${bottom}H${right}" stroke="${color}" stroke-width="2"/>`,
    );
  };
  if (lens)
    MARGIN.checks[cue].below.forEach((interval) => band(interval, false));
  const exposures = scene.intervals[cue];
  if (exposures.length) {
    shapes.push(
      '<defs><pattern id="exposureHatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><rect width="6" height="6" fill="#813e45" opacity=".52"/><path d="M0 0V6" stroke="#ff9588" stroke-width="3" opacity=".39"/></pattern></defs>',
    );
    exposures.forEach((interval) => band(interval, true));
  }
  shapes.push(axis);
  shapes.push(
    `<path d="${path}" fill="none" stroke="#b7accb" stroke-width="1.5" stroke-linejoin="round"/>`,
  );
  shapes.push(...highlights);
  let ticks = "";
  for (let i = 0; i <= 40; i++)
    ticks += `M${(i * w) / 40} ${h - 6}v${i % 10 === 0 ? 6 : i % 5 === 0 ? 4 : 2}`;
  shapes.push(
    `<path d="${ticks}" stroke="#847991"/><path d="M0 ${h - 6}H${w}" stroke="#51495f"/>`,
  );
  shapes.push(
    `<g id="cursor" transform="translate(${x(stamp)},0)"><path d="M0 5V${h - 3}" stroke="#fcf8ff" stroke-width="1.5"/><path d="M-5 1H5V6L0 11L-5 6Z" fill="#fcf8ff"/></g>`,
  );
  timeline.markers = [];
  const showLow = low[1] >= start && low[1] <= end;
  for (const [t, g] of samples) {
    if (t < start || t > end) continue;
    // Lift a coincident sample, never the minimum itself. The leader
    // connects the selectable marker to the true value on the curve.
    const lift = showLow && Math.abs(x(t) - x(low[1])) < 6 ? 14 : 0;
    if (lift)
      shapes.push(
        `<path d="M${x(t)} ${y(g)}v-${lift}" stroke="#d6beff" stroke-dasharray="2 1"/>`,
      );
    timeline.markers.push([t, x(t), y(g) - lift]);
    shapes.push(
      `<circle cx="${x(t)}" cy="${y(g) - lift}" r="${w < 400 && !focus ? 3.2 : 4}" stroke="#1a1624" stroke-width="1.25" fill="#d6beff"/>`,
    );
  }
  if (showLow) {
    timeline.markers.push([low[1], x(low[1]), y(low[0])]);
    shapes.push(
      `<g transform="translate(${x(low[1])},${y(low[0])})"><path id="closestPoint" d="M0 -6L6 0L0 6L-6 0Z" fill="#ffcd88" stroke="#372b23"/></g>`,
    );
  }
  plot.setAttribute("viewBox", `0 0 ${w} ${h}`);
  plot.innerHTML = shapes.join("") + readings;
  const labels = document.querySelectorAll("#replay .ticks span");
  labels.forEach((label, i) => {
    label.textContent = focus ? fixed(start + 100 * i, 0) + " ms" : i + " s";
  });
  const visible = samples.filter(([t]) => t >= start && t <= end).length;
  $("sampleKey").hidden = !samples.length;
  set(
    "sampleCount",
    (focus ? visible + " of " : "") + samples.length + " samples",
  );
  $("bandKey").hidden = !lens && !exposures.length;
  $("bandKey").classList.toggle("blue", lens);
  $("exposedKey").hidden = !lens || !exposures.length;
  set(
    "bandLabel",
    lens ? "Under 200 mm" : other && mode === "revised" ? "If lit" : "Exposed below 0",
  );
  const duration = lens ? MARGIN.checks[cue].duration : exposureMs(exposures);
  set("bandTime", "· " + fixed(duration) + " ms total");
}
let moving = false,
  transported = false;
// Opening on the first returned sample makes an untouched Play begin
// *after* the discovery. Play the full cue once, honour all explicit seeks.
function playWholeCue() {
  return !transported && !opened && closeTo(stamp, first);
}
const closeTo = (a, b) => Math.abs(a - b) < 0.006;
function positionLabel() {
  const index = samples.findIndex(([t]) => closeTo(stamp, t));
  if (closeTo(stamp, actual)) return "Closest pass";
  if (index !== -1) {
    if (index === 0 && mode !== "revised") return "First sample";
    return "Sample " + (index + 1) + " of " + samples.length;
  }
  if (other && mode === "original" && cue === "B" && closeTo(stamp, first))
    return "Reported time";
  if (closeTo(stamp, 0)) return "Start";
  if (closeTo(stamp, 4000)) return "End";
  return "";
}
function describeTime() {
  set(
    "position",
    playing ? "Playing" : moving ? "Seeking" : positionLabel() || "Stage time",
  );
  if (moving) return;
  if (!playing) {
    const action = playWholeCue()
      ? "Play rehearsal from start"
      : "Play rehearsal";
    if ($("play").getAttribute("aria-label") !== action) {
      $("play").setAttribute("aria-label", action);
      $("play").title = action;
    }
  }
  const at = closeTo(stamp, actual);
  const canRewind =
    !other && mode === "original" && cue === "B" && closeTo(stamp, first);
  set(
    "jumpText",
    at
      ? mode === "revised"
        ? "Scene start"
        : other && cue === "B"
          ? "Reported time"
          : other
            ? "Scene start"
            : "First sample"
      : canRewind
        ? "Rewind 112 ms"
        : "Closest pass",
  );
  $("jump").classList.toggle("forward", (at ? first : actual) > stamp);
}
// Compose the browser shot independently of the offline camera rail.
// The floor plan, the measured gaps and the recorded timing all use Stage.
const paintReplay = (() => {
  const canvas = $("stage"),
    ctx = canvas.getContext("2d");
  const projection = canvas.parentElement,
    area = projection.parentElement;
  // The character silhouettes are illustrations. Project the *floor points*
  // into the same camera as the stage before drawing the distance tick.
  const markers = $("marker");
  function markFloor(m, project, W, H, offset) {
    if (m.rr + m.gap < 0.001) return;
    const anchor = m.points[m.near],
      r = m.rr;
    const edge = m.c.map((u, i) => u + ((anchor[i] - u) * r) / (r + m.gap));
    const [ax, ay] = project(anchor),
      [bx, by] = project(edge);
    if (
      ![ax, ay, bx, by].every(Number.isFinite) ||
      ax < offset + 6 ||
      ax > W - offset - 12 ||
      ay > H - 16 ||
      ay < 58
    )
      return;
    const d = Math.max(0.01, Math.hypot(ax - bx, ay - by)),
      tx = ((ay - by) * 5) / d,
      ty = ((bx - ax) * 5) / d;
    const line = `M${ax} ${ay} L${bx} ${by} M${bx - tx} ${by - ty}L${bx + tx} ${by + ty}`;
    const color = m.gap < 0 ? "#ff968b" : "#ffdf96";
    // Identify both floor marks on close passes. Only the nearer one
    // gets a ruler, and its label takes precedence if the two converge.
    function label(i) {
      const near = i === m.near,
        [u, v] = near ? [ax, ay] : project(m.points[i]);
      if (
        !near &&
        (!Number.isFinite(u + v) ||
          u < offset + 12 ||
          u > W - offset - 12 ||
          v < 58 ||
          v > H - 54 ||
          (Math.abs(u - ax) < 108 && Math.abs(v - ay) < 46))
      )
        return "";
      const diamond =
        near && m.gap < 0 ? "#fc7769" : i === 0 ? "#c9abff" : "#91d9ed";
      const direction =
        u < offset + 58 ? 1 : u > W - offset - 58 ? -1 : u < W / 2 ? -1 : 1;
      const mx = u + direction * 14;
      const my = v > H - 72 ? v - 22 : v + 20;
      return `<path d="M${u} ${v}L${mx} ${my} h${direction * 14}" fill="none" stroke="${diamond}" stroke-width="1.25"/>
        <path d="M${u} ${v - 5} l5 5 -5 5 -5 -5 Z" fill="${diamond}" stroke="white" stroke-width="1.2"/>
        <circle cx="${u}" cy="${v}" r="1.8" fill="#22112e"/>
        <text x="${mx + direction * 20}" y="${my + 4}" text-anchor="${direction < 0 ? "end" : "start"}" font-family="Plex" font-size="${W < 500 ? 11 : 14}" fill="#ffefff" paint-order="stroke" stroke="#120e1d" stroke-linejoin="round" stroke-width="3">H${i + 1}</text>`;
    }
    markers.setAttribute("viewBox", `0 0 ${W} ${H}`);
    markers.innerHTML = `
      <path d="${line}" stroke="#110e19" stroke-width="4.5" fill="none"/>
      <path d="${line}" stroke="${color}" stroke-width="2.5" fill="none"/>
      ${label(1 - m.near)}${label(m.near)}`;
  }

  // Project the actual floor points with the same camera as createTheatre.
  function floorCamera(options, w, h, width, height) {
    const { yaw, angle, aim, fov = 30 } = options;
    const camera = new THREE.PerspectiveCamera(fov, w / h, 0.022, 84);
    const distance =
      (options.width * h) / (2 * w * Math.tan((fov * Math.PI) / 360));
    camera.position.set(
      aim[0] + distance * Math.sin(yaw) * Math.cos(angle),
      aim[1] + distance * Math.sin(angle),
      aim[2] + distance * Math.cos(yaw) * Math.cos(angle),
    );
    camera.lookAt(...aim);
    camera.updateMatrixWorld();
    return ([x, z]) => {
      const p = new THREE.Vector3(x / 1000, 0, z / 1000).project(camera);
      return [(width * (p.x + 1)) / 2, (height * (1 - p.y)) / 2];
    };
  }

  return function paint(t, key, buffer) {
    const plan = Stage.plan || buffer > 0;
    if (area.dataset.plan !== String(plan)) area.dataset.plan = String(plan);
    markers.replaceChildren();
    poster = false;
    if (plan) return Stage.draw(t, key, buffer);
    const box = projection.getBoundingClientRect(),
      bounds = area.getBoundingClientRect();
    const overhang = Math.max(0, box.right - bounds.right);
    const visible = Math.max(300, box.width - 2 * overhang);
    const ratio = Math.min(2, Math.max(1.16, devicePixelRatio));
    const w = Math.round(Math.min(1700, Math.max(600, box.width * ratio)));
    const h = Math.round((w * box.height) / box.width);
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.resetTransform();
    // The camera arcs into the close crossing, then opens out again as
    // the trio separates. These curves depend on stage time alone, so
    // scrubbing and stepping through the end marks preserve the framing.
    const ease = (a, b) => {
      const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
      return u * u * (3 - 2 * u);
    };
    const start = 1 - ease(0, 1420),
      exit = ease(1970, 3920),
      spill = scene.id === "G113",
      yaw = spill
        ? -0.18 -
          0.285 * ease(0, 930) +
          0.512 * ease(960, 2410) -
          0.42 * ease(2450, 3160) +
          0.255 * ease(3160, 4000)
        : frameCamera.yaw - 0.917 * start - 1.067 * exit,
      angle = spill
        ? 0.296 +
          0.056 * ease(0, 1150) -
          0.063 * ease(1450, 2650) +
          0.022 * ease(2910, 3770)
        : frameCamera.angle - 0.008 * start - 0.038 * exit,
      aim = spill
        ? [3.79 - 0.22 * ease(255, 1810) + 0.49 * ease(2390, 3910), 0.877, 0.1]
        : [
            frameCamera.aim[0] + 0.00094 * (t - 1500) - 1.21 * exit,
            frameCamera.aim[1] - 0.09 * start - 0.194 * exit,
            frameCamera.aim[2] + 0.24 * exit,
          ];

    const options = {
      width: Math.max(
        (box.width / visible) *
          (spill
            ? 11.02 - 2.3 * ease(0, 1280) + 1.99 * ease(1500, 3900)
            : 4.84 + 4.53 * exit + 2.35 * start),
        (3.45 * w) / h,
      ),
      aim,
      yaw,
      angle,
    };
    // Keep the same camera centre as the initial photograph. A crop
    // narrows the field of view, without moving the floor marks. Match
    // the live perspective on neighbouring frames as well.
    const height = (options.width * h) / w;
    if (!spill) {
      const offset = ease(900, 1500) - ease(1500, 2100);
      options.fov = 30 + (openingFov(height) - 30) * offset;
    }
    const { density, width: filmWidth, height: filmHeight } = frameCamera;
    poster =
      !warmedStage &&
      !spill &&
      t === 1500 &&
      key === "B" &&
      firstPose.naturalWidth === density * filmWidth &&
      firstPose.naturalHeight === density * filmHeight &&
      options.width <= filmWidth &&
      height <= filmHeight;
    if (poster) {
      posterFrame = { width: options.width, height };
      const sw = options.width * density;
      const sh = height * density;
      ctx.drawImage(
        firstPose,
        (firstPose.naturalWidth - sw) / 2,
        (firstPose.naturalHeight - sh) / 2,
        sw,
        sh,
        0,
        0,
        w,
        h,
      );
    } else if (!Stage.film(ctx, w, h, t, key, options)) {
      $("view").dataset.lost = "1";
      Stage.setPlan(true);
      return paint(t, key, buffer);
    }
    const m = Stage.measure(t, key);
    if (m.gap <= 550) {
      const project = floorCamera(options, w, h, box.width, box.height);
      markFloor(m, project, box.width, box.height, overhang);
    }
    return m;
  };
})();

// Rendering the miniature can be expensive on software WebGL. Initial route
// setup, font loading and ResizeObserver may all request the very same view.
let lastFrame;
// A software renderer may spend longer on one frame than the whole
// rewind. Keep the posed miniature for inspection. Use the same coordinates
// in the overhead view for motion if the last real draw was too slow.
let posterFrame;
let slowStage = false,
  warmedStage = false,
  poster = false;
function motionView(play = false) {
  if (!(slowStage || (poster && !play)) || Stage.plan) return;
  view(true);
  if (slowStage && !lens && !$("view").hidden) {
    const note = $("viewHint");
    note.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (note.hidden = true), 5200);
  }
}
let hintTimer;
function renderStage() {
  const canvas = document.querySelector(".visual");
  // A layout transition or a full-page capture can briefly collapse the
  // viewport. Measure now and let ResizeObserver paint the real dimensions.
  if ($("replay").hidden || canvas.clientWidth < 64 || canvas.clientHeight < 90)
    return Stage.measure(stamp, cue);
  const frame = [
    scene.id,
    stamp,
    cue,
    lens,
    Stage.plan,
    splitStory.matches,
    canvas.clientWidth,
    canvas.clientHeight,
    devicePixelRatio,
    Stage.plan && document.fonts.status,
  ].join("|");
  if (frame === lastFrame) return Stage.measure(stamp, cue);
  lastFrame = frame;
  const start = performance.now();
  const measurement = paintReplay(stamp, cue, lens ? 200 : 0);
  if (!Stage.plan && !lens && !poster) {
    // Allow for shader compilation on the first draw. Re-evaluate each
    // time the viewer returns to 3D, including after a device resize.
    slowStage = performance.now() - start > (warmedStage ? 120 : 640);
    warmedStage = true;
  }
  return measurement;
}
function draw(t) {
  stamp = Math.max(0, Math.min(4000, t));
  if (stamp < timeline.start || stamp > timeline.end) zoomAround(null);
  const m = renderStage();
  const viewButton = $("view");
  if (viewButton.dataset.plan !== String(Stage.plan)) {
    viewButton.dataset.plan = String(Stage.plan);
    $("stage").setAttribute(
      "aria-label",
      Stage.plan
        ? "Plan view. A line measures the gap between the beam edge and the nearer hidden dancer, H1 or H2."
        : "A spotlight follows the soloist. H1 and H2 cross the stage. Diamonds locate hidden dancers’ floor marks on close passes. A line measures the gap from the beam edge to the nearer mark.",
    );
  }
  viewButton.hidden = viewButton.dataset.lost === "1";
  viewButton.disabled = lens;
  if (!Stage.plan || lens || viewButton.hidden) $("viewHint").hidden = true;
  viewButton.title = lens
    ? "Remove the 200 mm test to return to the miniature"
    : Stage.plan
      ? "Return to the miniature"
      : "Measure from above";
  set("viewText", Stage.plan ? "3D view" : "Plan view");
  const held = other && mode === "revised";
  set(
    "nowLabel",
    m.gap < 0
      ? "H" + (m.near + 1) + (held ? " if lit" : " exposed")
      : !lens
        ? "Gap to H" + (m.near + 1) + "’s floor mark"
        : m.gap < 200
          ? fixed(200 - m.gap) + " mm short"
          : "Meets 200 mm now",
  );
  $("gap").classList.toggle("shortfall", lens && m.gap >= 0 && m.gap < 200);
  const gap = fixed(m.gap) + " mm";
  const precise = fixed(stamp) + " ms";
  const dancer = "H" + (m.near + 1);
  const reading =
    m.gap < 0
      ? `Dancer ${dancer}${held ? " would be" : ""} exposed by ${fixed(-m.gap)} mm.`
      : `${gap} clearance to dancer ${dancer}.`;
  const requirement =
    !lens || m.gap < 0
      ? ""
      : m.gap < 200
        ? ` ${fixed(200 - m.gap)} mm short of 200 mm.`
        : " Meets 200 mm at this instant.";
  const seek = $("seek");
  // A focused range can speak every programmatic value change even outside
  // a live region. The graph tracks motion. Report the settled value once.
  if ((!playing && !moving) || document.activeElement !== seek)
    seek.value = stamp;
  const description = playing
    ? "Playing rehearsal"
    : moving
      ? "Seeking"
      : `Beam ${cue}. ${precise}. ${reading}${requirement}`;
  if (seek.getAttribute("aria-valuetext") !== description)
    seek.setAttribute("aria-valuetext", description);
  set("gap", gap);
  $("gap").classList.toggle("danger", m.gap < 0);
  // Keep a stopped instant precise across beam changes. A and C must
  // still read 862.18 ms when the viewer compares B’s closest pass.
  set(
    "clock",
    ((!moving && !playing) || closeTo(stamp, actual)) &&
      !Number.isInteger(stamp)
      ? precise
      : millis(stamp),
  );
  $("clock").title = precise;
  $("cursor")?.setAttribute("transform", "translate(" + x(stamp) + ",0)");
  describeTime();
}
// Announce completed actions once. Scrubbing uses the range's value text, so
// playback and dragging never flood the live region with individual frames.
function announcePosition(context = "", label = positionLabel()) {
  set(
    "speak",
    [context, label && label + ".", $("seek").getAttribute("aria-valuetext")]
      .filter(Boolean)
      .join(" "),
  );
}
function announceRun() {
  const exposure = other && mode === "original" && closeTo(stamp, actual);
  const explanation = $(exposure ? "summary" : "lede").textContent;
  announcePosition(`${$("title").textContent}. ${tag(mode)}. ${explanation}`);
}
// On the first rewind, rise from the frozen performance to the plan.
// Keep the camera on the tool's sample until the measured rewind starts.
// The wire view uses perspective at the start and is orthographic at rest.
function liftCamera() {
  const canvas = $("stage"),
    original = canvas.getBoundingClientRect(),
    shot = document.createElement("canvas"),
    m = Stage.measure(stamp, cue),
    { aim, yaw, angle } = frameCamera;
  shot.width = canvas.width;
  shot.height = canvas.height;
  shot.getContext("2d").drawImage(canvas, 0, 0);
  Stage.setPlan(true);
  draw(stamp);
  const box = canvas.getBoundingClientRect(),
    W = box.width,
    H = box.height,
    compact = W < 510,
    top = compact ? 48 : 59,
    bottom = H - (compact ? 55 : 74),
    targetPitch = Math.min(
      (Math.max(95, bottom - top) - 16) / 2430,
      (W - 56) / 4080,
    ),
    // Match the actual CSS crop, including rounding to a whole backing pixel.
    pitchX = original.width / posterFrame.width / 1000,
    pitchY = original.height / posterFrame.height / 1000,
    focal = 5837.1 / 2 / Math.tan(Math.PI / 12),
    layer = document.createElement("canvas");
  layer.width = canvas.width;
  layer.height = canvas.height;
  layer.className = "still";
  layer.id = "lift";
  layer.setAttribute("aria-hidden", "true");
  canvas.after(layer);
  const s = layer.getContext("2d");
  s.scale(layer.width / W, layer.height / H);
  const ease = (x) => {
    const p = Math.min(1, Math.max(0, x));
    return p * p * (3 - 2 * p);
  };
  const step = (t) => {
    if (
      t >= 1 ||
      !layer.isConnected ||
      !Stage.plan ||
      reducedMotion.matches ||
      Math.abs(layer.clientWidth - W) > 1 ||
      Math.abs(layer.clientHeight - H) > 1
    ) {
      layer.remove();
      return false;
    }
    // Interpolate the camera in world coordinates. As it rises, send
    // the perspective center to infinity and retain the plan's pixel scale.
    const u = ease((t - 0.1) / 0.81),
      mix = (a, b) => a + (b - a) * u,
      pan = yaw * (1 - u),
      tilt = mix(angle, Math.PI / 2),
      height = 1000 * aim[1] * (1 - u),
      co = Math.cos(tilt),
      si = Math.sin(tilt),
      dx = Math.cos(pan),
      dz = Math.sin(pan);
    function project([x, z]) {
      x -= mix(1000 * aim[0], m.c[0]);
      z -= 0.2 * m.c[1] * u;
      const along = x * dz + z * dx;
      const ratio = 1 + ((height * si - along * co) * (1 - u)) / focal;
      const depth = Math.max(0.09, ratio);
      return [
        mix(original.left - box.left + original.width / 2, W / 2) +
          (mix(pitchX, targetPitch) * (x * dx - z * dz)) / depth,
        mix(H / 2, (top + bottom) / 2) +
          (mix(pitchY, targetPitch) * (height * co + along * si)) / depth,
      ];
    }
    layer.style.opacity = 1 - ease((t - 0.79) / 0.21);
    s.globalAlpha = 1;
    const center = project(m.c);
    const bg = s.createRadialGradient(...center, 0, ...center, W * 0.64);
    bg.addColorStop(0, "#282337");
    bg.addColorStop(1, "#100e19");
    s.fillStyle = bg;
    s.fillRect(0, 0, W, H);
    s.globalAlpha = 1 - ease(t / 0.31);
    s.drawImage(shot, original.left - box.left, 0, original.width, H);
    s.globalAlpha = ease(t / 0.23);
    for (const [i, path] of scene.tracks.entries()) {
      s.beginPath();
      for (const [, x, z] of path) s.lineTo(...project([x, z]));
      s.lineWidth = 1.35;
      s.strokeStyle = i ? "#90c8e483" : "#bba5e481";
      s.stroke();
    }
    s.beginPath();
    for (let i = 0; i < 96; i++) {
      const r = (i * Math.PI) / 48;
      s.lineTo(
        ...project([m.c[0] + m.rr * Math.cos(r), m.c[1] + m.rr * Math.sin(r)]),
      );
    }
    s.closePath();
    s.fillStyle = "#ffa74f82";
    s.shadowColor = "#ffa44f7a";
    s.shadowBlur = 24;
    s.fill();
    s.shadowBlur = 0;
    s.strokeStyle = "#ffd68e";
    s.lineWidth = 1.6;
    s.stroke();
    s.beginPath();
    s.arc(...project([m.c[0], 0]), 6, 0, 2 * Math.PI);
    s.fillStyle = "#ffbe64";
    s.fill();
    s.lineWidth = 1.8;
    s.strokeStyle = "#fff6dd";
    s.stroke();
    s.globalAlpha = 1;
    // Construct the endpoint of the ruler on the true circle before
    // projecting. The apparent radius is shorter upstage.
    const anchor = m.points[m.near];
    s.beginPath();
    s.moveTo(...project(anchor));
    s.lineTo(
      ...project(
        m.c.map((v, i) => v + ((anchor[i] - v) * m.rr) / (m.rr + m.gap)),
      ),
    );
    s.lineWidth = 4.6;
    s.strokeStyle = "#100d1b";
    s.stroke();
    s.lineWidth = 2.45;
    s.strokeStyle = "#ffdb99";
    s.stroke();
    for (const [i, mark] of m.points.entries()) {
      const [x, y] = project(mark);
      s.save();
      s.translate(x, y);
      s.rotate(Math.PI / 4);
      s.fillStyle = i ? "#9cd9f9" : "#c7a7ff";
      s.strokeStyle = "#fff3ff";
      s.lineWidth = 1.6;
      s.fillRect(-4.2, -4.2, 8.4, 8.4);
      s.strokeRect(-4.2, -4.2, 8.4, 8.4);
      s.beginPath();
      s.arc(0, 0, 1.8, 0, 2 * Math.PI);
      s.fillStyle = "#2a1b45";
      s.fill();
      s.restore();
    }
    return true;
  };
  step(0);
  return step;
}

function stop() {
  $("lift")?.remove();
  const active = playing || moving;
  cancelAnimationFrame(action);
  playing = moving = false;
  set("speak", "");
  $("hoverPoint").hidden = true;
  $("play").querySelector("path").setAttribute("d", "M6 3L17 10L6 17Z");
  if (active) draw(stamp);
  else describeTime();
}
function move(t, fromKeyboard = false) {
  transported = true;
  stop();
  const minimum = closeTo(t, actual);
  const lift =
    minimum &&
    !reducedMotion.matches &&
    poster &&
    !opened &&
    mode === "original"
      ? liftCamera()
      : null;
  const pause = lift ? 510 : 0;
  if (!reducedMotion.matches && Math.abs(t - stamp) >= 1) motionView();
  // A comparison involving another recording goes straight to the floor.
  if (minimum && !lens && (other || cue !== "B" || mode !== "original"))
    view(true);
  const start = performance.now(),
    from = stamp;
  const finish = () => {
    moving = false;
    draw(t);
    // The two shareable instants must agree with the settled playhead,
    // including animated jumps that begin at the other instant.
    if (
      other &&
      mode === "original" &&
      cue === "B" &&
      (location.hash === "#reported" || location.hash === "#exposure")
    )
      rememberRecording();
    if (minimum && cue === "B") {
      // On the first keyboard rewind a link takes the button’s place.
      // Stay with that link unless the viewer already moved focus.
      const follow =
        fromKeyboard && !opened && document.activeElement === $("jump");
      reveal();
      if (follow) {
        const next = document.querySelector(".playbill .follow");
        if (next?.getClientRects().length) {
          const { top, bottom } = next.getBoundingClientRect();
          if (top < 8 || bottom > innerHeight - 8) focusStage(next);
          else next.focus({ preventScroll: true });
        }
      }
    }
    if (minimum && cue === "B" && (lens || (!other && mode === "original")))
      zoomAround(t);
    if (minimum && cue === "B") announceRun();
    else announcePosition();
  };
  function advance(now) {
    if (lift && now - start < pause && lift((now - start) / pause)) {
      action = requestAnimationFrame(advance);
      return;
    }
    if (lift) $("lift")?.remove();
    const u = Math.min(
      1,
      Math.max(0, (now - start - pause) / (lift ? 695 : 840)),
    );
    if (u >= 1) {
      finish();
      return;
    }
    draw(from + (t - from) * u * u * (3 - 2 * u));
    action = requestAnimationFrame(advance);
  }
  // A contact-sheet sample can differ from the continuous minimum by less
  // than one millisecond. Switch to that exact time without an invisible tween.
  if (reducedMotion.matches || Math.abs(t - stamp) < 1) finish();
  else {
    moving = true;
    action = requestAnimationFrame(advance);
  }
}
$("jump").onclick = (event) =>
  move(closeTo(stamp, actual) ? first : actual, event.detail === 0);
$("play").onclick = () => {
  if (playing) {
    stop();
    announcePosition("Rehearsal paused.");
    return;
  }
  const whole = playWholeCue();
  transported = true;
  stop();
  motionView(true);
  if (timeline.end - timeline.start < 4000) zoomAround(null);
  playing = true;
  $("play").setAttribute("aria-label", "Pause rehearsal");
  $("play").title = "Pause rehearsal";
  $("play")
    .querySelector("path")
    .setAttribute("d", "M5 3h3v14H5ZM12 3h3v14h-3Z");
  let start = performance.now();
  const from = whole || stamp > 3990 ? 0 : stamp;
  function tick(now) {
    draw(from + Math.max(0, now - start));
    if (slowStage && !Stage.plan) {
      motionView();
      // Preserve the rehearsal time lost to shader startup.
      start += performance.now() - now;
    }
    if (cue === "B" && from <= actual && stamp >= actual) reveal();
    if (stamp >= 4000) {
      stop();
      announcePosition("Rehearsal complete.", "");
    } else action = requestAnimationFrame(tick);
  }
  action = requestAnimationFrame(tick);
};
function scrub(t) {
  transported = true;
  stop();
  draw(Math.max(timeline.start, Math.min(timeline.end, t)));
  if (!opened && cue === "B" && closeTo(stamp, actual)) {
    reveal();
    // A viewer can zoom before tapping the diamond. Add the readings
    // immediately without changing the interval under the pointer.
    if (timeline.end - timeline.start < 4000) graph();
  }
}
// A native range can emit input on touchstart, before the browser decides
// whether the gesture scrolls the page. Keep that tentative value private
// until a tap or horizontal drag. Leave keyboard and mouse input native.
function rangeInput(input, update, tap) {
  let touch;
  input.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch" && event.isPrimary) {
      touch = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        before: input.value,
      };
    }
  });
  input.oninput = () => {
    if (!touch) return update(+input.value);
    touch.pending = input.value;
    input.value = touch.before;
  };
  input.addEventListener("pointermove", (event) => {
    if (event.pointerId !== touch?.id) return;
    const dx = Math.abs(event.clientX - touch.x);
    if (dx > 10 && dx > Math.abs(event.clientY - touch.y)) touch = null;
  });
  input.addEventListener("pointercancel", (event) => {
    if (event.pointerId === touch?.id) touch = null;
  });
  input.addEventListener("pointerup", (event) => {
    if (event.pointerId !== touch?.id) return;
    const { pending } = touch;
    touch = null;
    if (tap) return tap(event);
    if (pending !== undefined) {
      input.value = pending;
      update(+input.value);
    }
  });
}
$("seek").onkeydown = (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === "Home" || e.key === "End") {
    e.preventDefault();
    scrub(e.key === "Home" ? timeline.start : timeline.end);
    return;
  }
  const dir = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[
    e.key
  ];
  if (dir) {
    e.preventDefault();
    scrub(stamp + (e.shiftKey ? 100 : 1) * dir);
  }
};
// A click on a plotted marker selects that exact instant. A drag still uses
// the native, continuous range input and never locks to a nearby sample.
function pointAt(event) {
  const bounds = $("plot").getBoundingClientRect();
  const px = Math.min(bounds.width, Math.max(0, event.clientX - bounds.left));
  const py = event.clientY - bounds.top;
  let t =
    timeline.start + ((timeline.end - timeline.start) * px) / bounds.width;
  let distance = event.pointerType === "touch" ? 10 : 6;
  // The diamond and the third contact-sheet sample can be less than one
  // pixel apart horizontally. Use their rendered heights to separate them.
  for (const [time, mx, my] of timeline.markers) {
    const d = Math.hypot(px - mx, py - my);
    if (d < distance) {
      distance = d;
      t = time;
    }
  }
  return t;
}
function seekFromPlot(time) {
  motionView();
  scrub(time);
}
rangeInput($("seek"), seekFromPlot, (e) => seekFromPlot(pointAt(e)));
let pressX;
$("seek").onpointerdown = (e) => {
  if (e.pointerType === "touch") return;
  pressX = e.clientX;
  stop();
  motionView();
};
$("seek").onpointerup = (e) => {
  if (Math.abs(pressX - e.clientX) < 3) scrub(pointAt(e));
  pressX = undefined;
};
$("seek").onpointercancel = () => {
  pressX = undefined;
};
$("seek").onpointermove = (event) => {
  if (playing || moving || event.buttons || event.pointerType === "touch")
    return;
  const t = pointAt(event),
    tip = $("hoverPoint");
  tip.hidden = false;
  tip.textContent =
    fixed(t) + " ms · " + fixed(Stage.measure(t, cue).gap) + " mm";
  const half = tip.offsetWidth / 2;
  tip.style.left = Math.max(half, Math.min(timeline.width - half, x(t))) + "px";
  tip.style.setProperty("--pointer", x(t) - parseFloat(tip.style.left) + "px");
};
$("seek").onpointerleave = () => {
  $("hoverPoint").hidden = true;
};
// A hypothetical margin belongs to the scene that was being tested.
// Start G113 at Sol's actual threshold, where 72 passes and −89.44 fails.
const testedGaps = new Map([
  [ARCHIVE.scene, 200],
  [ARCHIVE.other, 0],
]);
function counter() {
  if (lens && +$("buffer").value !== 200) {
    toggleLens(false);
    rememberRecording();
    graph();
    draw(stamp);
  }
  const b = +$("buffer").value,
    ref = scene.minima.B[0],
    said = other ? ARCHIVE.spill.decision.minimum_mm : claim;
  testedGaps.set(scene, b);
  $("buffer").style.setProperty("--fill", (b / 350) * 100 + "%");
  $("buffer").setAttribute("aria-valuetext", b + " mm required");
  set("bufferValue", b + " mm");
  set(
    "counter",
    `${other ? "Sol’s original estimate" : "The reported gap"} (${said} mm) ${said >= b ? "passes" : "fails"}. The measured gap (${fixed(ref)} mm) ${ref >= b ? "passes" : "fails"}. ${said >= b !== ref >= b ? "The decision would flip." : "The checks agree."}`,
  );
}
// The range already speaks the threshold. Only a change in verdict needs
// the separate live result, not the duplicate visual numeric output.
$("bufferValue").setAttribute("aria-live", "off");
rangeInput($("buffer"), () => {
  reveal();
  counter();
});
function dialog(title, body) {
  stop();
  set("drawerTitle", title);
  $("detail").replaceChildren();
  if (typeof body === "string") $("detail").innerHTML = body;
  else $("detail").append(body);
  $("drawer").showModal();
  $("drawer").scrollTop = 0;
}
$("close").onclick = () => $("drawer").close();
// The native dialog restores the invoking control synchronously. A delayed
// close handler could steal focus back after the next keyboard action.
$("drawer").addEventListener("click", (e) => {
  let r = $("drawer").getBoundingClientRect();
  if (
    e.target === $("drawer") &&
    (e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom)
  )
    $("drawer").close();
});
// Read the returned frames directly from the selected span. The rehearsal
// clock starts at zero independently of wall time in the trace.
function spanFrames(step, src, preferredCue) {
  const panel = document.createElement("section");
  panel.className = "spanFrames";
  panel.innerHTML = `<div class="row">
      <h3>Tool output</h3>
      <div class="switch" role="group" aria-label="Beam in this span">
        <button>A</button><button>B</button><button>C</button>
      </div>
    </div>
    <div class="sampleHeader"><span>Frame</span><span>Stage time</span><span>Gap</span></div>
    <div class="frameRows"></div>`;
  const buttons = panel.querySelectorAll(".switch button"),
    rows = panel.querySelector(".frameRows");
  function select(k) {
    buttons.forEach((btn) =>
      btn.setAttribute("aria-pressed", btn.textContent === k),
    );
    const frames =
      step.tool === "rehearse"
        ? step.result.ms.map((t, i) => [t, step.result.clearance_mm[k][i]])
        : step.result[k];
    const min = Math.min(...frames.map((f) => f[1]));
    rows.replaceChildren();
    frames.forEach(([time, g], i) => {
      const btn = document.createElement("button");
      btn.classList.toggle("smallest", g === min);
      btn.title = "Show this frame on the stage";
      btn.setAttribute(
        "aria-label",
        `Show beam ${k}, frame ${i + 1}, ${millis(time)}, ${fixed(g, 4)} mm on stage${g === min ? ". Smallest sampled gap" : ""}`,
      );
      btn.innerHTML = `<span>${String(i + 1).padStart(2, "0")}</span><span>${millis(time)}</span><span>${fixed(g, 4)} mm</span>${icon("more")}`;
      btn.onclick = () => {
        $("drawer").close();
        if (src !== run || $("replay").hidden || (lens && preferredCue)) {
          other = src === ARCHIVE.hold;
          $("sceneChoice").value = other ? "G113" : "G012";
          show(
            src === ARCHIVE.repeat
              ? "repeat"
              : src === ARCHIVE.original
                ? "original"
                : "revised",
          );
        }
        beam(k, time);
        if ($("replay").hidden) resumeReplay($("seek"));
        else {
          rememberRecording();
          focusStage($("seek"));
        }
      };
      rows.append(btn);
    });
    const note = panel.querySelector("p") || document.createElement("p");
    const reported =
      src.decision.minimum_mm ?? (src === ARCHIVE.repeat ? 246 : 247);
    const reference = src.decision.choice === "HOLD" ? "C" : src.decision.choice;
    const answer = k === reference ? `Reported minimum · ${reported} mm` : "";
    const smallest = document.createElement("strong");
    smallest.textContent = fixed(min, 4) + " mm";
    note.replaceChildren(`Smallest of ${frames.length} samples · `, smallest);
    if (answer) note.append(document.createElement("br"), answer);
    note.append(document.createElement("br"), "Select a row to replay it.");
    // The hosted crop only displays B's first value.
    if (src === ARCHIVE.original && k === "B") {
      const capture = document.createElement("a");
      capture.href = "assets/hosted/13.png";
      capture.className = "bodylink";
      capture.target = "_blank";
      capture.rel = "noopener";
      capture.textContent = "Sentry capture";
      note.append(" ", capture);
    }
    panel.firstElementChild.after(note);
  }
  buttons.forEach((btn) => (btn.onclick = () => select(btn.textContent)));
  select(preferredCue ?? (src === run && !$("replay").hidden ? cue : "B"));
  return panel;
}
// The input export complements the original set of timing fields. Join by
// trace and span, even if a tool or final call is missing from either set.
function spanRow(step) {
  const row = step.row;
  if (step.tool) return row;
  const input = RECORDED[row.trace]?.find((r) => r.id === row.id);
  if (!input) return row;
  for (const key of Object.keys(input)) {
    if (key in row && row[key] !== input[key])
      throw Error("Inconsistent Sentry exports for span " + row.id);
  }
  return { ...row, ...input };
}
async function inspect(step, src = run, preferredCue) {
  const box = document.createElement("div"),
    lead = document.createElement("p"),
    pre = document.createElement("pre");
  box.className = "recordInfo";
  const last = step && step === src.steps.at(-1);
  const title = step
    ? step.tool || (last ? "Final answer" : "Model call")
    : "Sentry record";
  if (step && !step.tool && typeof RECORDED === "undefined") {
    box.textContent = "Loading recorded fields…";
    dialog(title, box);
    try {
      await loadScript("evidence-data.js");
    } catch {
      box.textContent =
        "Recorded fields unavailable. Close and reopen this span to retry.";
      return;
    }
    if (!box.isConnected || !$("drawer").open) return;
    box.replaceChildren();
  }
  const raw = step
    ? spanRow(step)
    : { root: src.row, clock: src.parent, conversation: src.conversation };
  const record = JSON.parse(JSON.stringify(raw), (k, v) => {
    if (typeof v === "string" && /^[\[{]/.test(v)) {
      try {
        return JSON.parse(v);
      } catch {}
    }
    return v;
  });
  const trace = document.createElement("div");
  trace.className = "eyebrow";
  trace.textContent =
    "Sentry trace · " + (src.trace || src.row.trace).slice(0, 8);
  lead.textContent = step
    ? `Start +${fixed(step.offset, 3)} ms from root · Duration ${fixed(step.ms, 3)} ms`
    : "Root span, precise clocks and Sentry Conversations summary. The list timeSpan measures the range of whole-second span starts here.";
  box.append(trace, lead);
  if (
    ["rehearse", "contact_sheet"].includes(step?.tool) &&
    [ARCHIVE.original, ARCHIVE.repeat, ARCHIVE.revised, ARCHIVE.hold].includes(
      src,
    )
  )
    box.append(spanFrames(step, src, preferredCue));
  if (last && src.decision?.why) {
    const quote = document.createElement("blockquote");
    quote.textContent = "“" + src.decision.why + "”";
    box.append(quote);
  }
  function section(label) {
    const detail = document.createElement("details"),
      heading = document.createElement("summary");
    heading.textContent = label;
    detail.append(heading);
    box.append(detail);
    return detail;
  }
  if (src === ARCHIVE.original && (!step || step.tool === "rehearse" || last)) {
    const shots = section("Hosted Sentry captures");
    shots.open = !step || !!last;
    const captures = !step
      ? [
          [2, "Conversation"],
          [8, "Waterfall"],
          [10, "Dashboard"],
        ]
      : step.tool
        ? [
            [7, "Selected rehearsal span"],
            [12, "Input"],
            [13, "Output"],
          ]
        : [[9, "Model response"]];
    for (const [index, label] of captures) {
      const img = new Image(),
        a = document.createElement("a");
      img.src = "assets/hosted/" + String(index).padStart(2, "0") + ".png";
      img.alt = "Hosted Sentry · " + label + " · Open full size";
      img.className = "hostedImage";
      a.href = img.src;
      a.target = "_blank";
      a.rel = "noopener";
      a.append(img);
      shots.append(a);
    }
  }
  const joined = raw["gen_ai.input.messages"] !== undefined;
  if (last && joined && src === ARCHIVE.repeat) {
    const proof = document.createElement("p");
    proof.textContent =
      "The same chat’s input includes B at 177.3726 mm. Open the recorded fields to compare that reading with the answer.";
    box.append(proof);
  }
  const recordView = section("Recorded fields · JSON");
  recordView.open = !box.querySelector(".spanFrames, details[open]");
  const hint = document.createElement("p");
  hint.textContent = joined
    ? "Timing and input exports share this trace and span ID. Both are shown here with nested JSON expanded."
    : "Nested JSON attributes are expanded for readability.";
  pre.textContent = JSON.stringify(record, null, 2);
  pre.tabIndex = 0;
  recordView.append(hint, pre);
  const a = document.createElement("a");
  a.href = src.conversation.webUrl;
  a.textContent = "Open in Sentry · owner access";
  a.className = "outLink";
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  box.append(a);
  if (!box.isConnected) dialog(title, box);
}
$("root").onclick = () => inspect();
function beam(k, time) {
  stop();
  cue = k;
  explainRun();
  $("title").innerHTML = other
    ? mode === "revised"
      ? "HOLD <em>the cue</em>"
      : `Exposure <em>${fixed(exposureMs(scene.intervals[cue]), 0)} ms</em>`
    : "The missing <em>112 ms</em>";
  document.title = "Ghost Light — " + $("title").textContent;
  [...$("newChoices").children].forEach((el, i) =>
    el.setAttribute("aria-pressed", "ABC"[i] === k),
  );
  for (let b of $("beams").children)
    b.setAttribute("aria-pressed", b.textContent.trim() === k);
  set("cue", k);
  set("radius", scene.rack[k].radius);
  actual = scene.minima[k][1];
  samples = values(k);
  set(
    "readFrames",
    mode === "revised"
      ? "Inspect the contact sheet"
      : other
        ? "Inspect the blocking data"
        : "Inspect all " + samples.length + " rehearsal frames",
  );
  first =
    mode === "revised"
      ? 0
      : other && k === "B"
        ? run.decision.at_ms
        : samples[0]?.[0] || 0;
  zoomAround(null);
  draw(time ?? stamp);
  const dom = $("samples");
  dom.replaceChildren();
  let text = document.createElement("p");
  text.textContent = `Beam ${cue} · ${fixed(scene.minima[cue][0])} mm minimum at ${fixed(actual)} ms. ${samples.length ? samples.length + " tool samples in ms. Select one to jump." : "No sampled frames in this trace."}`;
  let list = document.createElement("div");
  list.className = "sampleList";
  for (let [index, [u, g]] of samples.entries()) {
    let b = document.createElement("button");
    b.textContent =
      mode === "revised" ? `#${index + 1} · ${fixed(u, 0)}` : fixed(u, 0);
    if (mode === "revised" && Math.abs(u - actual) < 1) b.className = "nearest";
    b.onclick = () => {
      focusStage($("seek"));
      move(u);
    };
    b.title = fixed(g, 4) + " mm";
    b.setAttribute(
      "aria-label",
      `Frame ${index + 1}, ` + millis(u) + ", " + b.title,
    );
    list.append(b);
  }
  dom.append(text, list);
}
for (const b of $("beams").children)
  b.onclick = () => {
    beam(b.textContent.trim());
    announcePosition();
  };
// The G012 measurements come directly from Repeat #5. In G113 Sol never
// asked for a preview. Reconstruct those instants from its blocking data.
function showProof() {
  $("cueProof").hidden = !other && !lens;
  $("extraFrame").hidden = other || !opened;
  if ($("cueProof").hidden) return;
  const trace = other ? ARCHIVE.spill : ARCHIVE.repeat;
  const source = trace.steps.find(
    (s) => s.tool === (other ? "blocking" : "rehearse"),
  );
  const times = other ? [862.18, 3251] : [1400, 2300];
  const rule = other ? 0 : 200;
  const fmt = (t) => (Number.isInteger(t) ? millis(t) : fixed(t) + " ms");
  set(
    "proofKind",
    other
      ? "G113   /   Replayed · 0 mm rule"
      : "G012   /   Recorded · Repeat #5",
  );
  set(
    "proofTitle",
    other ? "One frame proves HOLD." : "Two frames prove HOLD.",
  );
  set(
    "proofNote",
    other
      ? "HOLD keeps the lamp off. B clears H2 at 3,251 ms. At 862.18 ms all three beams would expose H1. In the standard run, Sol skipped the preview. We calculated the gaps from the recorded paths."
      : "HOLD keeps the lamp off. Apply the later 200 mm rule to Repeat #5. Even the sample at 1,400 ms rules out B (177.37 mm). A and C fail at 2,300 ms. No single instant rules out all three.",
  );
  set("proofSource", "Read Sentry span");
  $("proofSource").onclick = () => inspect(source, trace, "B");
  const next = $("proofNext");
  next.href = other ? "#twoFrames" : "#oneFrame";
  next.textContent = other ? "Try two frames →" : "Try one frame →";
  for (const [i, t] of times.entries()) set("proofTime" + i, fmt(t));
  const rows = $("proofRows");
  rows.replaceChildren();
  for (const k of "ABC") {
    const row = rows.insertRow();
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = k;
    row.append(heading);
    for (const t of times) {
      const gap = other
        ? Stage.measure(t, k).gap
        : source.result.clearance_mm[k][source.result.ms.indexOf(t)];
      const label = fixed(gap).replace("-", "−") + " mm";
      const state = gap < rule ? "Ruled out" : "Clear here";
      const button = document.createElement("button");
      button.dataset.fail = String(gap < rule);
      button.setAttribute(
        "aria-label",
        `Show ${k} at ${fmt(t)}. ${label}. ${state} under the ${rule} mm rule.`,
      );
      const num = document.createElement("b");
      num.textContent = label;
      button.append(num, state);
      button.onclick = () => {
        if (!other && mode !== "repeat") {
          show("repeat");
          toggleLens(true);
        }
        view(true);
        beam(k);
        focusStage($("seek"));
        move(t);
        rememberRecording();
      };
      row.insertCell().append(button);
    }
  }
}
function toggleLens(on) {
  if (on && !other) reveal();
  lens = on && !other;
  $("brief").hidden = !lens;
  set("decisionLabel", lens ? "Original rule · 0 mm" : "Agent decision");
  showProof();
  $("lens").hidden = other;
  $("extra").hidden = other;
  $("lens").setAttribute("aria-pressed", lens);
  $("lens").title = lens
    ? "Remove the 200 mm requirement"
    : "Add a 200 mm clearance requirement";
  explainRun();
  if (lens) {
    $("buffer").value = 200;
    counter();
  }
}
$("newChoices").innerHTML = Object.entries(MARGIN.checks)
  .map(
    ([k, row]) =>
      `<button title="Inspect ${k} at ${fixed(row.closest)} ms"><b>${k}</b><strong>${fixed(row.gap)} mm</strong><span>${fixed(row.duration)} ms below</span></button>`,
  )
  .join("");
[...$("newChoices").children].forEach(
  (el, i) =>
    (el.onclick = () => {
      beam("ABC"[i]);
      focusStage($("jump"));
      move(actual);
    }),
);
$("lens").onclick = () => {
  if (!lens && !other) view(true);
  toggleLens(!lens);
  rememberRecording();
  beam("B");
  move(lens ? actual : first);
};
$("try200").onclick = () => {
  if (!lens) $("lens").click();
  else {
    beam("B");
    move(actual);
  }
  focusStage($("lens"));
};
$("briefSession").onclick = () => inspect(null, MARGIN.hold);
// A recording and the separate 200 mm test can be selected together.
// Exposure is a link to a specific moment in the reported G113 recording.
const recordings = [
  { id: "replay", take: "original" },
  { id: "repeat", take: "repeat" },
  { id: "sheet", take: "revised" },
  { id: "margin", take: "original", margin: true },
  { id: "repeat-margin", take: "repeat", margin: true },
  { id: "sheet-margin", take: "revised", margin: true },
  { id: "reported", take: "original", spill: true },
  { id: "hold", take: "revised", spill: true },
];
function recordingFor(id) {
  const key =
    id === "exposure" || id === "oneFrame"
      ? "reported"
      : id === "twoFrames"
        ? "repeat-margin"
        : id;
  return recordings.find((recording) => recording.id === key);
}
function recordingHash() {
  const choice = recordings.find(
    ({ take, margin = false, spill = false }) =>
      take === mode && margin === lens && spill === other,
  );
  if (choice.id === "reported" && cue === "B" && closeTo(stamp, actual))
    return "#exposure";
  return "#" + choice.id;
}
// Changing the recording or brief replaces the current entry. Beams and
// scrubbing stay local to the player and never add a step to Back.
function rememberRecording() {
  if ($("replay").hidden) return;
  const hash = recordingHash();
  if (location.hash === hash) return;
  try {
    history.replaceState(history.state, "", hash);
  } catch (error) {
    // Some browsers restrict History on a locally opened HTML file.
    if (location.protocol !== "file:" || error.name !== "SecurityError")
      throw error;
  }
}
function show(v) {
  $("viewHint").hidden = true;
  if (v !== "original" || other) reveal();
  $("replay").classList.toggle("sealed", !opened);
  $("truth").hidden = !opened;
  $("verifyGap").hidden = opened;
  mode = v;
  scene = other ? ARCHIVE.other : ARCHIVE.scene;
  $("buffer").value = testedGaps.get(scene);
  Stage.setScene(scene);
  toggleLens(false);
  run = other ? (v === "revised" ? ARCHIVE.hold : ARCHIVE.spill) : ARCHIVE[v];
  const d = run.decision,
    rev = v === "revised",
    rpt = v === "repeat";
  for (let k of ["original", "repeat", "revised"])
    $(k).setAttribute("aria-pressed", k === v);
  $("repeat").hidden = other;
  // The two Sol runs are a randomized pair. The sheet happened to run first.
  set("original", tag("original"));
  $("original").title = other
    ? "Standard tools without the contact sheet"
    : "The first recorded decision";
  set("model", other ? "GPT-6.2 Sol" : "GPT-6.3 Astra");
  set("switchPair", rpt ? "See original" : "See Repeat #5");
  const quote = other
    ? d.why
    : d.why.split(rpt ? " A exposes" : " Wider cue")[0];
  const parts = ("“" + quote + "”").split(
    /(247 mm|246 mm|177 mm|All three cues|0–4000 ms|\d+ ms|−\d+ mm)/,
  );
  $("quote").replaceChildren(
    ...parts.map((part, i) => {
      if (i % 2 === 0) return document.createTextNode(part);
      const mark = document.createElement(
        part.endsWith(" ms") || part.startsWith("−") ? "span" : "mark",
      );
      mark.textContent = part;
      return mark;
    }),
  );
  const selected = d.choice === "HOLD" ? "C" : d.choice;
  claim = d.minimum_mm ?? (rpt ? 246 : 247);
  set("claimLabel", `Reported min. · ${selected}`);
  set("truthLabel", `Measured min. · ${selected}`);
  set("claim", (rev && !other ? fixed(claim) : claim) + " mm");
  set("truth", fixed(scene.minima[selected][0]) + " mm");
  set("root", run.trace.slice(0, 8));
  $("root").title = "Open recorded trace " + run.trace;
  $("root").setAttribute(
    "aria-label",
    "Open Sentry trace " + run.trace.slice(0, 8),
  );
  let parent = run.parent["span.duration"];
  $("spans").replaceChildren();
  let n = 0;
  for (let [i, s] of run.steps.entries()) {
    let active = (s.tool && s.tool !== "blocking") || (other && !rev && s.tool);
    let button = document.createElement("button");
    button.className = "step" + (active ? " active" : "");
    let name =
      s.tool ||
      (i === run.steps.length - 1 ? "Final answer" : "Model call " + ++n);
    button.innerHTML =
      icon(s.tool ? "tool" : "model") +
      `<span>${name}</span><span>${s.ms < 1 ? "&lt;1 ms" : s.ms > 999 ? fixed(s.ms / 1000) + " s" : fixed(s.ms, 0) + " ms"}</span><span class="bar"><i style="left:${(s.offset * 100) / parent}%;width:${(s.ms * 100) / parent}%"></i></span>` +
      icon("more");
    button.onclick = () => inspect(s);
    button.title = "Inspect Sentry span " + s.id;
    button.setAttribute("aria-haspopup", "dialog");
    $("spans").append(button);
  }
  let c = run.conversation;
  document.querySelector(".tease").hidden = other || mode !== "original";
  $("cost").innerHTML = [
    [fixed(parent / 1000) + " s", "Trace time"],
    [fixed(c.totalTokens, 0), "Tokens"],
    ["$" + fixed(c.totalCost, 6), "Est. cost"],
  ]
    .map(([a, b]) => `<div><b>${a}</b>${b}</div>`)
    .join("");
  set(
    "noteTitle",
    other
      ? "The beam should stay off"
      : rev
        ? "What the tool computes"
        : rpt
          ? "A second kind of miss"
          : "Where 247 came from",
  );
  set(
    "noteBody",
    other
      ? rev
        ? "Sol kept the light off. Select a beam to see what would have happened. The striped band shows when the beam would cross a dancer. Even C, the narrowest beam, would have exposed H1 for 154.65 ms."
        : "Sol reported 72 mm at 3,251 ms. Those numbers match H2’s closest pass after rounding. H1 had already crossed B at 862.18 ms. The striped band shows the exposure. The match can’t tell us which dancer Sol measured."
      : rev
        ? "The sheet returns its closest sample in each half second. B’s third frame is at 1,388 ms. The computed minimum comes 0.46 ms later. The fourth frame catches a second close pass at 1,530 ms."
        : rpt
          ? "All six repeats with the original prompt include a 1,400 ms sample in the final chat input. Repeat #5 was the only one without a second preview of B. It reported roughly 246 mm near 1,604 ms. At that instant, the actual gap was 265.69 mm."
          : "The rehearsal tool returned 246.9772 mm for B at 1,500 ms. That rounds to the minimum Astra reported for all four seconds. Its underlying blocking sheet covered the full scene. The trace tells us what it requested, without revealing how it reasoned.",
  );
  beam(selected, other ? (rev ? 867 : 3251) : rev ? 1388 : rpt ? 1400 : 1500);
  counter();
}
// Keep the paired comparison in the coordinates and precision of the tool spans.
{
  const read = (src) => src.steps.find((s) => s.tool === "rehearse");
  const a = read(ARCHIVE.original),
    b = read(ARCHIVE.repeat);
  // Join by stage time. The extra frame shifts every ordinal in Repeat #5.
  const shared = b.result.ms.map((ms) => a.result.ms.indexOf(ms));
  let matches = 0;
  shared.forEach((i, j) => {
    if (i < 0) return;
    for (const k of "ABC")
      if (a.result.clearance_mm[k][i] === b.result.clearance_mm[k][j])
        matches++;
  });
  const count = shared.filter((i) => i >= 0).length * 3;
  set(
    "pairAgreement",
    `${matches} of ${count} readings match across the three beams at shared times.`,
  );
  let comparison = "B",
    selectedFrame = 0;
  const pair = (j) => {
    const ms = b.result.ms[j],
      i = shared[j];
    selectedFrame = j;
    const gap = (k) => fixed(k, 4) + " mm";
    set(
      "pairRead",
      comparison + " · " + millis(ms) +
        "   ·   Original " +
        (i < 0 ? "unseen" : gap(a.result.clearance_mm[comparison][i])) +
        "   /   Repeat " +
        gap(b.result.clearance_mm[comparison][j]),
    );
    for (const btn of $("pairBeams").children)
      btn.setAttribute("aria-pressed", btn.textContent === comparison);
    [...$("pair").children].forEach((btn, k) =>
      btn.setAttribute("aria-pressed", j === k),
    );
  };
  for (const btn of $("pairBeams").children)
    btn.onclick = () => {
      comparison = btn.textContent;
      pair(selectedFrame);
      beam(comparison, b.result.ms[selectedFrame]);
    };
  b.result.ms.forEach((ms, j) => {
    let button = document.createElement("button");
    button.innerHTML = "<i></i><i></i><span>" + ms + "</span>";
    button.setAttribute("aria-label", "Compare at " + millis(ms));
    button.onclick = () => {
      pair(j);
      if (cue !== comparison) beam(comparison);
      move(ms);
    };
    $("pair").append(button);
  });
  pair(0);
  $("switchPair").onclick = () => {
    const target = mode === "repeat" ? "original" : "repeat";
    show(target);
    rememberRecording();
    focusStage($(target));
    announceRun();
  };
  $("seeFirst").onclick = () => inspect(a, ARCHIVE.original, comparison);
  $("seeSecond").onclick = () => inspect(b, ARCHIVE.repeat, comparison);
}
for (const k of ["original", "repeat", "revised"])
  $(k).onclick = () => {
    show(k);
    rememberRecording();
    announceRun();
  };
$("sceneChoice").onchange = (e) => {
  other = e.target.value === "G113";
  show("original");
  rememberRecording();
  announceRun();
};
// Both the initial render and subsequent history visits resolve these links.
// The section contents are built by report.js after the player is ready.
const sections = new Map([
  [
    "oneFrame",
    { page: "replay", target: "cueProof", title: "G113 · One frame" },
  ],
  [
    "twoFrames",
    { page: "replay", target: "cueProof", title: "G012 · Two frames" },
  ],
  ["results", { page: "results", title: "Experiment" }],
  ["frameCheck", { page: "results", title: "One-frame check" }],
  ["precision", { page: "results", title: "G164212 · Negative zero" }],
  ["evidence", { page: "evidence", title: "Sentry evidence" }],
  ["originalTrace", { page: "evidence", title: "G012 · Follow the trace" }],
  ["chatHistory", { page: "evidence", title: "Recorded chat" }],
  ["clockComparison", { page: "evidence", title: "Clock comparison" }],
  [
    "reversal",
    {
      page: "evidence",
      title: "Sol G108 · Timing reversal",
      target: "clockComparison",
    },
  ],
  ["ordering", { page: "evidence", title: "Tied starts" }],
  ["sessionArchive", { page: "evidence", title: "Archived sessions" }],
  ["captureArchive", { page: "evidence", title: "Capture archive" }],
]);
// Returning via Replay or a span row retains the exact selected frame. A
// direct link or history visit instead resolves its own recording and brief.
let resumeTarget, momentRoute;
function resumeReplay(target) {
  resumeTarget = target;
  location.hash = recordingHash();
}
let visit = 0;
async function route(event) {
  if (event?.newURL && event.newURL !== location.href) return;
  const current = ++visit;
  stop();
  if ($("drawer").open) $("drawer").close();
  $("backFilm")?.remove();
  const id = location.hash.slice(1);
  const watched = momentRoute === id;
  momentRoute = null;
  const section = sections.get(id);
  const page = section?.page || "replay";
  const deepLink = section && page !== id;
  const resume = page === "replay" && resumeTarget;
  resumeTarget = undefined;
  const preset = recordingFor(id);
  const exposure = id === "exposure" || id === "oneFrame";
  if (preset?.margin || exposure) Stage.setPlan(true);
  const opening = $("opening");
  for (const el of document.querySelectorAll("main>section")) el.hidden = true;
  opening.hidden = false;
  opening.textContent = "Opening " + (section?.title || "replay") + "…";
  try {
    if (page !== "replay") await loadStudy();
    else if (!Stage.plan)
      await Promise.all([
        loadTheatre(),
        (!preset || preset.id === "replay") && !warmedStage ? loadPose() : null,
      ]);
  } catch {
    if (current !== visit) return;
    if (page !== "replay") {
      const retry = document.createElement("a");
      retry.href = "#" + id;
      retry.className = "bodylink";
      retry.textContent = "Try again";
      opening.replaceChildren("Couldn’t load this section. ", retry);
      return;
    }
    Stage.setPlan(true);
  }
  if (current !== visit || location.hash.slice(1) !== id) return;
  opening.hidden = true;
  if (
    page === "replay" &&
    !resume &&
    (preset || other || lens || mode !== "original")
  ) {
    other = !!preset?.spill;
    if (id === "oneFrame") testedGaps.set(ARCHIVE.other, 0);
    $("sceneChoice").value = other ? "G113" : "G012";
    show(preset?.take || "original");
    if (preset?.margin) {
      toggleLens(true);
      beam("B", actual);
      zoomAround(actual);
    }
    if (exposure) draw(actual);
  }
  if (page === "replay" && !$("spans").childElementCount) show("original");
  $(page).hidden = false;
  for (let link of document.querySelectorAll("nav a"))
    link.getAttribute("href") === "#" + page
      ? link.setAttribute("aria-current", "page")
      : link.removeAttribute("aria-current");
  if (page === "replay") {
    graph();
    draw(stamp);
  }
  if (page !== "evidence" || deepLink) window.stopClocks?.();
  document.title =
    "Ghost Light — " + (section?.title || $("title").textContent);
  if (deepLink) {
    // Wait for local fonts on direct entry. A later navigation takes priority.
    const enter = () => {
      const target = $(section.target || id);
      if (location.hash !== "#" + id || !target) return;
      target.dispatchEvent(new CustomEvent("exhibit", { detail: id }));
      if (watched) addFilmReturn(target);
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start", behavior: "instant" });
    };
    document.fonts.ready.then(enter);
    return;
  }
  if (resume === $("seek")) return focusStage(resume);
  // Reset the sequential focus origin after navigation, including presets
  // that have no matching element or share an ID with a player button.
  if (event || id) $("main").focus({ preventScroll: true });
  window.scrollTo(0, 0);
  if (id === "film") {
    // A shared link should never start the soundtrack on its own.
    $("film").focus({ preventScroll: true });
    openFilm(false);
    return;
  }
  if (preset && !resume && id !== "replay") announceRun();
}
document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (
    !link ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  if (link.hash === "#replay") {
    event.preventDefault();
    if ($("replay").hidden) return resumeReplay($("main"));
    $("main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } else if (link.hash === location.hash) {
    // Activating the current link won't fire hashchange.
    event.preventDefault();
    route(event);
  }
});
document.querySelector(".skip").onclick = (e) => {
  e.preventDefault();
  $("main").focus();
  $("main").scrollIntoView();
};
window.addEventListener("hashchange", route);
route();
document.fonts.ready.then(() => {
  if (!$("replay").hidden) draw(stamp);
});
new ResizeObserver(() => {
  if (!$("replay").hidden) {
    graph();
    draw(stamp);
  }
}).observe(document.querySelector(".stage"));

const chapters = [
  [0, "In the dark"],
  [9.3, "Ghost Light"],
  [24.88, "Sentry trace"],
  [36.7, "Rewind"],
  [46.94, "200 mm"],
  [59.85, "One more frame"],
  [74.6, "Contact sheet"],
  [83, "64 scenes"],
  [96, "Sol’s missed cue"],
  [106.76, "Two clocks"],
  [133, "The missing answer"],
];
// Follow the evidence on screen, even when it changes mid-chapter.
// Keep playback position only in this open page.
const moments = [
  [0, "replay", "See the stage"],
  [20, "originalTrace", "Follow trace"],
  [36, "replay", "Try rewind"],
  [46.6, "margin", "Test 200 mm"],
  [59.5, "repeat", "Compare runs"],
  [67, "chatHistory", "Read the chat"],
  [74.4, "sheet", "See the sheet"],
  [82.9, "results", "Check results"],
  [95.5, "exposure", "Inspect Sol"],
  [106.6, "evidence", "Run clocks"],
  [133, "ordering", "Check ties"],
  [140.5, "twoFrames", "Test the call"],
];
const timeLabel = (seconds) =>
  Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
let filmPosition = 0;
function addFilmReturn(target) {
  const first = target.querySelector(".eyebrow");
  if (!first || !filmPosition) return;
  const button = document.createElement("button");
  button.id = "backFilm";
  button.setAttribute("aria-haspopup", "dialog");
  button.append(
    $("film").querySelector("svg").cloneNode(true),
    document.createElement("span"),
  );
  button.onclick = () => $("film").click();
  first.before(button);
  button.lastChild.textContent = "Resume film at " + $("filmTime").textContent;
}
function rememberFilm(video) {
  filmPosition =
    !video.ended && video.currentTime >= 1 && video.currentTime < 149.5
      ? video.currentTime
      : 0;
  const label = filmPosition ? "Resume film" : "Watch demo";
  const code = filmPosition ? timeLabel(Math.floor(filmPosition)) : "2:30";
  set("filmAction", label);
  set("filmTime", code);
  $("filmTime").dateTime = "PT" + Math.floor(filmPosition || 150) + "S";
  if ($("backFilm"))
    $("backFilm").lastChild.textContent = filmPosition
      ? "Resume film at " + code
      : "Replay film";
  $("film").setAttribute(
    "aria-label",
    filmPosition
      ? "Resume film at " + code
      : "Watch demo, 2 minutes 30 seconds",
  );
}
// A second, seekable view of the captions. Native cue changes keep it
// in sync. The linked transcript works independently of the player.
let readAlong;
async function spokenLines(video, navigate, cancel) {
  try {
    await loadScript("dialogue.js");
  } catch {
    return;
  }
  if (cancel.signal.aborted) return;
  const pages = $("chapters"),
    list = $("spoken"),
    heading = pages.parentElement.querySelector(".eyebrow"),
    toggle = document.createElement("button");
  toggle.id = "readAlong";
  toggle.setAttribute("aria-controls", "spoken chapters");
  $("close").before(toggle);
  let active = -1,
    held = 0;
  // A reader may be browsing far ahead with the keyboard. Keep that
  // selection on screen through rotation without seeking the video.
  function center(i) {
    const row = list.querySelector("button:focus-visible") || list.children[i];
    if (!row || !list.clientHeight) return;
    const top = row.offsetTop,
      bottom = top + row.offsetHeight;
    if (top >= list.scrollTop && bottom <= list.scrollTop + list.clientHeight)
      return;
    const destination = top - (list.clientHeight - row.offsetHeight) * 0.38;
    list.scrollTop = Math.max(0, destination);
  }
  function tabStop(row) {
    const previous = list.querySelector('button[tabindex="0"]');
    if (previous && previous !== row) previous.tabIndex = -1;
    if (row) row.tabIndex = 0;
  }
  function step(force = false) {
    if (list.hidden) return;
    const i = Math.max(
      0,
      DIALOGUE.findLastIndex(([start]) => start <= video.currentTime + 0.005),
    );
    if (i === active && !force) return;
    if (active >= 0) {
      list.children[active].removeAttribute("aria-current");
    }
    active = i;
    const row = list.children[i];
    row.setAttribute("aria-current", "true");
    tabStop(list.querySelector("button:focus-visible") || row);
    if (
      force ||
      (performance.now() >= held && !list.querySelector(":focus-visible"))
    )
      center(i);
  }
  function viewScript(on) {
    pages.hidden = on;
    list.hidden = !on;
    heading.textContent = on ? "Dialogue" : "Chapters";
    toggle.textContent = on ? "Chapters" : "Read along";
    toggle.title = on
      ? "Return to the chapter list"
      : "Follow the speakers or jump to a line";
    toggle.classList.toggle("following", on);
    if (on) step(true);
  }
  const resize = new ResizeObserver(() => center(active));
  resize.observe(list);
  toggle.onclick = () => viewScript((readAlong = !readAlong));
  const track = window.VTTCue && video.addTextTrack?.("metadata");
  if (track) track.mode = "hidden";
  for (const [i, [start, end, who, said]] of DIALOGUE.entries()) {
    if (track) track.addCue(new VTTCue(start, end, String(i)));
    const row = document.createElement("button");
    const label = document.createElement("span"),
      speaker = document.createElement("b");
    speaker.textContent = who;
    label.append(speaker, timeLabel(Math.floor(start)));
    row.append(label, said);
    row.dataset.voice = who;
    row.tabIndex = -1;
    row.onclick = () => {
      held = 0;
      center(i);
      navigate(start);
    };
    row.onkeydown = (e) => {
      const j = {
        ArrowDown: i + 1,
        ArrowUp: i - 1,
        Home: 0,
        End: DIALOGUE.length - 1,
      }[e.key];
      if (j === undefined) return;
      e.preventDefault();
      list.children[j]?.focus();
    };
    list.append(row);
  }
  track?.addEventListener("cuechange", () => step(), { signal: cancel.signal });
  for (const evt of ["timeupdate", "seeked"])
    video.addEventListener(evt, () => step(), { signal: cancel.signal });
  for (const evt of ["wheel", "touchmove"])
    list.addEventListener(
      evt,
      () => {
        held = performance.now() + 3600;
      },
      { passive: true },
    );
  list.addEventListener("focusin", (e) => {
    if (e.target.matches("button:focus-visible")) tabStop(e.target);
  });
  list.addEventListener("focusout", (e) => {
    if (list.contains(e.relatedTarget)) return;
    tabStop(list.children[active]);
    requestAnimationFrame(() => {
      if (!list.matches(":focus-within") && performance.now() >= held)
        center(active);
    });
  });
  // Small in-picture captions are hard to read on phones. Use full-size
  // dialogue on first open and keep the reader's choice for this visit.
  readAlong ??= matchMedia("(max-width: 650px)").matches;
  viewScript(readAlong);
  cancel.signal.addEventListener("abort", () => {
    resize.disconnect();
    toggle.remove();
  });
}
$("film").onclick = () => openFilm(true);
function openFilm(autoplay) {
  window.stopClocks?.();
  dialog(
    "Ghost Light",
    `<div class="filmPlayer">
      <div class="screen">
        <video controls playsinline preload="metadata" poster="assets/film-poster.webp" src="Ghost-Light.mp4" aria-label="English narrated demonstration with visible captions"></video>
        <button id="filmStart" type="button" hidden>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1 15 8 3 15Z" fill="currentColor"/></svg>
          Play film
        </button>
        <output id="filmStatus" aria-live="polite"></output>
      </div>
      <div class="chapterRail">
        <div class="chapterHeading"><div class="eyebrow">Chapters</div>
          <a id="momentLink" href="#replay">See the stage</a></div>
        <div id="chapters" tabindex="-1" aria-label="Film chapters" role="group"></div>
        <div id="spoken" tabindex="-1" aria-label="Play a line of dialogue. Use up and down arrows to move by line." role="group" hidden></div>
      </div>
    </div>
    <div class="filmLinks">
      <a href="transcript.txt" target="_blank" rel="noopener">Transcript</a>
      <a href="captions.vtt" download>English captions</a>
      <a download href="Ghost-Light.mp4" class="downLink">Download MP4</a>
    </div>`,
  );
  $("drawerTitle").dataset.duration = "2:30";
  const moment = $("momentLink");
  moment.onclick = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    video.pause();
    rememberFilm(video);
    momentRoute = moment.hash.slice(1);
    $("drawer").close();
    // The film link goes to the recording it shows, even when Replay
    // would normally resume a different take chosen by the visitor.
    if (location.hash === moment.hash) route(event);
    else location.hash = moment.hash;
  };
  const video = $("detail").querySelector("video"),
    info = $("filmStatus"),
    list = $("chapters"),
    cancel = new AbortController();
  let target = 0,
    source,
    localCopy;
  const startButton = $("filmStart");
  const offerPlayback = () => {
    if (!cancel.signal.aborted && video.paused && !video.error) {
      video.controls = false;
      startButton.hidden = false;
    }
  };
  video.addEventListener("play", () => {
    const focused = document.activeElement === startButton;
    startButton.hidden = true;
    video.controls = true;
    if (focused) video.focus({ preventScroll: true });
  }, { signal: cancel.signal });
  startButton.onclick = () => video.play().catch(offerPlayback);
  const playFrom = () => {
    video.currentTime = target;
    // A large seek can take seconds to decode. Keep the selected chapter
    // in sync with the media time even before the next timeupdate event.
    updateChapter();
    video.play().catch(offerPlayback);
  };
  // Plain static hosts can return the whole movie for a byte range.
  // Some engines then refuse to seek. WebKit can reject initial playback.
  function navigate(sec) {
    target = sec;
    if (localCopy && !source) return;
    if (!video.readyState) {
      video.onloadedmetadata = () => navigate(target);
      return;
    }
    if (
      !sec ||
      source ||
      location.protocol === "file:" ||
      (video.seekable.length &&
        video.seekable.end(video.seekable.length - 1) >= sec)
    ) {
      playFrom();
      return;
    }
    prepareCopy();
  }
  const unavailable =
    "Playback unavailable. Try the MP4 download or the transcript.";
  async function prepareCopy() {
    if (localCopy || cancel.signal.aborted) return;
    video.pause();
    info.textContent = "Loading a seekable copy of the film…";
    try {
      localCopy = fetch("Ghost-Light.mp4", { signal: cancel.signal }).then(
        (res) => {
          if (!res.ok) throw Error("Missing movie");
          return res.blob();
        },
      );
      const blob = await localCopy;
      if (cancel.signal.aborted) return;
      source = URL.createObjectURL(blob);
      video.onloadedmetadata = () => {
        info.textContent = "";
        playFrom();
      };
      video.src = source;
      video.load();
    } catch {
      localCopy = null;
      if (!cancel.signal.aborted)
        info.textContent = video.error
          ? unavailable
          : "Seeking unavailable. Download the film to choose a chapter.";
    }
  }
  $("drawer").addEventListener(
    "close",
    () => {
      video.pause();
      if (!autoplay && location.hash === "#film") rememberRecording();
      if (video.readyState) rememberFilm(video);
      chapterSize.disconnect();
      cancel.abort();
      if (source) URL.revokeObjectURL(source);
      video.onloadedmetadata = video.ontimeupdate = video.onerror = null;
    },
    { once: true },
  );
  for (const [sec, label] of chapters) {
    const btn = document.createElement("button"),
      time = document.createElement("span"),
      whole = Math.round(sec);
    time.textContent = timeLabel(whole);
    btn.append(time, label);
    btn.onclick = () => navigate(sec);
    list.append(btn);
  }
  let current = -1;
  const updateChapter = () => {
    const cue = moments.findLast(([time]) => video.currentTime >= time);
    if (
      cue &&
      (moment.hash !== "#" + cue[1] || moment.textContent !== cue[2])
    ) {
      moment.href = "#" + cue[1];
      moment.textContent = cue[2];
    }
    const active = chapters.findLastIndex(
      ([time]) => video.currentTime >= time,
    );
    if (active < 0) return;
    const start = chapters[active][0],
      end = chapters[active + 1]?.[0] ?? video.duration;
    const fraction = Math.min(
      1,
      Math.max(0, (video.currentTime - start) / (end - start)),
    );
    if (Number.isFinite(fraction))
      list.style.setProperty("--progress", fraction.toFixed(4));
    if (current === active) return;
    current = active;
    [...list.children].forEach((btn, i) => {
      btn.setAttribute("aria-current", i === active ? "true" : "false");
    });
    catchUp();
  };
  function followChapter() {
    const item =
      list.querySelector("button:focus-visible") || list.children[current];
    if (!item || !list.clientHeight) return;
    if (
      item.offsetTop < list.scrollTop ||
      item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight
    )
      list.scrollTop = item.offsetTop - list.clientHeight / 3;
  }
  // A tap can leave both hover and focus behind after the finger lifts.
  // Defer auto-scroll for a real pointer and track the keyboard separately.
  function catchUp(){
    if(matchMedia("(hover: hover)").matches && list.matches(":hover"))return;
    followChapter();
  }
  list.addEventListener("pointerleave", (event) => {
    // Touch pointers leave before the compatibility click. Moving a
    // button at that instant can send the tap to another chapter.
    if (event.pointerType === "mouse") requestAnimationFrame(catchUp);
  });
  list.addEventListener("focusout", (event) => {
    if (!list.contains(event.relatedTarget)) requestAnimationFrame(catchUp);
  });
  const chapterSize = new ResizeObserver(followChapter);
  chapterSize.observe(list);
  spokenLines(video, navigate, cancel);
  video.onerror = () => {
    const failure = video.error?.code;
    const supportsFilm = video.canPlayType(
      'video/mp4; codecs="avc1.64002a,mp4a.40.2"',
    );
    if (
      !source &&
      /^https?:$/.test(location.protocol) &&
      (failure === MediaError.MEDIA_ERR_NETWORK ||
        (failure === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED && supportsFilm))
    ) {
      prepareCopy();
      return;
    }
    info.textContent = unavailable;
  };
  for (const type of ["seeking", "seeked"])
    video.addEventListener(type, updateChapter, { signal: cancel.signal });
  video.ontimeupdate = updateChapter;
  updateChapter();
  if (!autoplay) offerPlayback();
  else if (filmPosition) navigate(filmPosition);
  else video.play().catch(offerPlayback);
}
