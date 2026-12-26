import { normalDraw } from "../distributions.js";
import { el, ticks } from "../plot.js";

const POINTS = 300;
const RANGE = [-20, 20]; // fixed, so that every shift and stretch is visible
const ROW = 80;          // row height; a line of text above a cloud
const CLOUD_TOP = 26, CLOUD_BOTTOM = 72;

const distributions = {
  normal: { name: "N(2, 1)", mean: 2, variance: 1, sample: () => 2 + normalDraw() },
  uniform: { name: "Uniform(0, 3)", mean: 1.5, variance: 0.75, sample: () => 3 * Math.random() },
  exponential: { name: "Exponential(1)", mean: 1, variance: 1, sample: () => -Math.log(1 - Math.random()) },
  bernoulli: { name: "Bernoulli(0.5)", mean: 0.5, variance: 0.25, sample: () => (Math.random() < 0.5 ? 1 : 0) },
};

const root = document.getElementById("linear");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;

for (const [key, d] of Object.entries(distributions)) {
  ui.distX.add(new Option(d.name, key));
  ui.distY.add(new Option(d.name, key, key === "exponential", key === "exponential"));
}

const average = values => values.reduce((s, v) => s + v, 0) / values.length;

// Draws many samples and keeps the one whose mean, variance and covariance with
// `other` lie nearest the theoretical values, so that the cloud shows the
// expectation and variance written beside it.
function drawCloud(dist, other) {
  const sd = Math.sqrt(dist.variance);
  let best, bestError = Infinity;
  for (let i = 0; i < 300; i++) {
    const z = Array.from({ length: POINTS }, () => (dist.sample() - dist.mean) / sd);
    const error = average(z) ** 2
      + (average(z.map(v => v * v)) - 1) ** 2
      + (other ? average(z.map((v, j) => v * other.z[j])) ** 2 : 0);
    if (error < bestError) [best, bestError] = [z, error];
  }
  return { ...dist, z: best, values: best.map(v => dist.mean + sd * v) };
}

// Heights within a cloud. A point keeps its height in every row.
const heights = Array.from({ length: POINTS }, () =>
  CLOUD_TOP + 3 + (CLOUD_BOTTOM - CLOUD_TOP - 6) * Math.random());

// Up to four decimals, which is exact for all values that the controls allow.
const show = v => String(Number(v.toFixed(4))).replace("-", "−");
const factor = v => (v < 0 ? `(${show(v)})` : show(v));

let X, Y;
let a, b, c;
let view = null;   // geometry of the last drawing, for the pointer
let picked = null; // index of the draw marked in every row
let pinned = null; // index of a clicked draw, which stays marked

function rows() {
  return [
    { name: "X", kind: "x", mean: X.mean, variance: X.variance, at: i => X.values[i] },
    { name: "Y", kind: "y", mean: Y.mean, variance: Y.variance, at: i => Y.values[i] },
    { name: "aX", kind: "x", mean: a * X.mean, variance: a * a * X.variance, at: i => a * X.values[i] },
    { name: "bY", kind: "y", mean: b * Y.mean, variance: b * b * Y.variance, at: i => b * Y.values[i] },
    {
      name: "aX + bY + c", kind: "sum",
      mean: a * X.mean + b * Y.mean + c,
      variance: a * a * X.variance + b * b * Y.variance,
      at: i => a * X.values[i] + b * Y.values[i] + c,
    },
  ];
}

// Text in which letters are italic, except the operators E and V.
function mathText(attrs, text) {
  const node = el("text", attrs);
  for (const part of text.split(/([a-zXY]+)/))
    if (part) node.append(el("tspan", /^[a-zXY]/.test(part) ? { "font-style": "italic" } : {}, part));
  return node;
}

function render() {
  a = Number(ui.a.value);
  b = Number(ui.b.value);
  c = Number(ui.c.value);
  ui.aOut.textContent = show(a);
  ui.bOut.textContent = show(b);
  ui.cOut.textContent = show(c);

  const width = ui.clouds.clientWidth;
  const left = 12, right = width - 12;
  const x = v => left + ((v - RANGE[0]) / (RANGE[1] - RANGE[0])) * (right - left);
  const all = rows();
  const bottom = all.length * ROW;
  const height = bottom + 24;

  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "img", "aria-label": "X, Y, aX, bY, aX + bY + c" });
  const clip = el("clipPath", { id: "clip-linear" });
  clip.append(el("rect", { x: 0, y: 0, width, height: bottom }));
  const marks = el("g", { "clip-path": "url(#clip-linear)" });
  svg.append(clip);

  for (const [v, label] of ticks(...RANGE, 8)) {
    all.forEach((_, i) => svg.append(el("line", {
      class: v === 0 ? "axis" : "grid", x1: x(v), x2: x(v), y1: i * ROW + CLOUD_TOP, y2: i * ROW + CLOUD_BOTTOM,
    })));
    svg.append(el("text", { x: x(v), y: bottom + 14, "text-anchor": "middle" }, label));
  }
  svg.append(el("line", { class: "axis", x1: left, x2: right, y1: bottom - 2, y2: bottom - 2 }));

  all.forEach((row, i) => {
    const top = i * ROW;
    const middle = top + (CLOUD_TOP + CLOUD_BOTTOM) / 2;
    const sd = Math.sqrt(row.variance);
    svg.append(mathText({ class: "name", x: left, y: top + 18 }, row.name));
    svg.append(el("text", { class: "name", x: right - 90, y: top + 18, "text-anchor": "end" }, `E = ${show(row.mean)}`));
    svg.append(el("text", { class: "name", x: right, y: top + 18, "text-anchor": "end" }, `V = ${show(row.variance)}`));

    const group = el("g", { class: `row ${row.kind}` });
    const cloud = el("g", { class: `cloud ${row.kind}` });
    heights.forEach((h, j) => cloud.append(el("circle", { r: 2.5, cx: x(row.at(j)).toFixed(1), cy: (top + h).toFixed(1) })));
    group.append(cloud);
    group.append(el("line", { class: "spread", x1: x(row.mean - sd), x2: x(row.mean + sd), y1: middle, y2: middle }));
    for (const end of [row.mean - sd, row.mean + sd])
      group.append(el("line", { class: "spread", x1: x(end), x2: x(end), y1: middle - 6, y2: middle + 6 }));
    group.append(el("circle", { class: "expectation", r: 6, cx: x(row.mean), cy: middle }));
    marks.append(group);
  });
  svg.append(marks);

  ui.clouds.querySelector("svg")?.remove();
  ui.clouds.prepend(svg);
  view = { x, all, marks, right, left };

  const sum = all[4];
  ui.eSum.textContent = `= ${factor(a)} · ${show(X.mean)} + ${factor(b)} · ${show(Y.mean)} + ${factor(c)} = ${show(sum.mean)}`;
  ui.vSum.textContent = `= ${factor(a)}² · ${show(X.variance)} + ${factor(b)}² · ${show(Y.variance)} = ${show(sum.variance)}`;
  pick(pinned);
}

const tooltip = document.createElement("div");
tooltip.className = "tooltip";
tooltip.hidden = true;
ui.clouds.append(tooltip);

// Horizontal arrow from value `from` to value `to` at height y. It stops `gap`
// pixels short, so that a marked point does not cover its head.
function arrow(parent, cls, from, to, y, gap = 0) {
  const x1 = view.x(from), sign = Math.sign(to - from);
  const length = Math.max(0, Math.abs(view.x(to) - x1) - gap);
  const x2 = x1 + sign * length;
  const head = Math.min(8, length);
  const g = el("g", { class: `arrow ${cls}` });
  g.append(el("line", { x1, x2: x2 - sign * head, y1: y, y2: y }));
  g.append(el("path", { d: `M${x2},${y}l${-sign * head},-4.5v9z` }));
  parent.append(g);
}

// The arrows ax, by and c, head to tail, that lead from 0 to a point of the sum.
function drawParts(parent, ax, by, y) {
  const top = 4 * ROW;
  const stops = [0, ax, ax + by, ax + by + c];
  const lanes = [CLOUD_TOP + 7, CLOUD_TOP + 23, CLOUD_TOP + 39].map(h => top + h);
  const ends = [...lanes.slice(1), y]; // each arrow's head is joined to the next arrow or the point
  const rightmost = view.x(Math.max(...stops)) + 12;
  const flip = rightmost > view.right - 20; // no room for the labels on the right
  const labelX = flip ? view.x(Math.min(...stops)) - 12 : rightmost;
  ["x", "y", "shift"].forEach((cls, i) => {
    const at = view.x(stops[i + 1]);
    parent.append(el("line", { class: "joint", x1: at, x2: at, y1: lanes[i], y2: ends[i] }));
    arrow(parent, cls, stops[i], stops[i + 1], lanes[i]);
    parent.append(mathText({ class: "part", x: labelX, y: lanes[i] + 4, "text-anchor": flip ? "end" : "start" }, ["ax", "by", "c"][i]));
  });
}

// Marks one draw in every row.
function pick(index) {
  picked = index;
  view.marks.querySelector(".parts")?.remove();
  view.marks.classList.toggle("picking", index !== null);
  tooltip.hidden = index === null;
  if (index === null) return;
  const parts = el("g", { class: "parts" });
  const ax = a * X.values[index], by = b * Y.values[index];
  view.all.slice(0, 4).forEach((row, i) => {
    const y = i * ROW + heights[index];
    arrow(parts, row.kind, 0, row.at(index), y, 6);
    parts.append(el("circle", { class: `picked ${row.kind}`, r: 5, cx: view.x(row.at(index)), cy: y }));
  });
  const y = 4 * ROW + heights[index];
  drawParts(parts, ax, by, y);
  // The point of the sum is split into the colours of X and Y.
  const cx = view.x(ax + by + c);
  parts.append(el("path", { class: "picked x", d: `M${cx},${y - 5}a5,5 0 0 0 0,10z` }));
  parts.append(el("path", { class: "picked y", d: `M${cx},${y - 5}a5,5 0 0 1 0,10z` }));
  view.marks.append(parts);
  const two = v => v.toFixed(2).replace(/^-(0\.00)$/, "$1").replace("-", "−");
  const xi = X.values[index], yi = Y.values[index];
  tooltip.textContent = `${factor(a)} · ${two(xi)} + ${factor(b)} · ${two(yi)} + ${factor(c)} = ${two(a * xi + b * yi + c)}`;
  // Below the last cloud, over the tick labels, so that it hides no points.
  const w = tooltip.offsetWidth;
  tooltip.style.top = `${5 * ROW}px`;
  tooltip.style.left = `${Math.min(view.right - w, Math.max(view.left, view.x(view.all[4].at(index)) - w / 2))}px`;
}

function nearestPoint(e) {
  const box = ui.clouds.getBoundingClientRect();
  const px = e.clientX - box.left, py = e.clientY - box.top;
  const i = Math.floor(py / ROW);
  const row = view.all[i];
  let nearest = null, distance = 12 ** 2;
  if (row) heights.forEach((h, j) => {
    const d = (view.x(row.at(j)) - px) ** 2 + (i * ROW + h - py) ** 2;
    if (d < distance) [nearest, distance] = [j, d];
  });
  return nearest;
}

function hover(e) {
  const index = nearestPoint(e) ?? pinned;
  if (index !== picked) pick(index);
}
ui.clouds.addEventListener("pointermove", hover);
ui.clouds.addEventListener("click", e => { pinned = nearestPoint(e); pick(pinned); });
ui.clouds.addEventListener("pointerleave", () => pick(pinned));

ui.distX.addEventListener("change", () => { X = drawCloud(distributions[ui.distX.value], Y); render(); });
ui.distY.addEventListener("change", () => { Y = drawCloud(distributions[ui.distY.value], X); render(); });
for (const slider of [ui.a, ui.b, ui.c]) slider.addEventListener("input", render);

// Browsers may restore earlier control values on reload, so read them here.
X = drawCloud(distributions[ui.distX.value]);
Y = drawCloud(distributions[ui.distY.value], X);
render();

let width = ui.clouds.clientWidth;
new ResizeObserver(() => {
  if (ui.clouds.clientWidth === width) return;
  width = ui.clouds.clientWidth;
  render();
}).observe(ui.clouds);
