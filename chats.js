// Compare one final chat against its own recorded tool history.
// The source of the visible numbers is the Sentry input attribute itself.
function mountChatHistory(root) {
  "use strict";
  const records = [
    {
      key: "original",
      title: "Original",
      capture: "9",
      captureLabel: "Original answer · Hosted Sentry",
      trace: ARCHIVE.original.trace,
      lead: "Astra requested eleven frames. The final chat records those readings and the answer in one Sentry span.",
      note: "The first sample rounds to 247 mm. The closest pass happened 111.54 ms earlier.",
    },
    {
      key: "extra",
      title: "Repeat #5",
      capture: "messages",
      captureLabel: "Repeat #5 · Sentry CLI",
      trace: ARCHIVE.repeat.trace,
      lead: "Repeat #5 added one frame at 1,400 ms. Its gap and Astra’s answer appear in the same Sentry span.",
      note: "At 1,400 ms the gap was already 68.63 mm below Astra’s estimate. That rules out a 246 mm minimum. The trace can’t tell us what Astra noticed.",
    },
    {
      key: "numeric",
      title: "Numeric #6",
      trace: PROMPTS.runs.find(
        (r) => r.stage === "replicate" && r.variant === "plain" && r.rep === 6,
      ).trace,
      lead: "The brief required a gap and a time. Astra requested the original 33 readings, then two more previews of B.",
      note: "Preview 3 came within 0.01 mm of the minimum. Astra’s numeric fields match the continuous calculation to two decimal places.",
    },
    {
      key: "sheet",
      title: "Contact sheet",
      capture: "sheet",
      captureLabel: "Sheet response · Sentry CLI",
      trace: ARCHIVE.revised.trace,
      lead: "Astra still had to report a gap and a time. A single contact sheet supplied eight readings per beam.",
      note: "One sheet matched the smallest gap from three previews in Numeric #6. Sampling can still miss a crossing.",
    },
  ];
  const parse = ({ trace, ...rest }) => {
    const row = RECORDED[trace].at(-1);
    const inputs = JSON.parse(row["gen_ai.input.messages"]);
    const output = JSON.parse(row["gen_ai.output.messages"]);
    const decision = JSON.parse(output[0].parts[0].content);
    const seen = inputs.flatMap((m) => m.parts);
    const calls = seen.filter((p) => p.type === "tool_call");
    const run = PROMPTS.runs.find((r) => r.trace === trace);
    const tools = run.steps.filter((s) => s.tool);
    const samples = seen
      .filter((p) => p.type === "tool_call_response" && p.name !== "blocking")
      .map((p, i) => {
        const tool = tools[calls.findIndex((c) => c.id === p.id)];
        if (!tool || tool.tool !== p.name)
          throw new Error("Unmatched call in " + trace);
        const result = JSON.parse(p.content);
        const sheet = p.name === "contact_sheet";
        const pairs = sheet
          ? result.B
          : result.ms.map((ms, j) => [ms, result.clearance_mm.B[j]]);
        const [ms, mm] = pairs.reduce((a, b) => (a[1] <= b[1] ? a : b));
        if (mm !== tool.b[1] || ms !== tool.b[0])
          throw new Error("Reading disagrees with indexed tool result");
        return {
          label: sheet ? "Sheet" : "Preview " + (i + 1),
          ms,
          mm,
          pairs,
          id: p.id,
          tool: tool.id,
          body: result,
        };
      });
    return { ...rest, trace, row, decision, samples, inputs, output };
  };
  const takes = records.map(parse);
  root.innerHTML = `
    <div class="eyebrow">G012 &nbsp; / &nbsp; Sentry chat spans</div>
    <h2 id="chatQuestion">Was one more frame enough?</h2>
    <p class="ch-lead" id="chatLead"></p>
    <div class="ch-switch switch" role="group" aria-label="Final chat to inspect">${takes.map((r) => `<button type="button" value="${r.key}" aria-controls="chatLead chatPanel chatSummary">${r.title}</button>`).join("")}</div>
    <div id="chatPanel" class="ch-panel">
      <div class="ch-input">
        <div class="ch-label">gen_ai.input.messages <span>Lowest B gap</span></div>
        <div id="chatSamples"></div>
      </div>
      <div class="ch-output">
        <div class="ch-label">gen_ai.output.messages <span>Astra · excerpt</span></div>
        <blockquote id="chatOutput"></blockquote>
        <div id="chatFields"></div>
      </div>
    </div>
    <div id="chatSummary" aria-live="polite" aria-atomic="true"></div>
    <div class="ch-next">
      <a href="#sheet">Replay the contact sheet</a>
      <a href="#results">Compare 64 new scenes <span aria-hidden="true">→</span></a>
    </div>
    <div class="ev-actions">
      <button class="ev-link" id="chatRaw" aria-haspopup="dialog">Read this span</button>
      <button class="ev-link" id="chatCapture" data-capture="messages" aria-haspopup="dialog"></button>
      <a href="assets/chat-inputs.json" download>92 chats · JSON ↓</a>
    </div>
    <details class="ch-more">
      <summary>How I checked the recorded histories</summary>
      <p>I matched tool responses to requests by call ID in each final chat. The input panel shows the lowest B gap from each preview or sheet. The full movement plan is in the input too. The output panel quotes Astra’s explanation and shows the numeric fields when the brief required them.</p>
      <p>I rebuilt each history from the question, preceding calls and indexed tool results. All 92 matched byte for byte across 27 Astra traces on G012 and four Sol traces on G108 and G113. Later inputs repeat earlier tool responses. The 76 executions appear 122 times.</p>
      <p>Repeat #5 kept all eleven original frames. All six repeats of the original prompt include the same 1,400 ms sample in their final chat input. Only #5 ended after just one preview. The third and fourth B readings on the contact sheet match the lowest samples in previews 3 and 2 of Numeric #6.</p>
      <p>My loop builds separate histories for Sentry and the API. When a reply requests several tools, Sentry’s history groups the requests before the results. The API history pairs each call with its result. The comparison verifies what Sentry indexed. It can’t establish provider receipt or what the model noticed.</p>
      <a href="assets/g012.json" download>Compare all 27 G012 runs ↓</a>
    </details>`;
  const find = (key) => root.querySelector("#" + key);
  const buttons = [...root.querySelectorAll(".ch-switch button")];
  const writing = (parent, tag, line) => {
    const el = document.createElement(tag);
    el.textContent = line;
    parent.append(el);
    return el;
  };
  function inspectChat(r) {
    const view = document.createElement("div");
    view.className = "recordInfo ch-record";
    writing(view, "p", "Trace " + r.trace);
    writing(
      view,
      "p",
      "Final chat " +
        r.row.id +
        " · Call IDs match the assistant’s request to the tool response. The tool execution has its own span ID.",
    );
    const section = (name, obj, open = false) => {
      const node = document.createElement("details");
      node.open = open;
      writing(node, "summary", name);
      writing(
        node,
        "pre",
        typeof obj === "string" ? obj : JSON.stringify(obj, null, 2),
      ).tabIndex = 0;
      view.append(node);
    };
    section("Decoded answer", r.decision, true);
    for (const entry of r.samples) {
      section(
        entry.label + " · " + entry.ms + " ms at its lowest B sample",
        { call_id: entry.id, tool_span: entry.tool, B: entry.pairs },
        r.key === "extra",
      );
    }
    section(
      "Recorded system instructions",
      r.row["gen_ai.system_instructions"],
    );
    section(
      "Decoded input history",
      r.inputs.map((m) => ({
        ...m,
        parts: m.parts.map((p) =>
          p.type === "tool_call_response"
            ? { ...p, content: JSON.parse(p.content) }
            : p,
        ),
      })),
    );
    section("Sentry row with original strings", r.row);
    dialog(r.title + " · Final chat", view);
  }
  function showTake(r) {
    buttons.forEach((b) =>
      b.setAttribute("aria-pressed", String(b.value === r.key)),
    );
    find("chatLead").textContent = r.lead;
    find("chatPanel").dataset.take = r.key;
    const left = find("chatSamples");
    left.replaceChildren();
    for (const { label, pairs, ms, mm } of r.samples) {
      const row = writing(left, "div", "");
      const tag = writing(row, "span", label);
      writing(tag, "small", pairs.length + " frames");
      const value = writing(row, "strong", mm.toFixed(4) + " mm");
      writing(value, "small", "at " + ms.toLocaleString("en-US") + " ms");
    }
    const quote = find("chatOutput");
    const claim =
      r.key === "extra" ? "246 mm" : r.key === "original" ? "247 mm" : null;
    // Keep the exact opening passage about B. The inspector opens on the
    // complete answer, including the subsequent comparison with beam A.
    const excerpt = r.decision.why.split(
      r.key === "extra" ? " A exposes" : " Wider cue",
    )[0];
    quote.textContent = "";
    if (claim && excerpt.includes(claim)) {
      const a = excerpt.indexOf(claim);
      quote.append("“" + excerpt.slice(0, a));
      writing(quote, "mark", claim);
      quote.append(excerpt.slice(a + claim.length) + "”");
    } else quote.textContent = "“" + excerpt + "”";
    const fields = find("chatFields");
    fields.textContent = "";
    if (r.decision.minimum_mm !== undefined) {
      writing(fields, "strong", r.decision.minimum_mm + " mm");
      writing(
        fields,
        "span",
        " at " + r.decision.at_ms.toLocaleString("en-US") + " ms",
      );
    }
    find("chatSummary").textContent = r.note;
    find("chatRaw").textContent = "Full answer · span " + r.row.id;
    find("chatRaw").onclick = () => inspectChat(r);
    // Numeric #6 has a full chat record, but no separate capture.
    const capture = find("chatCapture");
    capture.hidden = !r.capture;
    capture.dataset.capture = r.capture || "";
    capture.textContent = r.captureLabel || "";
  }
  buttons.forEach((button, i) => (button.onclick = () => showTake(takes[i])));
  root.addEventListener("exhibit", () => showTake(takes[1]));
  showTake(takes[1]);
}
