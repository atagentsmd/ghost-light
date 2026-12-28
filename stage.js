// All positions in millimetres. Only ground anchors enter the clearance check.
const Stage = (() => {
  let scene = ARCHIVE.scene;
  const pos = (track, t) => {
    let j = Math.max(0, Math.min(7, Math.floor(t / 500))),
      a = track[j],
      b = track[j + 1];
    return [1, 2].map((k) => a[k] + ((b[k] - a[k]) * (t - a[0])) / 500);
  };
  function measure(t, key) {
    let light = scene.rack[key],
      c = [2 * t, light.start + ((light.end - light.start) * t) / 4000];
    let points = scene.tracks.map((tr) => pos(tr, t)),
      rr = light.radius;
    let gaps = points.map(([u, v]) => Math.hypot(c[0] - u, c[1] - v) - rr);
    return {
      c,
      points,
      rr,
      gap: Math.min(...gaps),
      near: gaps[0] <= gaps[1] ? 0 : 1,
    };
  }

  const canvas = document.querySelector("#stage"),
    ctx = canvas.getContext("2d");
  function line(s, a, b, col, width = 1) {
    s.beginPath();
    s.strokeStyle = col;
    s.lineWidth = width;
    s.moveTo(...a);
    s.lineTo(...b);
    s.stroke();
  }
  const tau = 2 * Math.PI;
  function ellipse(s, cx, cy, rx, ry, color, stroke, width = 1) {
    s.beginPath();
    s.ellipse(cx, cy, rx, ry, 0, 0, tau);
    if (color) {
      s.fillStyle = color;
      s.fill();
    }
    if (stroke) {
      s.strokeStyle = stroke;
      s.lineWidth = width;
      s.stroke();
    }
  }
  let studio,
    plan = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function film(c, w, h, t, key, opts) {
    if (studio === undefined) {
      try {
        studio = createTheatre();
      } catch (e) {
        console.warn(e);
        studio = null;
      }
    }
    return studio && studio(c, w, h, t, key, measure(t, key), measure, opts);
  }
  function draw(t, key, buffer = 0) {
    const box = canvas.parentElement.getBoundingClientRect();
    // Match the CSS aspect ratio. Keep live playback inexpensive on software GL.
    const w = Math.round(
        Math.min(
          1800,
          Math.max(640, (box.width || 900) * Math.min(2, devicePixelRatio)),
        ),
      ),
      h = Math.round((w * (box.height || 420)) / (box.width || 900));
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w;
      canvas.height = h;
    }
    if (!plan && !buffer) {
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
          : 0.73 - 0.53 * start - 0.68 * exit,
        angle = spill
          ? 0.296 +
            0.056 * ease(0, 1150) -
            0.063 * ease(1450, 2650) +
            0.022 * ease(2910, 3770)
          : 0.57 - 0.26 * start - 0.29 * exit,
        aim = spill
          ? [
              3.79 - 0.22 * ease(255, 1810) + 0.49 * ease(2390, 3910),
              0.877,
              0.1,
            ]
          : [
              3.71 + 0.00094 * (t - 1500) - 1.275 * exit,
              0.882 - 0.1 * exit,
              0.24 * exit,
            ];
      if (
        film(ctx, w, h, t, key, {
          width: Math.max(
            6.65 +
              (spill
                ? 4.37 - 2.3 * ease(0, 1280) + 1.99 * ease(1500, 3900)
                : 2.46 * exit + 0.51 * start),
            (4.23 * w) / h,
          ),
          aim,
          yaw,
          angle,
        })
      ) {
        const shade = ctx.createLinearGradient(0, 0, 0, canvas.height);
        for (const [p, c] of [
          [0, "#0b08178c"],
          [0.24, "#09081600"],
          [0.72, "#09081600"],
          [1, "#080717ed"],
        ])
          shade.addColorStop(p, c);
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        return measure(t, key);
      }
      document.querySelector("#view").dataset.lost = "1";
      plan = true;
    }

    // Compose in CSS pixels, preserving equal scale on both axes. Keep the
    // ruler, the two marks and the light away from the instrument overlays.
    const s = ctx,
      m = measure(t, key),
      W = box.width || 900,
      H = box.height || 420;
    s.resetTransform();
    s.scale(w / W, h / H);
    const compact = W < 510,
      top = compact ? 48 : 59,
      bottom = H - (compact ? 55 : 74),
      space = Math.max(95, bottom - top),
      pitch = Math.min((space - 16) / 2430, (W - 56) / 4080),
      x = (a) => W / 2 + (a - m.c[0]) * pitch,
      y = (b) => (top + bottom) / 2 + (b - 0.2 * m.c[1]) * pitch,
      cx = x(m.c[0]),
      cy = y(m.c[1]),
      r = m.rr * pitch,
      colour = m.gap < 0 ? "#ff9389" : m.gap < buffer ? "#b1e3ff" : "#ffdb99";
    const sky = s.createRadialGradient(cx, cy, 0, cx, cy, W * 0.64);
    sky.addColorStop(0, "#282337");
    sky.addColorStop(1, "#100e19");
    s.fillStyle = sky;
    s.fillRect(0, 0, W, H);
    for (let i = -24; i <= 56; i++) {
      const ink = i % 4 ? "#aa9bd414" : "#ad9ad62b";
      line(s, [x(250 * i), 0], [x(250 * i), H], ink);
      line(s, [0, y(250 * i)], [W, y(250 * i)], ink);
    }
    // Half-second knots in the archived blocking. Time always increases
    // to the right for the soloist. Hidden dancers run the other way.
    for (const [actor, path] of scene.tracks.entries()) {
      s.beginPath();
      for (const [, u, v] of path) s.lineTo(x(u), y(v));
      s.lineWidth = 1.35;
      s.strokeStyle = actor ? "#90c8e483" : "#bba5e481";
      s.stroke();
      for (const [, u, v] of path)
        ellipse(s, x(u), y(v), 2, 2, actor ? "#8dbcd9" : "#ae9bd7");
    }
    const glow = s.createRadialGradient(cx, cy, 0, cx, cy, r * 1.42);
    glow.addColorStop(0, "#ffaa4fba");
    glow.addColorStop(0.7, "#f0974663");
    glow.addColorStop(0.707, "#ffba622e");
    glow.addColorStop(1, "#ffba6200");
    ellipse(s, cx, cy, r * 1.42, r * 1.42, glow);
    if (buffer) {
      const outer = r + buffer * pitch;
      s.beginPath();
      s.arc(cx, cy, outer, 0, tau);
      s.arc(cx, cy, r, 0, tau, true);
      s.fillStyle = "#83caff38";
      s.fill("evenodd");
      s.setLineDash([4, 4]);
      ellipse(s, cx, cy, outer, outer, null, "#a4ddff", 1.75);
      s.setLineDash([]);
    }
    ellipse(s, cx, cy, r, r, null, "#ffd68e", 1.6);
    // Separate centre of beam and soloist. Their y coordinates differ.
    if (Math.abs(cy - y(0)) > 10) {
      line(s, [cx - 3.5, cy], [cx + 3.5, cy], "#ffdfa8dc", 1.25);
      line(s, [cx, cy - 3.5], [cx, cy + 3.5], "#ffdfa8dc", 1.25);
    }
    ellipse(s, cx, y(0), 6, 6, "#ffbe64", "#fff6dd", 1.8);
    for (const [j, [u, v]] of m.points.entries()) {
      const X = x(u),
        Y = y(v),
        active = j === m.near,
        edge = X < 11 || X > W - 11;
      const angle = Math.atan2(Y - cy, X - cx),
        dx = Math.cos(angle),
        dy = Math.sin(angle);
      if (active) {
        const point = [cx + r * dx, cy + r * dy];
        line(s, point, [X, Y], "#100d1b", 4.6);
        line(s, point, [X, Y], colour, 2.45);
        line(
          s,
          [point[0] + 4 * dy, point[1] - 4 * dx],
          [point[0] - 4 * dy, point[1] + 4 * dx],
          colour,
          2.1,
        );
      }
      const p = Math.min(W - 11, Math.max(11, X));
      if (edge) {
        // Out-of-frame markers are arrows. Never clamp a measured point
        // to the border and draw it as if it occupied that location.
        s.beginPath();
        s.moveTo(p + (X < 0 ? -5 : 5), Y);
        s.lineTo(p + (X < 0 ? 4 : -4), Y - 5);
        s.lineTo(p + (X < 0 ? 4 : -4), Y + 5);
        s.closePath();
        s.fillStyle = j ? "#9cd9f9" : "#d4bbff";
        s.fill();
      } else {
        s.save();
        s.translate(X, Y);
        s.rotate(Math.PI / 4);
        s.fillStyle =
          m.gap < 0 && active ? "#ff8a86" : j ? "#9cd9f9" : "#c7a7ff";
        s.strokeStyle = "#fff3ff";
        s.lineWidth = 1.6;
        s.beginPath();
        s.rect(-4.2, -4.2, 8.4, 8.4);
        s.fill();
        s.stroke();
        s.restore();
        ellipse(s, X, Y, 1.8, 1.8, "#2a1b45");
      }
      const right = p + 42 > W || (p < cx - 6 && p > 42);
      s.textBaseline = "middle";
      s.textAlign = right ? "right" : "left";
      s.font = "500 " + (compact ? 11 : 13) + "px Plex";
      s.lineJoin = "round";
      s.strokeStyle = "#151125";
      s.lineWidth = 4;
      s.fillStyle = "#efe6ff";
      const label = "H" + (j + 1),
        tx = p + (right ? -11 : 11);
      s.strokeText(label, tx, Y);
      s.fillText(label, tx, Y);
    }
    const vignette = s.createLinearGradient(0, 0, 0, H);
    for (const [v, col] of [
      [0, "#0e0c18f7"],
      [(top - 2) / H, "#100e1900"],
      [bottom / H, "#100e1900"],
      [1, "#0e0c18fc"],
    ])
      vignette.addColorStop(v, col);
    s.fillStyle = vignette;
    s.fillRect(0, 0, W, H);
    if (!compact) {
      const z = 25,
        base = top + 25;
      s.textAlign = "left";
      s.textBaseline = "alphabetic";
      s.font = "11px Plex";
      s.fillStyle = "#c7c0d3";
      s.fillText("250 mm", z, base - 9);
      for (const i of [0, 250 * pitch])
        line(s, [z + i, base - 3], [z + i, base + 3], "#c7c0d3", 1);
      line(s, [z, base], [z + pitch * 250, base], "#c7c0d3", 1);
    }
    return m;
  }
  return {
    get plan() {
      return plan;
    },
    measure,
    film,
    draw,
    setPlan(v) {
      plan = v;
    },
    setScene(c) {
      scene = c;
    },
  };
})();
