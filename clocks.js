// Three measurements of the same trials. TIMING stores the list value in
// milliseconds and precise starts in seconds. The CSV has root time in seconds.
function mountClockComparison(container, sceneRows) {
  "use strict";
  const labels = ["List", "Exact starts", "Agent root"];
  const variants = ["plain", "proof"];
  const average = (values) =>
    values.reduce((sum, n) => sum + n, 0) / values.length;
  function readings(row) {
    const [ms, starts] = TIMING[row.trace];
    return [ms / 1000, Math.max(...starts) - Math.min(...starts), +row.seconds];
  }
  // Rows are clocks, columns are toolsets. Average repetitions within a
  // scene before averaging scenes. Never average per-run percentages.
  function pair(rows) {
    const arms = variants.map((variant) =>
      rows.filter((r) => r.variant === variant).map(readings),
    );
    return labels.map((_, i) =>
      arms.map((runs) => average(runs.map((run) => run[i]))),
    );
  }
  const trials = Object.values(PAIRED.confirm);
  const confirm = trials.map(pair);
  const astra = labels.map((_, i) =>
    variants.map((_, j) => average(confirm.map((scene) => scene[i][j]))),
  );
  const byScene = Object.fromEntries(
    Object.entries(PAIRED.compare).map(([id, rows]) => [id, pair(rows)]),
  );
  const sol = Object.values(byScene);
  const reversed = sol.filter(
    ([[a, b], , [x, y]]) => (b - a) * (y - x) < 0,
  ).length;
  const tied = sol.filter(([[a, b]]) => a === b).length;
  const { G108: g108, G113: g113 } = byScene;
  const seconds = (n) => fixed(n) + " s";
  const change = ([a, b]) => 100 * (b / a - 1);
  const points = change(astra[2]) - change(astra[0]);
  const cases = {
    astra: {
      data: astra,
      name: "Astra",
      label: trials.flat().length + " runs",
      story: `Astra finished <strong>${seconds(astra[2][0] - astra[2][1])} sooner</strong> on average with the sheet. The list overstates the drop by <strong>${fixed(points, 1)} percentage points</strong>. Even exact starts leave out the last call’s runtime.`,
    },
    sol: {
      data: g108,
      name: "Sol · G108",
      scene: "G108",
      label: "Reversal",
      story: `The list shows <strong>${seconds(g108[0][1] - g108[0][0])} longer</strong> with the sheet. Sol finished <strong>${seconds(g108[2][0] - g108[2][1])} sooner</strong>. After the last start, the wait fell from ${seconds(g108[2][0] - g108[1][0])} to ${seconds(g108[2][1] - g108[1][1])}.`,
    },
    tie: {
      data: g113,
      name: "Sol · G113",
      scene: "G113",
      label: "Tie",
      story: `The list gives <strong>${seconds(g113[0][0])} for both</strong> runs. With exact starts the sheet looks slower. The actual wait nearly halved, from <strong>${seconds(g113[2][0])} to ${seconds(g113[2][1])}</strong>.`,
    },
  };

  container.innerHTML = `
    <div class="ev-clock-test">
      <div class="ct-intro">
        <div class="eyebrow">Paired trials &nbsp; / &nbsp; Timing</div>
        <h2 id="clockQuestion">How much time did the contact sheet save?</h2>
        <div class="switch" role="group" aria-label="Timing examples">
          ${Object.entries(cases)
            .map(
              ([key, c]) => `
            <button value="${key}" aria-controls="clockEffect clockStory">${c.name}<small>${c.label}</small></button>
          `,
            )
            .join("")}
        </div>
      </div>
      <figure class="card" id="clockEffect">
        <div class="ev-key" aria-hidden="true"><span>Standard tools</span><span>With sheet</span></div>
        <div class="ct-axis" aria-hidden="true">
          ${[0, 2, 4, 6, 8].map((t) => `<i style="bottom:${t * 12.5}%" data-tick="${t} s"></i>`).join("")}
          <svg viewBox="0 0 6 8" preserveAspectRatio="none">
            <path vector-effect="non-scaling-stroke"></path>
            <path vector-effect="non-scaling-stroke"></path>
          </svg>
          ${labels
            .map((_, i) =>
              variants
                .map(
                  (variant) =>
                    `<span class="ct-mark ct-${variant}" style="left:${((2 * i + 1) * 100) / 6}%"><b></b></span>`,
                )
                .join(""),
            )
            .join("")}
        </div>
        <div class="ct-values" aria-hidden="true">${labels
          .map(
            (label) =>
              `<div><span>${label}</span><strong></strong><small></small></div>`,
          )
          .join("")}</div>
        <div class="sr"><table>
          <caption></caption>
          <thead><tr><th scope="col">Clock</th><th scope="col">Standard tools</th><th scope="col">With sheet</th><th scope="col">Change with sheet</th></tr></thead>
          <tbody></tbody>
        </table></div>
      </figure>
      <div class="ct-reading">
        <p id="clockStory" aria-live="polite" aria-atomic="true"></p>
        <p class="ev-small"></p>
        <div class="ev-actions">
          <a href="assets/trials.csv" download aria-label="Download all trial rows as CSV">Trial rows ↓</a>
          <button class="ev-link" aria-haspopup="dialog"><span></span>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 16 12-12M6 4h10v10"/></svg>
          </button>
          <a href="assets/clock-audit.json" download aria-label="Download clock data as JSON">Clock data ↓</a>
        </div>
      </div>
    </div>`;
  const find = (q) => container.querySelector(q);
  const buttons = container.querySelectorAll(".ct-intro button");
  const paths = container.querySelectorAll(".ct-axis path");
  const marks = container.querySelectorAll(".ct-mark");
  const cells = find(".ct-values").children;
  // Fixed scale from zero to eight seconds across all three examples.
  function select(key) {
    for (const button of buttons)
      button.setAttribute("aria-pressed", button.value === key);
    const { data, scene, story } = cases[key];
    paths.forEach((path, j) =>
      path.setAttribute(
        "d",
        "M" + data.map((row, i) => `${2 * i + 1} ${8 - row[j]}`).join(" L"),
      ),
    );
    find("caption").textContent = scene
      ? `Sol, one run per toolset on ${scene}`
      : `Astra, mean duration per run across ${confirm.length} scenes`;
    find("tbody").innerHTML = data
      .map(([a, b], i) => {
        const percent =
          a === b
            ? "0%"
            : (b < a ? "−" : "+") + fixed(Math.abs(change([a, b]))) + "%";
        const delta =
          a === b
            ? "No change"
            : seconds(Math.abs(b - a)) + (b < a ? " less" : " more");
        [a, b].forEach((n, j) => {
          const mark = marks[2 * i + j];
          mark.style.bottom = n * 12.5 + "%";
          mark.classList.toggle("ct-below", n < (j ? a : b));
          mark.classList.toggle("ct-tie", a === b);
          mark.firstElementChild.textContent = seconds(n);
        });
        const cell = cells[i];
        cell.classList.toggle("ct-longer", b > a);
        cell.classList.toggle("ct-tie", a === b);
        cell.querySelector("strong").textContent = percent;
        cell.querySelector("small").textContent = delta;
        return `<tr><th scope="row">${labels[i]}</th><td>${seconds(a)}</td><td>${seconds(b)}</td><td>${percent}, ${delta}</td></tr>`;
      })
      .join("");
    find("#clockStory").innerHTML = story;
    const context = scene
      ? `The list reversed ${reversed} of ${sol.length} Sol comparisons and tied ${tied}.`
      : `Two runs per toolset on each of ${confirm.length} new scenes.`;
    find(".ev-small").textContent = context + " Changes use unrounded times.";
    find("a").hidden = !!scene;
    const records = find(".ev-link");
    records.hidden = !scene;
    if (scene) {
      records.querySelector("span").textContent =
        "View both " + scene + " runs";
      records.onclick = () => sceneRows("compare", scene);
    }
  }
  for (const button of buttons) button.onclick = () => select(button.value);
  container.addEventListener("exhibit", ({ detail }) =>
    select(detail === "reversal" ? "sol" : "astra"),
  );
  select("astra");
}
