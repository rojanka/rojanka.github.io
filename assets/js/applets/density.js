// A density above its distribution function. The area under f up to t is the
// height of F at t, and the slope of F at t is the height of f. The constant c
// must make the total area 1, or make F continuous if F is the given function.

import { plot } from "../plot.js";

// MathML for the formulas.
const math = (...parts) => `<math>${parts.join("")}</math>`;
const v = name => `<mi>${name}</mi>`;
const n = value => `<mn>${value}</mn>`;
const o = sign => `<mo>${sign}</mo>`;
const sq = base => `<msup>${base}${n(2)}</msup>`;
const cube = base => `<msup>${base}${n(3)}</msup>`;
const group = (...parts) => `<mrow>${o("(")}${parts.join("")}${o(")")}</mrow>`;
const over = (a, b) => `<mfrac><mrow>${a}</mrow><mrow>${b}</mrow></mfrac>`;
const between = (lo, hi, strict = false) => `${n(lo)}${o(strict ? "&lt;" : "≤")}${v("t")}${o("≤")}${hi === "π" ? v(hi) : n(hi)}`;
const integral = (lo, hi) => `<msubsup>${o("∫")}<mrow>${lo}</mrow><mrow>${hi}</mrow></msubsup>${v("f")}${group(v("x"))}<mspace width=".15em"/><mi>d</mi>${v("x")}`;
const infinity = n("∞"), minusInfinity = `${o("−")}${infinity}`;
const t_ = v("t"), c_ = v("c");

// Every piece has the density f(t, c) on [lo, hi] and an antiderivative g(t, c).
// The density is 0 elsewhere. `c` lists the smallest and largest value of the
// slider, its step, and the starting value; `solution` is the right constant.
// With `parts`, c is a multiple of 1/parts and is written as a fraction.
// If F is given, `start` is F(t) at the left endpoint, so that F has a jump there
// for a wrong c. Then c shifts F and does not enter the density.
const examples = [
  {
    given: "f", option: "c(t − 1)(2 − t)", view: [0.5, 2.5], c: [0, 9, 0.25, 4], solution: 6,
    pieces: [{ lo: 1, hi: 2, f: (t, c) => c * (t - 1) * (2 - t), g: (t, c) => c * (-(t ** 3) / 3 + 1.5 * t * t - 2 * t) }],
    cases: [[c_ + group(t_, o("−"), n(1)) + group(n(2), o("−"), t_), between(1, 2)]],
  },
  {
    given: "f", option: "ct²", view: [-0.5, 3.5], c: [0, 12 / 72, 1 / 72, 5 / 72], parts: 72, solution: 1 / 9,
    pieces: [{ lo: 0, hi: 3, f: (t, c) => c * t * t, g: (t, c) => (c * t ** 3) / 3 }],
    cases: [[c_ + sq(t_), between(0, 3)]],
  },
  {
    given: "f", option: "c − (t − 1)²", view: [-0.5, 1.5], c: [1, 44 / 24, 1 / 24, 27 / 24], parts: 24, solution: 4 / 3,
    pieces: [{ lo: 0, hi: 1, f: (t, c) => c - (t - 1) ** 2, g: (t, c) => c * t - (t - 1) ** 3 / 3 }],
    cases: [[c_ + o("−") + sq(group(t_, o("−"), n(1))), between(0, 1)]],
  },
  {
    given: "f", option: "t²/12 + c", view: [-1.5, 2.5], c: [0, 0.4, 0.01, 0.15], solution: 0.25,
    pieces: [{ lo: -1, hi: 2, f: (t, c) => (t * t) / 12 + c, g: (t, c) => t ** 3 / 36 + c * t }],
    cases: [[over(sq(t_), n(12)) + o("+") + c_, between("−1", 2)]],
  },
  {
    given: "f", option: "1;  1 − ct", view: [-0.8, 1.5], c: [0, 1, 0.05, 0.3], solution: 0.6,
    pieces: [
      { lo: -0.3, hi: 0, f: () => 1, g: t => t },
      { lo: 0, hi: 1, f: (t, c) => 1 - c * t, g: (t, c) => t - (c * t * t) / 2 },
    ],
    cases: [[n(1), between("−0.3", 0)], [n(1) + o("−") + c_ + t_, between(0, 1, true)]],
  },
  {
    given: "f", option: "c;  ct", view: [-1.5, 2.5], c: [0, 0.6, 0.02, 0.24], solution: 0.4,
    pieces: [
      { lo: -1, hi: 0, f: (t, c) => c, g: (t, c) => c * t },
      { lo: 1, hi: 2, f: (t, c) => c * t, g: (t, c) => (c * t * t) / 2 },
    ],
    cases: [[c_, between("−1", 0)], [c_ + t_, between(1, 2)]],
  },
  {
    given: "F", option: "t² − 2t + c", view: [0.5, 2.5], c: [0.6, 1.4, 0.02, 1.2], solution: 1,
    pieces: [{ lo: 1, hi: 2, f: t => 2 * t - 2, g: t => t * t - 2 * t }],
    start: c => c - 1,
    cases: [[sq(t_) + o("−") + n(2) + t_ + o("+") + c_, between(1, 2)]],
  },
  {
    given: "F", option: "−2t³ + 9t² − 12t + c", view: [0.5, 2.5], c: [4.6, 5.4, 0.02, 4.8], solution: 5,
    pieces: [{ lo: 1, hi: 2, f: t => -6 * t * t + 18 * t - 12, g: t => -2 * t ** 3 + 9 * t * t - 12 * t }],
    start: c => c - 5,
    cases: [[o("−") + n(2) + cube(t_) + o("+") + n(9) + sq(t_) + o("−") + n(12) + t_ + o("+") + c_, between(1, 2)]],
  },
  {
    given: "F", option: "(t + c − cos t)/(2 + π)", view: [-0.6, 3.8], c: [-1, 3, 0.1, 2], solution: 1,
    pieces: [{ lo: 0, hi: Math.PI, f: t => (1 + Math.sin(t)) / (2 + Math.PI), g: t => (t - Math.cos(t)) / (2 + Math.PI) }],
    start: c => (c - 1) / (2 + Math.PI),
    cases: [[over(t_ + o("+") + c_ + o("−") + v("cos") + o("&#8289;") + t_, n(2) + o("+") + v("π")), between(0, "π")]],
  },
];

const root = document.getElementById("density");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;
const radios = [...root.querySelectorAll("[name=density-event]")];

for (const given of ["f", "F"]) {
  const list = document.createElement("optgroup");
  list.label = given === "f" ? "Density" : "Distribution function";
  examples.forEach((e, i) => { if (e.given === given) list.append(new Option(`${given}(t) = ${e.option}`, i)); });
  ui.example.append(list);
}

let example, c;
let solved;          // c is the right constant
let at;              // the positions t, a and b
let digits;          // decimals of t: a quantile needs more than the slider's two
let views = [];      // geometry of the two plots, for the pointer

const EPS = 1e-9;
const first = () => example.pieces[0].lo;
const last = () => example.pieces.at(-1).hi;

// The value of f just to the left (side = -1) or right (side = 1) of t.
function beside(t, side) {
  const s = t + side * 1e-7;
  const piece = example.pieces.find(p => s > p.lo && s < p.hi);
  return piece ? piece.f(t, c) : 0;
}
// At a jump of f, the value belongs to the first piece that contains t.
function f(t) {
  const piece = example.pieces.find(p => t > p.lo - EPS && t < p.hi + EPS);
  return piece ? piece.f(t, c) : 0;
}
const area = t => example.pieces.reduce((sum, p) => (t > p.lo ? sum + p.g(Math.min(t, p.hi), c) - p.g(p.lo, c) : sum), 0);

// The lower curve: the given F, or else the area so far.
function F(t) {
  if (example.given === "f") return area(t);
  return t < first() - EPS ? 0 : t > last() + EPS ? 1 : example.start(c) + area(t);
}
// The curve has a slope at t if f does not jump there and F has no jump.
const smooth = t => Math.abs(beside(t, -1) - beside(t, 1)) < 1e-5
  && (solved || example.given === "f" || Math.min(Math.abs(t - first()), Math.abs(t - last())) > EPS);

// The smallest t with F(t) ≥ p, for the right c.
function quantile(p) {
  let lo = first(), hi = last();
  if (p <= 0) return lo;
  for (let i = 0; i < 50; i++) {
    const middle = (lo + hi) / 2;
    if (F(middle) >= p - 1e-12) hi = middle; else lo = middle;
  }
  return hi;
}

const show = (value, d = 3) => value.toFixed(d).replace(/^-(0(\.0+)?)$/, "$1").replace("-", "−");

function fraction(value, parts) {
  let a = Math.round(value * parts), b = parts;
  const gcd = (x, y) => (y ? gcd(y, x % y) : x);
  const d = gcd(a, b);
  return b === d ? String(a / d) : `${a / d}/${b / d}`;
}

// ---- State ----

function setExample() {
  example = examples[ui.example.value];
  const [min, max, step, start] = example.c;
  // With fractions the slider counts multiples of 1/parts.
  const unit = example.parts ?? 1;
  Object.assign(ui.c, { min: min * unit, max: max * unit, step: step * unit });
  ui.c.value = start * unit;
  for (const slider of [ui.t, ui.a, ui.b]) [slider.min, slider.max] = example.view;
  const width = last() - first();
  const place = share => Math.round(100 * (first() + share * width)) / 100;
  at = { t: place(0.6), a: place(0.3), b: place(0.8) };
  digits = 2;
  const cases = example.given === "f"
    ? [...example.cases, [n(0), "<mtext>otherwise</mtext>"]]
    : [[n(0), `${t_}${o("&lt;")}${n(first())}`], ...example.cases, [n(1), `${t_}${o("&gt;")}${last() === Math.PI ? v("π") : n(last())}`]];
  // Few fonts have a brace that stretches, so it is drawn.
  const brace = '<svg viewBox="0 0 10 100" preserveAspectRatio="none" aria-hidden="true"><path d="M9 1C3 1 6 50 1 50C6 50 3 99 9 99"/></svg>';
  const rows = cases.map(row => `<mtr>${row.map(cell => `<mtd>${cell}</mtd>`).join("")}</mtr>`).join("");
  ui.formula.innerHTML = math(v(example.given), group(t_), o("=")) + `<span class="cases">${brace}${math(`<mtable displaystyle="true">${rows}</mtable>`)}</span>`;
  render();
}

function move(name, value) {
  const [lo, hi] = example.view;
  at[name] = Math.min(hi, Math.max(lo, value));
  digits = 2;
  if (name === "a") at.b = Math.max(at.a, at.b);
  if (name === "b") at.a = Math.min(at.a, at.b);
  render();
}

// ---- Drawing ----

const interval = () => radios.find(r => r.checked).value === "ab";

// Straight or curved path through fn from lo to hi, without the jumps at the ends.
function trace(p, lo, hi, fn) {
  const steps = Math.max(1, Math.ceil(p.x(hi) - p.x(lo)));
  return "M" + Array.from({ length: steps + 1 }, (_, i) => {
    const t = lo + ((hi - lo) * i) / steps;
    return `${p.x(t).toFixed(2)},${p.y(fn(t)).toFixed(2)}`;
  }).join("L");
}

// The view split at the ends of the pieces, with the density on each part.
function parts() {
  const ends = example.pieces.flatMap(p => [p.lo, p.hi]);
  const stops = [...new Set([example.view[0], ...ends, example.view[1]])];
  return stops.slice(1).map((hi, i) => {
    const lo = stops[i], piece = example.pieces.find(p => p.lo === lo && p.hi === hi);
    return { lo, hi, f: piece ? t => piece.f(t, c) : () => 0 };
  });
}

const line = (p, cls, x1, y1, x2, y2) => p.add("line", { class: cls, x1: p.x(x1), y1: p.y(y1), x2: p.x(x2), y2: p.y(y2) });
const point = (p, cls, t, value) => p.add("circle", { class: `point ${cls}`, r: 6, cx: p.x(t), cy: p.y(value) });

function drawDensity() {
  const cMax = example.c[1];
  let peak = 0;
  for (const piece of example.pieces)
    for (let i = 0; i <= 100; i++)
      for (const value of [example.c[0], cMax]) peak = Math.max(peak, piece.f(piece.lo + (i / 100) * (piece.hi - piece.lo), value));
  const p = plot(ui.density, { xRange: example.view, yMax: peak * 1.1, xTitle: "t", yTitle: "f(t)", height: 230 });
  const [from, to] = interval() ? [at.a, at.b] : [example.view[0], at.t];
  for (const part of parts()) {
    const lo = Math.max(from, part.lo), hi = Math.min(to, part.hi);
    if (hi > lo) p.add("path", { class: "area", d: `${trace(p, lo, hi, part.f)}V${p.bottom}H${p.x(lo)}Z` });
  }
  parts().forEach((part, i, all) => {
    p.add("path", { class: "function", d: trace(p, part.lo, part.hi, part.f) });
    if (i) line(p, "jump", part.lo, all[i - 1].f(part.lo), part.lo, part.f(part.lo));
  });
  if (!interval()) {
    line(p, "height", at.t, 0, at.t, f(at.t));
    point(p, "f", at.t, f(at.t));
  }
  return p;
}

function drawDistribution(title) {
  const [yMin, yMax] = example.given === "f" ? [0, 1.6] : [-0.5, 1.5];
  const p = plot(ui.distribution, { xRange: example.view, yMin, yMax, xTitle: "t", yTitle: title, height: 250 });
  line(p, "guide", example.view[0], 1, example.view[1], 1);
  const reached = interval() ? at.b : at.t;
  const lift = example.given === "F" ? example.start(c) : 0;
  for (const part of parts()) {
    const { lo, hi } = part;
    const value = example.given === "F" && hi <= first() ? () => 0
      : example.given === "F" && lo >= last() ? () => 1
      : t => lift + area(t);
    const stop = Math.min(hi, Math.max(lo, reached));
    if (stop > lo) p.add("path", { class: "function", d: trace(p, lo, stop, value) });
    if (hi > stop) p.add("path", { class: "function ahead", d: trace(p, stop, hi, value) });
  }
  if (example.given === "F" && !solved) {
    line(p, "jump", first(), 0, first(), lift);
    line(p, "jump", last(), lift + area(last()), last(), 1);
  }
  if (interval()) {
    line(p, "guide", at.a, F(at.a), at.b, F(at.a));
    line(p, "rise", at.b, F(at.a), at.b, F(at.b));
    point(p, "F", at.a, F(at.a));
    point(p, "F", at.b, F(at.b));
    return p;
  }
  line(p, "guide", example.view[0], F(at.t), at.t, F(at.t));
  line(p, "rise", at.t, 0, at.t, F(at.t));
  if (smooth(at.t)) {
    // A piece of the tangent, 50 pixels to each side.
    const dx = p.x(1) - p.x(0), dy = (p.y(0) - p.y(1)) * f(at.t);
    const size = 50 / Math.hypot(dx, dy), x = p.x(at.t), y = p.y(F(at.t));
    p.add("line", { class: "tangent", x1: x - size * dx, y1: y + size * dy, x2: x + size * dx, y2: y - size * dy });
  }
  point(p, "F", at.t, F(at.t));
  return p;
}

function writeCheck() {
  const row = (left, value, goal) =>
    `<span class="check-line">${math(left)} = ${show(value)}${Math.abs(value - goal) > 1e-6 ? ` ≠ ${goal}` : ""}</span>`;
  const end = last() === Math.PI ? v("π") : n(last());
  ui.check.innerHTML = example.given === "f"
    ? row(integral(minusInfinity, infinity), area(last()), 1)
    : row(v("F") + group(n(first())), F(first()), 0) + row(v("F") + group(end), F(last()), 1);
}

function render() {
  c = Number(ui.c.value) / (example.parts ?? 1);
  solved = Math.abs(c - example.solution) < 1e-6;
  ui.cOut.textContent = example.parts ? fraction(c, example.parts) : show(c, 2);
  writeCheck();

  const two = interval();
  ui.tBox.hidden = ui.pBox.hidden = ui.heightBox.hidden = ui.slopeBox.hidden = two;
  ui.aBox.hidden = ui.bBox.hidden = !two;
  for (const name of ["t", "a", "b"]) {
    ui[name].value = at[name];
    ui[`${name}Out`].textContent = show(at[name], name === "t" ? digits : 2);
  }
  // Only the right c gives a distribution function with quantiles.
  ui.p.disabled = !solved;
  ui.p.value = Math.min(1, Math.max(0, F(at.t)));
  ui.pOut.textContent = solved ? ` = ${show(F(at.t))}` : "";

  const named = solved || example.given === "F"; // the lower curve may be called F
  views = [drawDensity(), drawDistribution(named ? "F(t)" : "Area")];

  if (two) {
    const total = integral(v("a"), v("b"));
    ui.areaKey.innerHTML = `${math(total)} = ${show(area(at.b) - area(at.a))}`;
    ui.riseKey.innerHTML = `${named ? "<i>F</i>(<i>b</i>) − <i>F</i>(<i>a</i>)" : math(total)} = ${show(F(at.b) - F(at.a))}`;
    return;
  }
  const soFar = math(integral(minusInfinity, t_));
  ui.areaKey.innerHTML = `${soFar} = ${show(area(at.t))}`;
  ui.heightKey.innerHTML = `<i>f</i>(<i>t</i>) = ${show(f(at.t))}`;
  ui.riseKey.innerHTML = `${named ? "<i>F</i>(<i>t</i>)" : soFar} = ${show(F(at.t))}`;
  ui.slopeKey.innerHTML = `${named ? "<i>F</i>′(<i>t</i>)" : "Slope"} ${smooth(at.t) ? `= ${show(f(at.t))}` : "undefined"}`;
}

// ---- Input ----

[ui.density, ui.distribution].forEach((box, i) => {
  let dragged = null;
  const follow = e => {
    const p = views[i], [lo, hi] = example.view;
    const px = e.clientX - box.getBoundingClientRect().left;
    const t = Math.round(100 * (lo + ((px - p.left) / (p.right - p.left)) * (hi - lo))) / 100;
    if (!dragged) {
      const nearA = Math.abs(t - at.a) < Math.abs(t - at.b) || (at.a === at.b && t < at.a);
      dragged = !interval() ? "t" : nearA ? "a" : "b";
    }
    move(dragged, t);
  };
  box.addEventListener("pointerdown", e => {
    box.setPointerCapture(e.pointerId);
    dragged = null;
    follow(e);
  });
  box.addEventListener("pointermove", e => { if (box.hasPointerCapture(e.pointerId)) follow(e); });
});

for (const name of ["t", "a", "b"]) ui[name].addEventListener("input", () => move(name, Number(ui[name].value)));
ui.p.addEventListener("input", () => {
  at.t = quantile(Number(ui.p.value));
  digits = 3;
  render();
});
ui.c.addEventListener("input", () => { digits = 2; at.t = Math.round(100 * at.t) / 100; render(); });
ui.example.addEventListener("change", setExample);
for (const r of radios) r.addEventListener("change", render);

setExample(); // browsers may restore earlier control values on reload

let width = ui.density.clientWidth;
new ResizeObserver(() => {
  if (ui.density.clientWidth === width) return;
  width = ui.density.clientWidth;
  render();
}).observe(ui.density);
