// The report is self-contained. Aggregate statistics come from lab.analysis,
// the paired scene rows from lab.evidence_data, and span records from lab.site.
(() => {
  "use strict";

  const controls = {
    open: "m4 16 12-12M6 4h10v10",
    play: "M6 3 17 10 6 17Z",
    pause: "M5 4h3v12H5ZM12 4h3v12h-3Z",
    next: "m7 4 6 6-6 6",
    back: "m13 4-6 6 6 6",
    expand: "M12 3h5v5M8 17H3v-5M17 12v5h-5M3 8V3h5",
    record: "M7 5 2 10l5 5m6-10 5 5-5 5",
    picture: "M2 3h16v14H2zM2 14l5-5 4 4 3-3 4 4M13 7h.5",
    down: "M10 3v13m-6-6 6 6 6-6",
  };
  function symbol(name) {
    const solid = name === "play" || name === "pause";
    return `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="${solid ? "currentColor" : "none"}" stroke="${solid ? "none" : "currentColor"}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${controls[name]}"/></svg>`;
  }
  function stepper(id, subject) {
    return `<button class="ev-step" id="${id}Prev" aria-label="Previous ${subject}">${symbol("back")}</button>
      <button class="ev-step" id="${id}Next" aria-label="Next ${subject}">${symbol("next")}</button>`;
  }
  function pressed(group, selected) {
    for (const b of $(group).querySelectorAll("button"))
      b.setAttribute("aria-pressed", b.value === selected);
  }
  function choose(group, change) {
    for (const b of $(group).querySelectorAll("button"))
      b.onclick = () => change(b.value);
  }
  // The primary comparison uses the two numeric prompts. G012 and the
  // exploratory free-response trials are deliberately excluded from this plot.
  const metrics = {
    tokens: { label: "Tokens", units: "tokens", top: [7000, 7000] },
    seconds: { label: "Elapsed", units: "seconds", top: [12, 16] },
    usd: { label: "Est. cost", units: "USD", top: [0.05, 0.016] },
  };
  function format(key, value, precise = false) {
    if (key === "tokens")
      return fixed(value, precise && !Number.isInteger(value) ? 1 : 0);
    if (key === "seconds") return fixed(value) + " s";
    return "$" + fixed(value, 5);
  }
  const models = {
    confirm: { name: "GPT-6.3 Astra", runs: 2 },
    compare: { name: "GPT-6.2 Sol", runs: 1 },
  };
  // Count the underlying tokens before rounding the per-run averages.
  function tokenSavings() {
    const rows = Object.values(PAIRED.confirm).flat();
    const saved = field => rows.reduce((total, row) =>
      total + (row.variant === "plain" ? 1 : -1) * Number(row[field]), 0);
    const input = saved("input"), output = saved("output");
    const share = 100 * input / (input + output);
    return `<figure class="ev-savings">
      <figcaption>With the sheet, Astra used <strong>${fixed(input + output, 0)} fewer tokens</strong></figcaption>
      <div class="ev-share" style="--input:${share}%" aria-hidden="true"></div>
      <div class="ev-breakdown">
        <span>${fixed(share, 1)}% from input <b>${fixed(input, 0)}</b></span>
        <span>${fixed(100 - share, 1)}% from output <b>${fixed(output, 0)}</b></span>
      </div>
    </figure>`;
  }
  function scores(stage) {
    const { plain: a, proof: b } = RESULTS[stage];
    const ratio = (v, row) => v[row] + "/" + v.n;
    const fields = [
      ["Right cue", "correct", ratio],
      ["Gap within 1 mm", "accurate", ratio],
      ["Time within 1 ms", "timed", ratio],
      ["Model calls", "calls", (v, row) => fixed(v[row])],
      ["Input tokens", "input", (v, row) => fixed(v[row], 0)],
      ["Output tokens", "output", (v, row) => fixed(v[row], 0)],
      ["Local tools", "tool_ms", (v, row) => fixed(v[row]) + " ms"],
    ];
    return `<table class="ev-table">
      <caption>${models[stage].name}<span>${a.n} runs per version</span></caption>
      <thead><tr><th scope="col">Measure</th><th scope="col">Standard</th><th scope="col">+ Sheet</th></tr></thead>
      <tbody>${fields.map(([name, k, show]) =>
        `<tr><th scope="row">${name}</th><td>${show(a, k)}</td><td>${show(b, k)}</td></tr>`,
      ).join("")}</tbody>
    </table>`;
  }

  $("study").innerHTML = `
    <section class="card ev-study" aria-label="Paired results">
      <div class="ev-study-heading">
        <div class="switch" role="group" id="pairModels" aria-label="Compare results for a model">
          ${Object.entries(models).map(([stage, model]) => `<button value="${stage}">${model.name}</button>`).join("")}
        </div>
        <span id="pairProtocol"></span>
        <button class="ev-link" id="trialCapture" data-capture="11">${symbol("picture")} Sentry dashboard</button>
      </div>
      <div class="ev-plot-body">
        <div class="ev-metrics" role="group" id="pairMetric" aria-label="Reduction in means per run">
          ${Object.entries(metrics).map(([k, metric]) =>
            `<button value="${k}" aria-controls="pairedPlot"><span>${metric.label}</span><strong></strong><small></small></button>`,
          ).join("")}
        </div>
        <figure id="pairedPlot">
          <figcaption>
            <h2 id="pairTitle" aria-live="polite"></h2>
            <span id="pairInterval"></span>
          </figcaption>
          <div class="ev-key">
            <span>Standard tools <b id="pairMeanA"></b></span>
            <span>With contact sheet <b id="pairMeanB"></b></span>
          </div>
          <div class="ev-plot">
            <div id="pairBands" aria-hidden="true"></div>
            <div id="pairDots" aria-hidden="true"></div>
            <span id="pairMarker" aria-hidden="true"></span>
            <input id="pairIndex" type="range" min="0" step="1" value="0" aria-label="Select a scene in the paired comparison" aria-describedby="pairSort">
          </div>
          <div id="pairSort"></div>
          <div class="ev-selected">
            <div class="ev-select">
              ${stepper("pair", "scene in the chart")}
              <select id="pairScene" aria-label="Select a scene by ID"></select>
            </div>
            <span id="pairReadout"></span>
            <button class="ev-link" id="trialRows"></button>
            <span class="sr" id="pairAnnouncement" role="status" aria-atomic="true"></span>
          </div>
        </figure>
      </div>
    </section>
    <div class="ev-section ev-split">
      <div>
        <div class="eyebrow">Two toolsets</div>
        <h2>Who did the measuring?</h2>
        <p>Both versions could read the actors’ paths and request up to 41 preview frames at a time. Both had to choose a cue and report the minimum gap and when it occurred.</p>
        <p>The second version could also request a contact sheet. It searches each half-second beat and returns the closest frame it finds. That gives Astra eight frames per beam.</p>
        <p>Searching locally took longer. Tool time rose from <strong>0.49 to 14.05 ms</strong> per run. With fewer trips to the model, the whole run still finished <strong>3.67 seconds sooner</strong> on average.</p>
        <a href="#sheet">See the third frame for B ${symbol("open")}</a>
      </div>
      <div>
        <div class="eyebrow">Astra &nbsp; / &nbsp; 128 runs per version</div>
        <h2>Where did the savings come from?</h2>
        <p>Astra used the sheet every time it was available. Model calls fell from <strong>505 to 257</strong>. Astra finished in two calls on 127 of 128 runs with the sheet and never with standard tools.</p>
        <p>Each call resends the conversation so far. Fewer calls meant less history to send back to the model.</p>
        ${tokenSavings()}
        <p class="ev-small">In Sentry, compare <code>lab.variant</code> values <code>plain</code> (standard tools) and <code>proof</code> (with sheet).</p>
        <button class="ev-link" data-capture="11">${symbol("picture")} Check Sentry’s totals</button>
      </div>
    </div>
    <section class="ev-section ev-scores">
      <div class="eyebrow">Scored against continuous motion</div>
      <h2>Did the decisions change?</h2>
      <p>Astra made the same 128 correct decisions with each toolset. It chose a beam 96 times and called HOLD 32 times. Sol tried the first 32 scenes once per version and missed one cue with standard tools. One changed decision can’t establish a general accuracy gain.</p>
      <div class="ev-split">${scores("confirm")}${scores("compare")}</div>
      <p class="ev-small">The first three rows count successes. The others show means per run. Only the cue score compares against the best beam. Gap and time refer to the chosen beam, or C for HOLD.</p>
      <button class="ev-link" id="timeMiss">See Astra’s one missed timestamp on G109 ${symbol("open")}</button>
    </section>
    <section class="ev-section ev-split ev-case">
      <div>
        <div class="eyebrow">Sol &nbsp; / &nbsp; G113</div>
        <h2>Would you trust one frame?</h2>
        <p>Sol read the paths and chose B without a preview. It reported 72 mm at 3,251 ms. At that instant the gap really was <strong>71.67 mm</strong>, to H2.</p>
        <p>H1 had already spent <strong>251.47 ms inside B</strong>. The sheet caught both passes. Sol called HOLD. <a href="#oneFrame">One frame rules out all three beams.</a></p>
        <button class="jump" id="outlier">Replay the exposure ${symbol("next")}</button>
      </div>
      <div class="ev-comparison">
        <button data-record="spill"><span>Standard tools</span><strong>B</strong><span>Reported 72 mm</span><small>Trace 10a4179e ${symbol("open")}</small></button>
        <button data-record="hold"><span>With sheet</span><strong>HOLD</strong><span>Reported −48 mm on C</span><small>Trace 0056035f ${symbol("open")}</small></button>
        <div>Continuous minimum <span>B &nbsp;−89.44 mm</span> <span>C &nbsp;−48.45 mm</span></div>
      </div>
    </section>
    <section class="ev-section ev-split ev-case" id="frameCheck" tabindex="-1" aria-labelledby="frameTitle">
      <div>
        <div class="eyebrow">Retrospective &nbsp; / &nbsp; 442 structured answers</div>
        <h2 id="frameTitle">Which answer gets flagged first?</h2>
        <p>Check only the required gap at the reported time. At 1 mm this catches four of five measurement errors. <strong>The only wrong cue</strong> gets through. Astra’s opening 247 mm was free text, outside this count.</p>
        <p id="frameRule">Both G113 answers round correctly at their own instants. Tighten this check and watch the pair. We still judge accuracy within <strong>1 mm of the full minimum</strong>.</p>
        <label for="frameLimit">One-frame tolerance <span id="frameValue"></span></label>
        <input type="range" min="0" max="1" step="0.001" value="1" id="frameLimit" aria-label="One-frame tolerance" aria-describedby="frameRule">
        <div class="sampleList" role="group" id="framePresets" aria-label="Try a one-frame tolerance">
          <button value="0.4">Try 0.4 mm</button>
          <button value="0.327">Catch B</button>
          <button value="1">Reset to 1 mm</button>
        </div>
      </div>
      <figure>
        <div class="of-field" aria-hidden="true">
          <span id="holdVerdict"></span><span id="frameVerdict"></span>
          <div id="frameDots"></div>
        </div>
        <figcaption>
          <div class="of-counts">
            <span>Errors caught <b id="frameHits"></b> / 5</span>
            <span>False alarms <b id="frameFalse"></b> / 437</span>
          </div>
          <p class="ev-small" id="frameNote"></p>
          <div class="of-pair">
            <a href="#reported"><span>Wrong B</span>3,251 ms <b>0.32777 mm</b></a>
            <a href="#hold"><span>Correct HOLD</span>867 ms <b>0.45142 mm</b></a>
          </div>
          <p class="ev-small of-key">Absolute differences at the two reported times. HOLD uses C. Dots run from largest difference to smallest.</p>
        </figcaption>
        <span class="sr" id="frameUpdate" role="status"></span>
      </figure>
      <p class="ev-small of-counter"><button class="ev-link" id="readSol">Read Sol’s explanation ${symbol("open")}</button> It also gives −11 mm for A at 1,281 ms. The actual gap was +470.79 mm. Checking that extra claim would catch this run.</p>
    </section>
    <section class="ev-section ev-split ev-case">
      <div>
        <div class="eyebrow">Exploratory &nbsp; / &nbsp; 442 numeric answers</div>
        <h2>Right time. Which distance?</h2>
        <p>Five reported gaps missed by more than 1 mm across studies with different prompts. In two, Sol got the time right to within 1 ms and reported the rounded distance to the <strong>center</strong>. The brief asked for the gap to the <strong>edge</strong>.</p>
        <p>Both center-distance examples show only a blocking call. They can’t tell us how Sol calculated the numbers.</p>
        <a href="assets/distances.json" download>Check all 442 answers ↓</a>
      </div>
      <div class="ev-radius">
        <div class="switch" id="radii" role="group" aria-label="Distance example"><button value="G108">G108 · Beam C</button><button value="G012">G012 · Beam B</button></div>
        <div id="distance"></div>
        <p id="distanceText" aria-live="polite"></p>
        <button class="ev-link" id="radiusRecord"></button>
      </div>
    </section>
    <section class="ev-section ev-method">
      <div class="eyebrow">Methods and limits</div>
      <h2>What the experiment can tell us</h2>
      <details><summary>Paired estimates, timing and costs</summary>
        <p>The primary measure was mean tokens per run. Astra ran twice with each toolset on 64 new scenes, G100–G163. Sol ran once per toolset on G100–G131 as a separate comparison. The opening scene, G012, appears in neither set.</p>
        <p>First average repetitions within each scene and toolset. The reduction compares the two overall means. The 95% intervals are percentile ranges from 10,000 bootstrap samples of matched scenes, drawn with replacement. They describe this simulated distribution.</p>
        <p>Elapsed time comes from Sentry’s root span. Sessions ran concurrently in randomized order, so provider load matters. Cost estimates apply short-context input, cache read and write, and output rates including reasoning tokens. They exclude compute and telemetry.</p>
      </details>
      <details><summary>What a change in the prompt can do</summary>
        <p>On G012, asking for an explicit measurement with standard tools also recovered 176.59 mm. In six repeats of the original open-ended prompt, five gave estimates or bounds near the calculated minimum. Repeat #5 reported 246 mm. Its recorded input includes a smaller sample of 177.37 mm. <a href="#chatHistory">Compare the final chats</a> with a separate numeric run that started with the same eleven frames.</p>
        <p>On 32 further scenes, two model readers independently looked for explicit estimates in free responses. They found 16 of 32 with standard tools and 25 of 32 with the sheet. All 41 were within 1 mm. They disagreed on six other classifications. Reports without estimates stayed unscored.</p>
        <button class="ev-link" data-record="numeric">Open the numeric revisit ${symbol("open")}</button> &nbsp; · &nbsp; <a href="#repeat">Replay repeat #5 ${symbol("open")}</a>
      </details>
      <details id="precisionCase">
        <summary id="precision">When a crossing rounds to zero</summary>
        <p>We searched 800,000 generated scenes. No model ran on this example.</p>
        <div class="precision-example">
          <div>
            <div class="eyebrow">G164212 &nbsp; / &nbsp; B meets H2</div>
            <div class="precision-switch" role="group" id="precisionChoice" aria-label="Inspect the crossing">
              <button value="sheet">Tool</button>
              <button value="raw">Unrounded</button>
              <button value="minimum">Minimum</button>
            </div>
            <div id="precisionReading" role="status" aria-atomic="true">
              <span id="precisionTime"></span>
              <strong id="precisionGap"></strong>
              <span id="precisionMeaning"></span>
            </div>
          </div>
          <figure>
            <svg id="precisionGraph" role="img" viewBox="0 0 422 235" aria-label="Continuous gap to the beam. The line dips below zero for 0.30124 milliseconds. The sample at 2,897 milliseconds falls just before the crossing ends."></svg>
            <figcaption>Continuous gap in nanometers. The shaded band lasts 0.30124 ms.</figcaption>
          </figure>
        </div>
        <p>A has a negative sample. Picking the widest beam with no negative samples would give B. The continuous check rules out B too. Only C stays clear. Of 2.4 million beams, only this one crossed a mark with no sample below zero.</p>
        <p class="ev-small"><a download href="assets/precision.json">Paths and tool output ↓</a> · Run <code>python -m lab.boundary</code> to check the sign using squared distances.</p>
      </details>
      <details><summary>What about crossings between samples?</summary>
        <p>The sheet searches at 5 ms intervals and refines the nearest neighborhood at 1 ms resolution. Among the first 30,000 beams of the 800,000-scene search, 93 came within 1 mm of tangency. Their sampled and continuous gaps all agreed in sign. A separate constructed example produced a 0.58 ms exposure between samples. The sheet missed it. No model took part in that test.</p>
        <p>A continuous solver can choose the cue directly for this idealized stage. The point model omits body size, optical falloff and pan lag. The replay has no lighting-control output.</p>
      </details>
      <div class="ev-actions">
        <a href="assets/trials.csv" download>408 post-selection runs · CSV ↓</a>
        <a href="assets/statistics.json" download>Estimates and intervals · JSON ↓</a>
        <a href="#evidence">Read the Sentry evidence ${symbol("open")}</a>
      </div>
    </section>`;

  let stage = "confirm", metric = "tokens", sceneID = "G113", points, preview = null;
  function sceneRows(s, id) {
    const rows = PAIRED[s][id];
    const box = document.createElement("div");
    box.className = "ev-rows";
    const timeMiss = s === "confirm" && id === "G109";
    box.innerHTML = `
      <p>${models[s].name} · ${rows.length} runs. Expected cue <strong>${rows[0].expected}</strong>. Figures below are rounded. HOLD uses beam C for both measurements.</p>
      ${timeMiss ? "<p>Standard run 2 reported 1,029.88 ms. The minimum came at 1,026.32 ms. The gap at that later instant still fell within 1 mm of the minimum.</p>" : ""}
      <div class="ev-row-grid">${rows.map(r => `
        <div>
          <h3>${r.variant === "plain" ? "Standard" : "With sheet"} · Run ${r.trial}</h3>
          <dl>
            <dt>Choice</dt><dd>${r.choice}</dd>
            <dt>Reported</dt><dd>${fixed(r.said_mm)} mm · ${fixed(r.said_ms)} ms</dd>
            <dt>Calculated</dt><dd>${fixed(r.minimum)} mm · ${fixed(r.closest_ms)} ms</dd>
            <dt>Tokens</dt><dd>${fixed(r.tokens, 0)}</dd>
            <dt>Elapsed</dt><dd>${fixed(r.seconds, 3)} s</dd>
            <dt>Est. cost</dt><dd>$${fixed(r.usd, 6)}</dd>
          </dl>
          <code aria-label="Trace ID">${r.trace}</code>
        </div>`).join("")}
      </div>
      <details><summary>See all CSV fields for ${id}</summary><pre tabindex="0" aria-label="Trial records"></pre></details>
      <a href="assets/trials.csv" download>Download all 408 runs ↓</a>`;
    box.querySelector("pre").textContent = JSON.stringify(rows, null, 2);
    dialog("Scene " + id, box);
  }
  function selectPoint(index, announce = false) {
    const { id, a, b } = points[index];
    sceneID = id;
    $("pairScene").value = id;
    $("pairMarker").style.left = (100 * (index + 0.5) / points.length) + "%";
    set("pairMarker", id);
    const read = `${format(metric, a, true)} → ${format(metric, b, true)}`;
    const change = 100 * (b / a - 1);
    const sign = change === 0 ? "" : change > 0 ? "+" : "−";
    $("pairReadout").innerHTML = `${read} <b>${sign}${fixed(Math.abs(change), 1)}%</b>`;
    $("pairIndex").value = index;
    const description = `${id}, ${metrics[metric].units} per run. Standard ${format(metric,a,true)}, with sheet ${format(metric,b,true)}.`;
    $("pairIndex").setAttribute("aria-valuetext", description);
    // The slider announces its own value. Only speak changes from the
    // adjacent controls, so a mouse crossing 64 points stays silent.
    if (announce) {
      preview = null;
      set("pairAnnouncement", description);
    }
    $("pairDots").querySelector(".is-selected")?.classList.remove("is-selected");
    $("pairDots").children[index].classList.add("is-selected");
    $("pairPrev").disabled = index === 0;
    $("pairNext").disabled = index === points.length - 1;
    $("trialRows").setAttribute("aria-label", `View ${PAIRED[stage][id].length} runs for ${id}`);
  }

  function chart() {
    preview = null;
    const { runs } = models[stage];
    const trial = RESULTS[stage];
    const fields = trial[metric];
    const n = fields.scenes;
    set("sceneCount", n + (stage === "confirm" ? " new scenes" : " comparison scenes"));
    const summary = stage === "confirm" ?
      `Astra chose the right cue in all ${trial.plain.n + trial.proof.n} runs. How much work did the contact sheet save?` :
      `Sol chose correctly in ${trial.plain.correct} of ${trial.plain.n} scenes with standard tools and ${trial.proof.correct} of ${trial.proof.n} with the sheet. <a href="#exposure">Replay the missed cue</a>.`;
    if ($("studyLead").dataset.stage !== stage) {
      $("studyLead").innerHTML = summary;
      $("studyLead").dataset.stage = stage;
    }
    const mean = (rows, variant) =>
      rows.filter(r => r.variant === variant).reduce((sum, r) => sum + +r[metric], 0) / runs;
    points = Object.entries(PAIRED[stage]).map(([id, rows]) => ({
      id, a: mean(rows, "plain"), b: mean(rows, "proof"),
    })).sort((p, q) => p.a - q.a);

    pressed("pairModels", stage);
    pressed("pairMetric", metric);
    set("pairProtocol", `${n} scenes · ${runs === 1 ? "One run" : "Means of two runs"} per toolset`);
    $("trialCapture").dataset.capture = stage === "confirm" ? "11" : "spill";
    $("trialCapture").innerHTML = symbol("picture") + (stage === "confirm" ? "Sentry dashboard" : "Sol’s missed cue");
    for (const button of $("pairMetric").children) {
      const key = button.value;
      const reduction = fixed(trial[key].reduction, 1) + "%";
      const before = format(key, trial.plain[key]);
      const after = format(key, trial.proof[key]);
      button.querySelector("strong").textContent = "−" + reduction;
      button.querySelector("small").textContent = before + " → " + after;
      button.setAttribute("aria-label",
        `${metrics[key].label} per run, ${reduction} lower. ${before} to ${after}.`);
    }
    set("pairMeanA", format(metric, trial.plain[metric]));
    set("pairMeanB", format(metric, trial.proof[metric]));
    const count = fields.lower === n ? `all ${n}` : `${fields.lower} of ${n}`;
    const outcome = metric === "tokens" ? "Fewer tokens" : metric === "seconds" ? "Faster" : "Lower cost";
    set("pairTitle", `${outcome} in ${count} scenes`);
    set("pairInterval", "95% bootstrap interval · " + fields.reductionCI.map(v => fixed(v, 1) + "%").join("–") + " reduction");

    const max = metrics[metric].top[stage === "confirm" ? 0 : 1];
    const ticks = max === 0.05 ? 5 : max === 7000 ? 7 : 4;
    $("pairBands").innerHTML = Array.from({ length: ticks + 1 }, (_, i) => {
      const value = max * i / ticks;
      const label = metric === "tokens" ? fixed(value, 0) : metric === "usd" ?
        "$" + fixed(value, ticks === 5 ? 2 : 3) : value + " s";
      return `<span style="bottom:${100 * i / ticks}%" data-label="${label}"></span>`;
    }).join("");
    $("pairDots").innerHTML = points.map(({ a, b }) =>
      `<div style="--plain:${100 * a / max}%;--sheet:${100 * b / max}%"><i></i><b></b></div>`,
    ).join("");
    $("pairIndex").max = points.length - 1;
    $("pairIndex").style.setProperty("--count", points.length);
    const order = metric === "tokens" ? "tokens" : metric === "seconds" ? "time" : "cost";
    set("pairSort", `Select a scene · Sorted by ${order} with standard tools`);
    $("pairScene").innerHTML = Object.keys(PAIRED[stage]).sort()
      .map(id => `<option>${id}</option>`).join("");
    $("trialRows").innerHTML = `View ${runs * 2} runs ${symbol("next")}`;
    const selected = points.findIndex(p => p.id === sceneID);
    selectPoint(selected < 0 ? points.findIndex(p => p.id === "G113") : selected);
  }
  choose("pairModels", value => { stage = value; chart(); });
  choose("pairMetric", value => { metric = value; chart(); });
  rangeInput($("pairIndex"), selectPoint);
  // A hover previews one pair. A click, drag or key press commits the choice.
  $("pairIndex").onpointermove = event => {
    if (event.pointerType !== "mouse" || event.buttons || preview === null) return;
    const area = $("pairDots").getBoundingClientRect();
    const position = Math.floor((event.clientX - area.left) / area.width * points.length);
    if (position >= 0 && position < points.length && position !== +$("pairIndex").value)
      selectPoint(position);
  };
  $("pairIndex").onpointerenter = event => {
    if (event.pointerType === "mouse" && !event.buttons) preview = +$("pairIndex").value;
  };
  $("pairIndex").onpointerdown = $("pairIndex").onkeydown = () => { preview = null; };
  $("pairIndex").onpointerleave = () => {
    if (preview !== null && preview < points.length) selectPoint(preview);
    preview = null;
  };
  $("pairScene").onchange = e => selectPoint(points.findIndex(p => p.id === e.target.value), true);
  $("pairPrev").onclick = () => selectPoint(+$("pairIndex").value - 1, true);
  $("pairNext").onclick = () => selectPoint(+$("pairIndex").value + 1, true);
  $("trialRows").onclick = () => sceneRows(stage, sceneID);
  $("timeMiss").onclick = () => sceneRows("confirm", "G109");
  $("outlier").onclick = () => {
    location.hash = "exposure";
  };
  chart();

  // Every mark has a fixed place in descending order of difference at the
  // reported time. Tick n checks tolerance n/1000 mm against the original gaps.
  {
    const input = $("frameLimit"), field = $("frameDots");
    $("readSol").onclick = () => inspect(ARCHIVE.spill.steps.at(-1), ARCHIVE.spill);
    const marks = FRAME.limit.map((tick, i) => {
      const dot = document.createElement("i");
      if (FRAME.miss.includes(i)) dot.className = "of-miss";
      if (i === FRAME.cue) dot.classList.add("of-cue");
      if (i === FRAME.hold) dot.classList.add("of-hold");
      field.appendChild(dot);
      return dot;
    });
    for (const [id, index] of [["frameVerdict", FRAME.cue], ["holdVerdict", FRAME.hold]])
      $(id).style.setProperty("--cue", (index + 0.5) / 34 * 100 + "%");
    let reminder;
    function testFrame(announce = true) {
      const tick = Math.round(+input.value * 1000);
      let hits = 0, alarms = 0;
      FRAME.limit.forEach((firstPass, i) => {
        const caught = firstPass > tick;
        if (marks[i].classList.contains("of-flag") !== caught)
          marks[i].classList.toggle("of-flag", caught);
        if (caught) FRAME.miss.includes(i) ? hits++ : alarms++;
      });
      const caught = FRAME.limit[FRAME.cue] > tick;
      const verdict = caught ? "B flagged" : "B passed";
      const falseAlarm = FRAME.limit[FRAME.hold] > tick;
      const hold = falseAlarm ? "HOLD flagged" : "HOLD passed";
      const value = (+input.value).toFixed(3) + " mm";
      set("frameValue", value);
      set("frameVerdict", verdict);
      set("holdVerdict", hold);
      set("frameHits", hits);
      set("frameFalse", alarms);
      set("frameNote", caught ?
        "Both flagged. Any cutoff that catches B also flags the correct HOLD and at least 24 other valid estimates." :
        falseAlarm ? "The correct HOLD gets flagged for rounding. The wrong B still passes." :
        "Both pass. Can you catch the wrong B without flagging the correct HOLD on the very same scene?");
      $("frameCheck").classList.toggle("of-caught", caught);
      $("frameCheck").classList.toggle("of-alarm", falseAlarm);
      $("framePresets").querySelectorAll("button").forEach(b =>
        b.setAttribute("aria-pressed", +b.value === +input.value));
      input.style.setProperty("--fill", tick/10 + "%");
      input.setAttribute("aria-valuetext", value);
      clearTimeout(reminder);
      if (announce) reminder = setTimeout(() => {
        set("frameUpdate", "G113. " + verdict + ". " + hold + ". " + hits + " of 5 errors caught. " +
          alarms + " of 437 accurate measurements flagged.");
      }, 170);
    }
    rangeInput(input, () => testFrame());
    choose("framePresets", value => { input.value = value; testFrame(); });
    testFrame(false);
  }

  function radius(id) {
    const g12 = id === "G012";
    const ans = g12 ? MARGIN.center.decision :
      PAIRED.compare.G108.find(r => r.variant === "plain");
    const r = g12 ? ARCHIVE.scene.rack.B.radius : 440;
    const gap = g12 ? ARCHIVE.scene.minima.B[0] : +ans.minimum;
    const said = g12 ? ans.minimum_mm : ans.said_mm;
    const t = g12 ? ans.at_ms : ans.said_ms;
    pressed("radii", id);
    $("distance").innerHTML = `
      <div class="ev-ruler" style="--radius:${100 * r / (r + gap)}%"><i></i></div>
      <div class="ev-key"><span>Radius <b>${r} mm</b></span><span>Gap <b>${fixed(gap)} mm</b></span></div>
      <strong>${fixed(r + gap)} mm to center</strong>`;
    set("distanceText", `Sol reported ${said} mm at ${millis(t)}. ${g12 ?
      "The follow-up brief required 0 mm." : "With the sheet, Sol reported 199 mm."}`);
    $("radiusRecord").innerHTML = (g12 ? "Read the G012 trace" : "Compare the two G108 runs") + symbol("open");
    $("radiusRecord").onclick = () => g12 ? inspect(null, MARGIN.center) : sceneRows("compare", "G108");
  }
  // Use unrounded coordinates from the selected numerical stress case.
  // Time spans 0.37 ms within one linear segment. A user can separate
  // changing the precision of the reading from changing the timestamp.
  function setupPrecision() {
    const { scene, contact_sheet: sheet, minima, crossings } = PRECISION,
      light = scene.rack.B,
      [at, printed] = sheet.B.reduce((a, b) => (a[1] <= b[1] ? a : b)),
      [minimum, closest] = minima.B,
      [enter, exit] = crossings.B[0];
    const rawAt = (t) => {
      const y = light.start + ((light.end - light.start) * t) / 4000;
      return Math.min(
        ...scene.tracks.map((path) => {
          const i = Math.floor(t / 500),
            [a, x0, y0] = path[i],
            [b, x1, y1] = path[i + 1],
            q = (t - a) / (b - a);
          return (
            Math.hypot(x0 + q * (x1 - x0) - 2 * t, y0 + q * (y1 - y0) - y) -
            light.radius
          );
        }),
      );
    };
    const x = (t) => 58 + ((t - 2896.68) / 0.37) * 347,
      y = (gap) => 88 - gap * 1e6 * 1.07;
    const path = Array.from({ length: 151 }, (_, i) => {
      const t = 2896.68 + (0.37 * i) / 150;
      return (
        (i === 0 ? "M" : "L") + x(t).toFixed(3) + " " + y(rawAt(t)).toFixed(3)
      );
    }).join(" ");
    $("precisionGraph").innerHTML = `
      <defs>
        <linearGradient id="spillArea" x2="0" y2="1">
          <stop offset="0" stop-color="#ff987c" stop-opacity=".07"/>
          <stop offset="1" stop-color="#ff8c79" stop-opacity=".25"/>
        </linearGradient>
      </defs>
      <rect x="${x(enter)}" y="16" width="${x(exit) - x(enter)}" height="185" fill="#ff9472" opacity=".045"/>
      ${[enter, exit].map((t) => `<line x1="${x(t)}" x2="${x(t)}" y1="16" y2="201" stroke="#ffac9b" opacity=".43" stroke-dasharray="4 4"/>`).join("")}
      <clipPath id="belowRim"><rect x="58" y="88" width="347" height="113"/></clipPath>
      <path d="${path} L405 88 H58Z" clip-path="url(#belowRim)" fill="url(#spillArea)"/>
      ${[50, 0, -50, -100]
        .map(
          (
            n,
          ) => `<path d="M56 ${y(n / 1e6)}H407" stroke="${n ? "#fff1eb25" : "#fff5ea94"}"/>
        <text x="47" y="${y(n / 1e6) + 5}" text-anchor="end">${n > 0 ? "+" : ""}${String(n).replace("-", "−")}</text>`,
        )
        .join("")}
      <path d="${path}" fill="none" stroke="#ffb29c" stroke-width="2.6" stroke-linecap="round"/>
      <text x="58" y="227">2,896.68 ms</text>
      <text x="405" y="227" text-anchor="end">2,897.05 ms</text>
      <text x="${x(closest)}" y="55" text-anchor="middle" id="precisionLabel"></text>
      <g id="precisionDot">
        <circle r="14" fill="currentColor" opacity=".20"/>
        <circle r="7.5" fill="currentColor" stroke="#180f19" stroke-width="2.4"/>
      </g>`;
    // The vertical move removes rounding at a fixed time. Only then
    // can the marker follow the measured curve to its minimum.
    const marker = $("precisionDot");
    let frame,
      position = at,
      rounding = 1;
    function place(t, r) {
      position = t;
      rounding = r;
      const gap = rawAt(t) * (1 - r);
      marker.style.transform = "translate(" + x(t) + "px," + y(gap) + "px)";
    }
    function glideTo(time, rounded) {
      cancelAnimationFrame(frame);
      if (
        reducedMotion.matches ||
        !marker.getClientRects().length ||
        (time === position && rounded === rounding)
      ) {
        place(time, rounded);
        return;
      }
      const origin = position,
        start = rounding;
      const duration = origin === time ? 230 : 480;
      const begin = performance.now();
      function draw(now) {
        const frac = Math.min(1, Math.max(0, (now - begin) / duration));
        const ease = (n) =>
          0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, n)));
        const wait = start > 0 ? 0.24 : 0;
        const travel =
          origin === time
            ? 1
            : ease((frac - wait) / (1 - wait - 0.24 * rounded));
        const vertical =
          origin === time
            ? ease(frac)
            : rounded
              ? ease((frac - 0.76) / 0.24)
              : ease(frac / 0.24);
        if (frac === 1) return place(time, rounded);
        place(
          origin + (time - origin) * travel,
          start + (rounded - start) * vertical,
        );
        frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    }
    function show(key) {
      pressed("precisionChoice", key);
      const fromSheet = key === "sheet",
        isMin = key === "minimum";
      const time = isMin ? closest : at;
      const gap = fromSheet ? printed : isMin ? minimum : rawAt(at);
      set("precisionTime", fixed(time, isMin ? 5 : 0) + " ms");
      set(
        "precisionGap",
        (Object.is(gap, -0) ? "−0.0" : fixed(gap, 9).replace("-", "−")) + " mm",
      );
      set(
        "precisionLabel",
        fromSheet ? "Rounded" : isMin ? "Minimum" : "Before rounding",
      );
      set(
        "precisionMeaning",
        fromSheet
          ? "Negative zero compares equal to zero. Touching the edge is allowed."
          : isMin
            ? "H2’s mark reached about 91 nanometers inside the beam."
            : "At 2,897 ms H2’s mark is about 17 nanometers inside.",
      );
      glideTo(time, fromSheet ? 1 : 0);
      $("precisionDot").style.color = fromSheet ? "#ffd088" : "#ff957f";
    }
    choose("precisionChoice", show);
    show("sheet");
    $("precision").addEventListener("exhibit", () => {
      $("precisionCase").open = true;
      show("sheet");
    });
  }
  setupPrecision();
  choose("radii", radius);
  radius("G108");

  // Each entry points to the original capture. The first group uses the IDs
  // from hosted/manifest.json. Only the CLI captures have terminal transcripts.
  const captures = [
    [2, "Conversation", "Astra chose B and claimed about 247 mm near 1,500 ms. The last model call took 5.52 seconds.", "original", "final"],
    [8, "Waterfall detail", "Three model calls and two tools sit inside the 8.10 s root. Look for rehearse just before the final 5.52 s call.", "original"],
    [7, "Selected rehearsal", "The selected span ends in a052. It took 0.28 ms of wall time to preview a full second of stage motion.", "original", "rehearse"],
    [12, "Requested frames", "Astra asked for 11 frames of every cue from 1,500 to 2,500 ms. The closest pass on B came at 1,388.46 ms.", "original", "rehearse"],
    [13, "First B measurement", "The first value for B was 246.9772 mm. It rounds to the reported 247 mm. The continuous minimum was 176.59 mm.", "original", "rehearse"],
    [9, "Astra’s answer", "Astra chose B correctly. Its claimed minimum, about 247 mm near 1,500 ms, matches the first preview frame. The closest pass happened 111.54 ms earlier.", "original", "final"],
    [5, "Root span", "The root span for the G012 agent encloses every model call and both tools.", "original"],
    [6, "Full waterfall", "In trace c6d30851 the final chat call takes longer than both previous calls combined.", "original"],
    [3, "Input tab", "The tool arguments specify all three beams, 11 frames, and the two endpoints in stage milliseconds.", "original", "rehearse"],
    [4, "Output tab", "The tool returned a clearance array for each beam. At 1,500 ms, B had 246.9772 mm of room.", "original", "rehearse"],
    [10, "Agent and final call", "These two dashboard widgets isolate trace c6d30851. The root took 8.10 seconds and the final chat took 5.52.", "original"],
    [11, "Paired experiment", "Each version ran 128 times. The standard tools (plain) used 505 model calls. With the sheet (proof), Astra made 257. Sentry rounds the displayed token totals."],
    [1, "Dashboard overview", "The top three widgets isolate G012. Below, compare the two versions in Astra’s separate 64-scene experiment."],
    ["discovery", "Original span tree", "The root contains three model calls and two tools. The final model call took 5.52 seconds.", "original"],
    ["preview", "First rehearsal", "Find the lower bound of 1,500 ms and the first value for B in the rehearse span.", "original", "rehearse"],
    ["conversation", "Full conversation", "Follow the question through all three turns. Sentry reports 1,850 tokens and an estimated $0.021552.", "original"],
    ["summary", "List response", "For conversation b85492ee the API returned 2,000 ms for timeSpan and 8,098.565101 ms for generationDuration.", "original"],
    ["final", "Last model call", "The third chat used 975 tokens and took 5.52 seconds. Its parent is the agent span ending in 4e99.", "original", "final"],
    ["again", "Repeat #5", "In repeat #5 the first B sample was 177.3726 mm. The answer still claimed approximately 246 mm.", "repeat", "rehearse"],
    ["revised", "Revised trace", "The revised run used two model calls. Astra requested blocking and contact_sheet together.", "revised"],
    ["sheet", "Sheet response", "Look for B’s third pair, [1388, 176.5886]. The first number is time in ms, the second is clearance in mm.", "revised", "contact_sheet"],
    ["spill", "G113 · Wrong cue", "Sol read the blocking sheet, skipped previews and chose B with a claimed 72 mm gap.", "spill"],
    ["hold", "G113 · HOLD", "Once the sheet returned a negative clearance for every beam, Sol held the cue.", "hold"],
    ["dashboard", "Eight widgets", "The official CLI rendering of the hosted dashboard. Compare G012 with the separate paired study and the new brief."],
    ["tie", "G110 · List", "The list ends with a contact_sheet request. Compare the conversation ID and token count with the next capture.", "tie"],
    ["resolved", "G110 · Answer", "Turn 2 started at 20:05:48.053 UTC. Turn 3 started at 20:05:48.883 and selected A.", "tie", "final"],
    ["late-list", "G012 · Later tie", "The list returned a 41-frame rehearsal request for conversation d33b0223.", "late"],
    ["late-result", "G012 · Actual answer", "The same conversation ends with a fifth call choosing B. Both late calls began in the same second.", "late", "final"],
    ["center", "Sol · 817 mm", "Sol made one blocking call. At 1,388 ms its reported gap matches the rounded distance to the center.", "center"],
    ["limit", "Astra · 113.6 mm", "With a 200 mm brief and standard tools, Astra held the cue and overestimated C’s minimum by 4.12 mm.", "miss"],
    ["new-rule", "G012 · Hosted HOLD", "Match conversation 01b6fbcd to trace dd8df463. This run used 1,430 tokens, two model calls and two tool calls.", "hold200"],
    ["messages", "The same final chat", "Compare the B sample 177.3726 in gen_ai.input.messages with the 246 mm claim in gen_ai.output.messages. Both belong to span bbfcd24d5ba9a67a.", "repeat", "final"],
    ["local-trace", "Local waterfall", "The SDK also streamed the follow-up sessions to Sentry Local. In trace dd8df463 Astra used both tools between two model calls.", "hold200"],
    ["local-hold", "Local answer", "The last chat in the same trace shows eight B samples in the tool result and HOLD in the answer.", "hold200", "final"],
  ].map(([key, title, note, source, part]) => {
    const hosted = typeof key === "number";
    const id = String(key);
    const local = id.startsWith("local-");
    const file = hosted ? "assets/hosted/" + id.padStart(2, "0") + ".png" : "assets/" + id + ".png";
    const kind = hosted ? "Hosted Sentry" : local ? "Sentry Local" : "Sentry CLI";
    const src = source === "hold200" ? MARGIN.hold : ARCHIVE[source] || MARGIN[source];
    const step = part === "final" ? src.steps.at(-1) : part ? src.steps.find(s => s.tool === part) : null;
    return { id, title, note, kind, hosted, local, file, src, step };
  });

  function captureIndex(start, end) {
    return captures.slice(start, end).map(({ id, hosted, title }) =>
      `<button data-${hosted ? "hosted" : "shot"}="${id}" data-capture="${id}">${title} ${symbol("expand")}</button>`,
    ).join("");
  }

  function tieCase(late) {
    const src = late ? MARGIN.late : ARCHIVE.tie;
    const [first, last] = src.steps.filter(step => !step.tool).slice(-2);
    const label = late ? "G012 · Follow-up" : "G110 · Sol comparison";
    const second = late ? "07:20:20" : "20:05:48";
    const turn = late ? 4 : 2;
    const results = late ? ["rehearse", "B · 176.59 mm"] : ["contact_sheet", "A · 10.0 mm"];
    const times = late ? ["082026", "956557"] : ["053319", "883398"];
    const session = src.conversation.conversationId.slice(0, 8);
    return `<div class="ev-tie">
      <h3>${label}</h3>
      <p>Calls began <strong>${fixed(last.offset - first.offset, 3)} ms</strong> apart. Both sort under <code>${second}</code> UTC.</p>
      <div id="${late ? "lateCheck" : "orderChecks"}" class="ev-tie-rows">
        <button><span>List and root</span><code>${session}</code><span>Open records</span>${symbol("next")}</button>
        ${results.map((result, i) => `
          <button><span>Turn ${turn + i}</span><code>${second}<b>.${times[i]}</b></code><span>${result}</span>${symbol("next")}</button>`).join("")}
      </div>
      <div class="ev-actions">
        <button class="ev-link" data-capture="${late ? "late-list" : "tie"}">${symbol("picture")} List response</button>
        <button class="ev-link" data-capture="${late ? "late-result" : "resolved"}">${symbol("picture")} Final answer</button>
      </div>
    </div>`;
  }

  const formulas = [
    ["Round the root duration", 0],
    ["Truncate the root duration", 7],
    ["Truncate the difference in starts", 361],
    ["Round the difference in starts", 572],
    ["Truncate each start, then subtract", 762],
  ];
  const sessions = {
    original: "G012 · Original",
    repeat: "G012 · Repeat #5",
    numeric: "G012 · Numeric revisit",
    revised: "G012 · Contact sheet",
    comparison: "G012 · Sol",
    spill: "G113 · Wrong cue",
    hold: "G113 · HOLD",
    tie: "G110 · Tied starts",
  };

  $("proofs").innerHTML = `
    <div class="ev-clock-layout">
      <section class="card timing" aria-label="Two clocks reconstructed from Sentry">
        <div class="ev-chart-head">
          <div class="eyebrow">G012 · Reconstruction</div>
          <button class="jump" id="runClock">${symbol("play")}<span>Run both clocks</span></button>
        </div>
        <div id="times"></div>
        <div class="ev-clock-actions">
          <output id="realTime" for="wall" aria-live="off"></output>
          <button id="freeze" class="ev-link">Jump to last start</button>
        </div>
        <p id="meaning" role="status"></p>
      </section>
      <aside class="ev-clock-aside">
        <h2>What the list measures</h2>
        <p>In <strong>all 762</strong> serial conversations, <code>timeSpan</code> matched the gap between whole-second <strong>starts</strong>. The <strong>root span</strong> includes the wait for the answer. <a href="#reversal">See a comparison reverse</a> when we switch clocks.</p>
        <button class="ev-clock-image" data-capture="10" aria-label="Enlarge the hosted Sentry dashboard for G012">
          <img loading="lazy" decoding="async" src="assets/hosted/10.png" alt="Sentry dashboard showing 8.10 s for the agent and 5.52 s for the final model call" width="1670" height="372">
        </button>
        <div class="ev-actions">
          <button class="ev-link" data-capture="summary">${symbol("picture")} List response</button>
          <button id="clocks" class="ev-link">${symbol("record")} Raw records</button>
        </div>
      </aside>
    </div>
    <section class="ev-section ev-walk" id="originalTrace" tabindex="-1" aria-label="Hosted Sentry trace for G012">
      <div class="ev-walk-head">
        <div>
          <div class="eyebrow">Hosted Sentry &nbsp; / &nbsp; Trace c6d30851</div>
          <h2>Follow the 247 mm claim</h2>
        </div>
        <div class="ev-actions">
          <a class="ev-link" id="toRecords" href="#sessionArchive">8 sessions ${symbol("down")}</a>
          <a class="ev-link" id="toGallery" href="#captureArchive">34 captures ${symbol("down")}</a>
        </div>
      </div>
      <div class="ev-filmstrip">
        <div id="guideSteps" role="group" aria-label="Follow the G012 trace">
          ${[["Conversation", "Chat"],["Waterfall", "Trace"],["Rehearsal span","Span"],["Tool input","Input"],["Tool result","Result"],["Final answer","Answer"]].map(([title, short],i) =>
            `<button value="${i}" aria-label="${i+1}. ${title}" aria-controls="guideShot guideNote">
              <small>0${i+1}</small><span>${title}</span><b>${short}</b>
            </button>`,
          ).join("")}
        </div>
        <figure>
          <button id="guideShot"><img id="guideImage" loading="lazy" decoding="async" alt=""></button>
          <figcaption>
            <p id="guideNote" aria-live="polite"></p>
            <div class="ev-actions">
              <button class="ev-link" id="guideData">${symbol("record")} Open record</button>
              <button class="ev-link" id="guideExpand">${symbol("expand")} Enlarge</button>
            </div>
          </figcaption>
        </figure>
      </div>
      <p class="ev-small">These are crops of the original hosted interface. The rehearsal covers four seconds of simulated motion. A matching number in the tool result can’t tell us how Astra reasoned.</p>
    </section>
    <section class="ev-section" id="chatHistory" tabindex="-1" aria-labelledby="chatQuestion"></section>
    <section class="ev-section ev-audit">
      <div>
        <div class="eyebrow">Clock audit &nbsp; / &nbsp; 762 sessions</div>
        <h2>Could it just be rounding?</h2>
        <p>We tested five formulas for <code>timeSpan</code> on serial, single-trace conversations across three prototypes. Only truncating <strong>each</strong> start to a whole second before subtracting matched every list value. Two were zero.</p>
        <p>The median gap between root and list was 2.45 seconds. Token counts and estimated costs agreed.</p>
        <p>In all 762 runs, <code>generationDuration</code> matched the sum of the model spans. On G012, three calls added up to 8,098.57 ms. Tools and orchestration brought the root to 8,099.94 ms.</p>
        <a href="assets/clock-audit.json" download>Download all 762 comparisons ↓</a>
      </div>
      <figure>
        <figcaption>Exact matches to the Conversations list</figcaption>
        <div id="hypotheses">${formulas.map(([name, count]) =>
          `<div><span>${name}</span><i><b style="width:${100 * count / 762}%"></b></i><strong>${count} / 762</strong></div>`,
        ).join("")}</div>
      </figure>
    </section>
    <section class="ev-section" id="clockComparison" tabindex="-1" aria-labelledby="clockQuestion"></section>
    <section class="ev-section" id="ordering" tabindex="-1" aria-label="Tied start times">
      <div class="eyebrow">Call order &nbsp; / &nbsp; Conversations API</div>
      <h2>Where did the answer go?</h2>
      <p>The list can show an earlier tool request in <code>lastOutput</code> when two model calls start in the same whole second. On G110 the summary ended at a request for the sheet. The final chat chose A. A separate follow-up on G012 showed the same pattern with a 41-frame request.</p>
      <div class="ev-split">${tieCase(false)}${tieCase(true)}</div>
      <p>In six of the original 762 sessions the last two chats started in the same whole second. Three summaries showed the earlier request. All 756 other summaries agreed with the answer. Rechecking the six ties reproduced all six results.</p>
      <p>For this serial agent, we read the root output and check it against the last chat ordered by precise start. Sentry’s <a href="https://github.com/getsentry/sentry/blob/118ddbaa1857aefd9f9e5b0f42c70a47b938fb8d/src/sentry/ai_monitoring/endpoints/organization_ai_conversations.py#L411-L439" target="_blank" rel="noopener noreferrer">source documents the ordering tradeoff</a>.</p>
      <a href="assets/order-audit.json" download>Download the call order audit ↓</a>
    </section>
    <section class="ev-section ev-split ev-case">
      <div>
        <div class="eyebrow">Follow-up &nbsp; / &nbsp; 24 separate sessions</div>
        <h2>What if the brief asks for 200 mm?</h2>
        <p>On G012, all 12 runs at 0 mm chose B. All 12 at 200 mm held the cue. Each model tried each toolset three times per requirement. Only two gaps missed by over 1 mm, both with standard tools. Sol gave 817 mm for B at 0 mm. At 200 mm Astra gave 113.6 mm for C, which reached 109.48 mm.</p>
        <p>These 24 sessions sit outside the 762. All 24 matched the start-time formula. The G012 example above was their only tie.</p>
        <div class="ev-actions"><a href="#margin">Replay the brief ${symbol("open")}</a><a href="assets/margin.json" download>All 24 traces ↓</a></div>
      </div>
      <div class="ev-new">
        <h3>The same HOLD in two places</h3>
        <p>The SDK sent trace <code>dd8df463</code> to Sentry Local and the hosted project. Match the final chat to conversation <code>01b6fbcd</code>.</p>
        <div class="ev-actions">
          <button class="ev-link" data-capture="local-trace">${symbol("picture")} Local waterfall</button>
          <button class="ev-link" data-capture="new-rule">${symbol("picture")} Hosted answer</button>
        </div>
        <div id="newChecks" class="ev-actions">
          <button class="ev-link" data-record="center">Sol · 817 mm ${symbol("open")}</button>
          <button class="ev-link" data-record="miss">Astra · 113.6 mm ${symbol("open")}</button>
          <button class="ev-link" data-record="hold200">Astra · HOLD ${symbol("open")}</button>
        </div>
      </div>
    </section>
    <section class="ev-section" tabindex="-1" id="sessionArchive">
      <div class="eyebrow">Source records &nbsp; / &nbsp; 8 sessions</div>
      <h2>Read the archived rows</h2>
      <p>Each record includes the root, precise clocks and Conversations summary. These copies work offline. Links to the private Sentry project require owner access.</p>
      <div id="downloads">${Object.entries(sessions).map(([id, title]) =>
        `<button data-record="${id}">${title} <span>${ARCHIVE[id].trace.slice(0,8)} ${symbol("open")}</span></button>`,
      ).join("")}</div>
      <div class="ev-actions"><a href="assets/sessions.json" download>Eight sessions · JSON ↓</a><a href="assets/ghost-light-source.zip" download>Python source and data · ZIP ↓</a></div>
      <p class="ev-small">To check the measurements and timing offline, extract the ZIP and run <code>python -m lab.verify</code> with Python 3.12.</p>
    </section>
    <section class="ev-section ev-archive" id="captureArchive" tabindex="-1">
      <div class="eyebrow">Capture archive &nbsp; / &nbsp; 34 images</div>
      <h2>Original Sentry captures</h2>
      <p>The hosted images are lossless crops. Each Sentry CLI capture includes the original terminal output from xterm.js. Sentry Local recorded the same SDK events during the follow-up. Times use UTC.</p>
      <div class="ev-index">
        <div id="hosted"><h3>Hosted Sentry <span>13</span></h3>${captureIndex(0,13)}</div>
        <div><h3>CLI · Agent runs <span>10</span></h3>${captureIndex(13,23)}</div>
        <div>
          <h3>CLI · Checks <span>09</span></h3>${captureIndex(23,32)}
          <h3>Sentry Local <span>02</span></h3>${captureIndex(32,34)}
        </div>
      </div>
      <a href="assets/hosted/manifest.json" download>Hosted crop coordinates and checksums ↓</a>
    </section>`;

  mountChatHistory($("chatHistory"));
  mountClockComparison($("clockComparison"), sceneRows);

  $("clocks").onclick = () => {
    stopPlayback();
    const { conversation, parent, steps } = ARCHIVE.original;
    const last = spanRow(steps.at(-1));
    const box = document.createElement("div");
    const times = [
      ["Conversations list", "timeSpan", conversation.timeSpan],
      ["Conversations list", "generationDuration", conversation.generationDuration],
      ["Agent root", "span.duration", parent["span.duration"]],
      ["Last model call", "span.duration", last["span.duration"]],
    ];
    box.innerHTML = `
      <p>Trace <code>${parent.trace.slice(0,8)}</code> · Conversation <code>${conversation.conversationId.slice(0,8)}</code>. All four fields use milliseconds.</p>
      <dl class="ev-clock-fields">${times.map(([source, name, value]) =>
        `<div><dt>${source} <code>${name}</code></dt><dd>${fixed(value,2)} ms</dd></div>`,
      ).join("")}</dl>
      <p>These are the list response, precise root clock and final chat row. The list timestamps are whole seconds expressed in milliseconds.</p>
      <pre tabindex="0" aria-label="Original Sentry time fields"></pre>
      <a href="assets/sessions.json" download>Download the eight sessions ↓</a>`;
    box.querySelector("pre").textContent = JSON.stringify({conversation, rootClock: parent, lastChat: last}, null, 2);
    dialog("G012 · Clock records", box);
  };
  for (const [id, src] of [["orderChecks", ARCHIVE.tie], ["lateCheck", MARGIN.late]]) {
    const steps = [null, ...src.steps.filter(s => !s.tool).slice(-2)];
    [...$(id).children].forEach((b, i) => b.onclick = () => inspect(steps[i], src));
  }
  for (const button of document.querySelectorAll("[data-record]")) {
    const key = button.dataset.record;
    const src = key === "hold200" ? MARGIN.hold : ARCHIVE[key] || MARGIN[key];
    button.onclick = () => inspect(null, src);
  }

  function guide(index) {
    const shot = captures[+index];
    pressed("guideSteps", String(index));
    $("guideImage").src = shot.file;
    $("guideImage").alt = shot.title + " in hosted Sentry";
    $("guideShot").setAttribute("aria-label", "Enlarge " + shot.title);
    set("guideNote", shot.note);
    $("guideShot").onclick = $("guideExpand").onclick = () => viewer(shot.id, true);
    const label = !shot.step ? "Read root span" : shot.step.tool ? "Read tool span" : "Read final answer";
    $("guideData").innerHTML = symbol("record") + label;
    $("guideData").onclick = () => inspect(shot.step, shot.src);
  }
  choose("guideSteps", guide);
  guide("1");

  function viewer(id, enlarge = false) {
    window.stopClocks();
    let index = captures.findIndex(c => c.id === id);
    const content = document.createElement("div");
    content.className = "ev-viewer";
    content.innerHTML = `
      <div class="ev-view-head">
        <span id="shotCaption" aria-live="polite"></span>
        <div class="ev-select">${stepper("shot","capture")}</div>
        <button class="ev-link" id="shotZoom">Zoom in</button>
      </div>
      <div id="shotFrame" tabindex="0" role="region" aria-label="Capture, scroll when enlarged">
        <img id="shotImage" alt="">
      </div>
      <p id="shotNote"></p>
      <div id="shotFiles" class="ev-actions"></div>
      <details id="shotRecord"><summary>Read the archived record</summary><pre tabindex="0" aria-label="Archived Sentry record"></pre></details>`;
    dialog(captures[index].title, content);
    const frame = $("shotFrame");
    // A narrow viewport can pan the unmodified image. Open near the evidence
    // named in the caption, or center on the point a reader clicked.
    // Each target has a center in image coordinates and a preferred width
    // that keeps the relevant text legible on a phone. The PNG stays intact.
    const focus = {
      messages: [.66,.75,'min(340%, 1120px)'],
      sheet: [.58, .65, "min(360%, 1080px)"],
      2: [.31, .72, "min(375%, 1400px)"],
      8: [.25, .68, "min(300%, 1200px)"],
      7: [.67, .42, "min(500%, 1600px)"],
      12: [.22, .5, "min(220%, 845px)"],
      13: [.26, .65, "min(200%, 720px)"],
      9: [.77, .56, "min(260%, 900px)"],
    };
    // Keep the same point of evidence in view when the phone turns.
    // A scroll forced by a smaller image is not a new choice of focus.
    let target, previous, revision = 0;
    function centerShot() {
      if (!target || !frame.isConnected || !frame.clientWidth) return;
      const width = matchMedia("(max-width: 650px)").matches && focus[captures[index].id]?.[2];
      frame.style.setProperty("--zoom-width", width || "auto");
      frame.scrollTo({
        left: frame.scrollWidth * target[0] - frame.clientWidth / 2,
        top: frame.scrollHeight * target[1] - frame.clientHeight / 2,
        behavior: "instant",
      });
      previous = [frame.clientWidth, frame.clientHeight, frame.scrollLeft, frame.scrollTop];
    }
    frame.addEventListener("scroll", () => {
      if (!target || !previous) return;
      const [w, h, x, y] = previous;
      if (w !== frame.clientWidth || h !== frame.clientHeight) return;
      if (x !== frame.scrollLeft) target[0] = (frame.scrollLeft + w / 2) / frame.scrollWidth;
      if (y !== frame.scrollTop) target[1] = (frame.scrollTop + h / 2) / frame.scrollHeight;
      previous = [w, h, frame.scrollLeft, frame.scrollTop];
    });
    const resize = new ResizeObserver(centerShot);
    resize.observe(frame);
    $("drawer").addEventListener("close", () => resize.disconnect(), { once: true });
    function zoom(on, at = focus[captures[index].id] || [0,0]) {
      const request = ++revision;
      target = previous = undefined;
      frame.classList.toggle("ev-zoomed", on);
      const label = on ? "Fit image" : "Zoom in";
      set("shotZoom", label);
      $("shotZoom").setAttribute("aria-pressed", String(on));
      if (on) {
        $("shotImage").decode().then(() => {
          if (revision !== request) return;
          target = at.slice(0,2);
          centerShot();
        }).catch(() => {});
      } else frame.scrollTo(0, 0);
    }
    function exhibit(i) {
      index = (i + captures.length) % captures.length;
      const shot = captures[index];
      set("drawerTitle", shot.title);
      $("shotCaption").innerHTML = `<span>${shot.kind}</span><span class="ev-dot"> · </span><b>${index + 1} / ${captures.length}</b>`;
      set("shotNote", shot.note);
      $("shotImage").src = shot.file;
      $("shotImage").alt = shot.kind + " · " + shot.title;
      const secondary = shot.hosted ?
        '<a href="assets/hosted/manifest.json" download>Crop manifest ↓</a>' :
        shot.local ? '<a href="assets/margin.json" download>Follow-up traces ↓</a>' :
          `<a href="assets/${shot.id}.ansi" download>Terminal output ↓</a>`;
      $("shotFiles").innerHTML = `<a href="${shot.file}" target="_blank" rel="noopener">Original PNG ${symbol("open")}</a>${secondary}`;
      const { src, step } = shot;
      $("shotRecord").open = false;
      $("shotRecord").hidden = !src;
      $("shotRecord").querySelector("pre").textContent = src ?
        JSON.stringify(step ? spanRow(step) : { root: src.row, clock: src.parent, conversation: src.conversation }, null, 2) : "";
      if (src) $("shotRecord").querySelector("summary").textContent =
        (step ? "Span " + step.id : "Trace " + src.trace.slice(0,8)) + " · JSON";
      zoom(enlarge && matchMedia("(max-width: 650px)").matches && !!focus[shot.id]);
      $("drawer").scrollTop = 0;
    }
    $("shotPrev").onclick = () => exhibit(index - 1);
    $("shotNext").onclick = () => exhibit(index + 1);
    $("shotZoom").onclick = () => zoom(!frame.classList.contains("ev-zoomed"));
    $("shotImage").onclick = e => {
      // Hit-test the rendered pixels when object-fit adds side gutters.
      const { naturalWidth: w, naturalHeight: h } = e.target;
      if (!w || !h) return;
      const { width, height } = e.target.getBoundingClientRect();
      const scale = Math.min(width/w, height/h);
      zoom(!frame.classList.contains("ev-zoomed"), [
        .5 + (e.offsetX-width/2)/(scale*w), .5 + (e.offsetY-height/2)/(scale*h),
      ]);
    };
    const arrows = event => {
      if (event.altKey || event.metaKey || event.ctrlKey ||
          $("shotRecord").open || (event.target === frame && frame.classList.contains("ev-zoomed"))) return;
      if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        exhibit(index + (event.key === "ArrowLeft" ? -1 : 1));
      }
    };
    $("drawer").addEventListener("keydown", arrows);
    $("drawer").addEventListener("close", () => $("drawer").removeEventListener("keydown", arrows), { once: true });
    exhibit(index);
  }
  for (const b of document.querySelectorAll("[data-capture]"))
    b.onclick = () => viewer(b.dataset.capture, b.id === "chatCapture");

  // The list bar is a reconstruction from the starts observed up to the
  // scrubber. Only its final value was read from the Conversations endpoint.
  const r = ARCHIVE.original,
    start = r.parent["precise.start_ts"] * 1000,
    base = Math.floor(start / 1000) * 1000,
    offset = start - base,
    duration = r.parent["span.duration"],
    last = r.steps.at(-1),
    width = Math.ceil((offset + duration) / 1000) * 1000,
    pct = n => 100 * n / width + "%";
  const tracks = [["List · timeSpan", 0], ["Agent root", offset], ["Final model call", offset + last.offset]];
  $("times").innerHTML = `
    ${tracks.map(([label, pos]) =>
      `<div class="clockRow"><span>${label}</span><div class="ev-rail"><i style="left:${pct(pos)}"></i></div><b></b></div>`,
    ).join("")}
    <div class="ev-clock-track">
      <span class="ev-cursor"></span>
      <input type="range" id="wall" min="0" max="${duration}" step="0.001" aria-label="Elapsed time since agent started in milliseconds">
    </div>
    <div class="ev-utc">
      <span>19:49 UTC</span>
      <div>${Array.from({length:10}, (_, i) => `<span>:${10 + i}</span>`).join("")}</div>
    </div>`;
  $("times").style.setProperty("--start", pct(offset));
  $("times").style.setProperty("--duration", pct(duration));
  const bars = [...$("times").querySelectorAll(".ev-rail")];
  const wall = $("wall");
  let animation = null, phase = -1;
  const messages = [
    "The root starts at 19:49:10.130. Drop the fraction of a second and the list clock starts at 19:49:10.",
    "The blocking tool and the next chat both start in second 11. The list now spans one whole second.",
    "The rehearsal starts in second 12. The list now spans two seconds. The last model call starts 0.382 ms after the rehearsal begins.",
    "The final call starts at 19:49:12.713. The list stops at 19:49:12. The root keeps running while the agent waits for an answer.",
    "The first and last starts were 19:49:10.130 and 19:49:12.713. In whole seconds, 12 − 10 = 2 s.",
  ];
  function at(ms) {
    const list = Math.max(0, ...r.steps.filter(s => s.offset <= ms)
      .map(s => Math.floor((offset + s.offset) / 1000) * 1000));
    const values = [list, ms, Math.max(0, Math.min(ms - last.offset, last.ms))];
    for (const [i, n] of values.entries()) {
      const el = bars[i];
      el.firstElementChild.style.width = pct(n);
      el.nextElementSibling.textContent = fixed(n / 1000) + " s";
    }
    wall.value = ms;
    $("times").style.setProperty("--now", pct(offset + ms));
    set("realTime", "19:49:" + fixed(10 + (offset + ms) / 1000, 3) + " UTC");
    wall.setAttribute("aria-valuetext", `${fixed(ms / 1000)} seconds elapsed. List ${fixed(list / 1000)} seconds. Final call ${fixed(values[2] / 1000)} seconds.`);
    // The rehearsal and the final chat start in the same list second.
    // The first changes the bar, the second changes the explanation.
    const next = ms >= duration - 0.001 ? 4 : ms >= last.offset ? 3 : list / 1000;
    if (next !== phase) {
      set("meaning", messages[next]);
      set("freeze", next === 3 ? "Jump to answer" : "Jump to last start");
      phase = next;
    }
  }
  function stopPlayback() {
    cancelAnimationFrame(animation);
    animation = null;
    $("runClock").innerHTML = symbol("play") + "<span>Run both clocks</span>";
  }
  window.stopClocks = stopPlayback;
  function seekClock(ms) {
    stopPlayback();
    at(Math.min(duration, Math.max(0, ms)));
  }
  rangeInput(wall, seekClock);
  wall.onkeydown = e => {
    if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    seekClock(+wall.value + (["ArrowRight","ArrowUp"].includes(e.key) ? 1 : -1) * (e.shiftKey ? 1000 : 10));
  };
  $("freeze").onclick = () => seekClock(phase === 3 ? duration : last.offset);
  $("runClock").onclick = () => {
    if (animation) return stopPlayback();
    const begin = performance.now(),
      from = +wall.value >= duration - 1 ? 0 : +wall.value;
    function advance(now) {
      const ms = Math.max(0, Math.min(duration, now - begin + from));
      at(ms);
      if (ms < duration) animation = requestAnimationFrame(advance);
      else stopPlayback();
    }
    $("runClock").innerHTML = symbol("pause") + "<span>Pause clocks</span>";
    animation = requestAnimationFrame(advance);
  };
  $("proofs").addEventListener("click", event => {
    if (animation && !event.target.closest("#runClock, #wall")) stopPlayback();
  }, true);
  $("drawer").addEventListener("close", stopPlayback);
  at(duration);
})();
