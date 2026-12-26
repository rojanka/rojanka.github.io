// Events at a constant rate, seen in two ways: X counts them in a window of
// length t, and T is the time until the first one. The window is empty exactly
// when the wait outlasts it, so P(X = 0) = P(T > t).
//
// With s > 0 the window starts at s, and only samples without an event before s
// are kept. The remaining wait has the same distribution as before.

import { el, plot, curvePath } from "../plot.js";

const MAX_SAMPLES = 20000;
const HORIZON = 30;             // minutes shown
const ROWS = 20, ROW = 11;      // samples shown, and their height in pixels

const root = document.getElementById("poisson");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;
const addButtons = [...root.querySelectorAll("[data-add]")];

// Each sample is a list of event times at rate 1. Dividing them by the rate
// gives minutes, so moving the rate slider squeezes the same events together.
const longest = HORIZON * Number(ui.rate.max) / 60;
let samples = [];

function addSamples(k) {
  for (let i = Math.min(k, MAX_SAMPLES - samples.length); i > 0; i--) {
    const events = [];
    let time = 0;
    do events.push(time -= Math.log(1 - Math.random())); while (time < longest);
    samples.push(events);
  }
}

function tooltipIn(container) {
  const node = document.createElement("div");
  node.className = "tooltip";
  node.hidden = true;
  container.append(node);
  return node;
}
const countTip = tooltipIn(ui.counts), waitTip = tooltipIn(ui.waits);

function showTip(node, p, px, html) {
  node.innerHTML = html;
  node.hidden = false;
  const w = node.offsetWidth;
  node.style.left = `${Math.min(p.right - w, Math.max(p.left, px - w / 2))}px`;
}

let state;            // settings and summary of the samples
let countPlot, waitPlot;
let picked = null;    // count under the pointer

const decimal = v => (v > 0 && v < 5e-5 ? "< 0.0001" : v > 1 - 5e-5 && v < 1 ? "> 0.9999" : `≈ ${v.toFixed(4)}`);

function summarise() {
  const perHour = Number(ui.rate.value), t = Number(ui.length.value), s = Number(ui.start.value);
  const rate = perHour / 60, mean = perHour * t / 60;
  const pmf = [Math.exp(-mean)];
  const top = mean <= 3 ? 9 : mean <= 10 ? 19 : 29;
  for (let k = 1; k <= top; k++) pmf.push(pmf[k - 1] * mean / k);

  const width = perHour > 18 ? 0.5 : 1; // bins start at s, so s + t is an edge
  const counts = [], bins = [];
  let kept = 0;
  for (const events of samples) {
    const first = events[0] / rate;
    if (first <= s) continue;
    kept++;
    const x = countIn(events, rate, s, t);
    counts[x] = (counts[x] || 0) + 1;
    const bin = Math.floor((first - s) / width);
    bins[bin] = (bins[bin] || 0) + 1;
  }
  state = { perHour, t, s, rate, mean, pmf, counts, bins, width, kept };
}

function countIn(events, rate, s, t) {
  let x = 0;
  for (const e of events) {
    if (e > (s + t) * rate) break;
    if (e > s * rate) x++;
  }
  return x;
}

function renderRows() {
  const { rate, s, t } = state;
  const width = ui.rows.clientWidth, left = 56, right = width - 12, top = 20;
  const bottom = top + ROWS * ROW;
  const x = v => left + (v / HORIZON) * (right - left);
  const svg = el("svg", { viewBox: `0 0 ${width} ${bottom + 4}`, height: bottom + 4, role: "img", "aria-label": "Samples" });
  svg.append(el("rect", { class: "window", x: x(s), width: x(s + t) - x(s), y: top, height: bottom - top }));
  for (const [from, to, label] of [[0, s, "s"], [s, s + t, "t"]]) {
    if (from === to) continue;
    svg.append(el("path", { class: "extent-mark", d: `M${x(from) + 1},8v8M${x(to) - 1},8v8M${x(from) + 1},12H${x(to) - 1}` }));
    svg.append(el("text", { class: "set-name", x: (x(from) + x(to)) / 2, y: 16, "text-anchor": "middle" }, label));
  }
  svg.append(el("text", { class: "set-name", x: left - 14, y: 16, "text-anchor": "end" }, "x"));
  samples.slice(-ROWS).reverse().forEach((events, i) => {
    const y = top + (i + 0.5) * ROW, first = events[0] / rate, kept = first > s;
    const count = countIn(events, rate, s, t);
    const row = el("g", { class: `sample-row${kept ? "" : " dropped"}` });
    row.classList.toggle("faded", picked !== null && kept && count !== picked);
    row.append(el("line", { class: "grid", x1: left, x2: right, y1: y, y2: y }));
    if (kept) {
      const end = x(Math.min(first, HORIZON));
      if (s > 0) row.append(el("line", { class: "wait past", x1: left, x2: x(s), y1: y, y2: y }));
      row.append(el("line", { class: "wait", x1: x(s), x2: end, y1: y, y2: y }));
      row.append(el("text", { x: left - 14, y: y + 4, "text-anchor": "end" }, count));
    }
    for (const e of events) {
      const time = e / rate;
      if (time > HORIZON) break;
      const inside = kept && time > s && time <= s + t;
      row.append(el("circle", { class: inside ? "event-dot counted" : "event-dot", cx: x(time), cy: y, r: 3.5 }));
    }
    svg.append(row);
  });
  ui.rows.replaceChildren(svg);
}

function renderWaits() {
  const { rate, s, t, bins, width, kept } = state;
  const density = n => n / (kept * width);
  const xRange = [0, HORIZON];
  const tallest = kept ? density(Math.max(...bins.filter(Boolean))) : 0;
  const p = waitPlot = plot(ui.waits, {
    xRange, yMax: Math.max(rate, tallest) * 1.1, xTitle: "Time (min)", yTitle: "Density", height: 212,
  });
  bins.forEach((n, i) => {
    const from = s + i * width;
    if (from >= HORIZON) return;
    p.add("rect", { class: from >= s + t ? "waits beyond" : "waits", x: p.x(from) + 0.5, width: p.x(width) - p.x(0) - 1, y: p.y(density(n)), height: p.bottom - p.y(density(n)) });
  });
  const f = v => rate * Math.exp(-rate * v);
  if (s > 0) p.add("path", { class: "curve original", d: curvePath(p, xRange, f) });
  const shifted = { ...p, left: p.x(s) };
  p.add("path", { class: "curve", d: curvePath(shifted, [s, HORIZON], v => f(v - s)) });
  p.add("line", { class: "limit", x1: p.x(s + t), x2: p.x(s + t), y1: p.top, y2: p.bottom });
  const box = '<span><i class="box wait"></i>Samples</span>';
  ui.waitLegend.innerHTML = s > 0
    ? `${box}<span><i class="line original"></i><span>Exp(<i>λ</i>)</span></span><span><i class="line"></i><span><i>T</i> | <i>T</i> &gt; ${s}</span></span>`
    : `${box}<span><i class="line"></i><span>Exp(<i>λ</i>)</span></span>`;
}

function renderCounts() {
  const { pmf, counts, kept } = state;
  const tallest = kept ? Math.max(...counts.filter(Boolean)) / kept : 0;
  const p = countPlot = plot(ui.counts, {
    xRange: [-0.5, pmf.length - 0.5], yMax: Math.max(...pmf, tallest) * 1.1, xTitle: "x", yTitle: "Probability", height: 212,
  });
  const unit = p.x(1) - p.x(0);
  pmf.forEach((prob, k) => {
    const share = kept ? (counts[k] || 0) / kept : 0;
    if (share) p.add("rect", { class: k ? "bars" : "bars none", x: p.x(k) - 0.35 * unit, width: 0.7 * unit, y: p.y(share), height: p.bottom - p.y(share) });
    p.add("circle", { class: k ? "probability" : "probability none", r: 5, cx: p.x(k), cy: p.y(prob) });
  });
}

function renderRules() {
  const { perHour, t, s, mean, pmf } = state;
  const P = event => `<i>P</i>(${event})`, X = "<i>X</i>", T = "<i>T</i>";
  const value = String(Number(mean.toFixed(2)));
  const memory = s > 0 ? ` <span>= ${P(`${T} &gt; ${s + t} | ${T} &gt; ${s}`)}</span>` : "";
  ui.rules.innerHTML = `<div><i>λt</i> = ${perHour} · ${t}/60 = ${value}</div>`
    + `<div><span>${P(`${X} = 0`)}</span>${memory} <span>= ${P(`${T} &gt; ${t}`)}</span> <span>= <i>e</i><sup>−${value}</sup> ${decimal(pmf[0])}</span></div>`;
}

function render() {
  summarise();
  ui.rateOut.textContent = state.perHour;
  ui.lengthOut.textContent = state.t;
  ui.startOut.textContent = state.s;
  ui.count.textContent = state.s > 0 ? `${state.kept} of ${samples.length}` : samples.length;
  for (const b of addButtons) b.disabled = samples.length >= MAX_SAMPLES;
  picked = null;
  countTip.hidden = waitTip.hidden = true;
  renderRules();
  renderRows();
  renderWaits();
  renderCounts();
}

const pointerX = (e, container) => e.clientX - container.getBoundingClientRect().left;

function pick(k) {
  if (k === picked) return;
  picked = k;
  renderRows();
}

function pointAtCount(e) {
  const p = countPlot, px = pointerX(e, ui.counts);
  const k = Math.floor((px - p.left) / (p.x(1) - p.x(0)));
  if (px < p.left || k >= state.pmf.length) { leaveCounts(); return; }
  pick(k);
  const atLeast = 1 - state.pmf.slice(0, k).reduce((a, b) => a + b, 0);
  const line = (sign, v) => `<span><i>P</i>(<i>X</i> ${sign} ${k}) ${v === 1 ? "= 1" : decimal(v)}</span>`;
  showTip(countTip, p, p.x(k), line("=", state.pmf[k]) + line("≥", atLeast));
}
function leaveCounts() {
  countTip.hidden = true;
  pick(null);
}

let cursor = null;
function pointAtWait(e) {
  const p = waitPlot, { s, rate } = state;
  const time = Math.round(2 * HORIZON * (pointerX(e, ui.waits) - p.left) / (p.right - p.left)) / 2;
  leaveWaits();
  if (time < s || time > HORIZON) return;
  cursor = el("line", { class: "cursor", x1: p.x(time), x2: p.x(time), y1: p.top, y2: p.bottom });
  ui.waits.querySelector("svg").append(cursor);
  const condition = s > 0 ? ` | <i>T</i> &gt; ${s}` : "";
  const v = Math.exp(-rate * (time - s));
  showTip(waitTip, p, p.x(time), `<i>P</i>(<i>T</i> &gt; ${time}${condition}) ${v === 1 ? "= 1" : decimal(v)}`);
}
function leaveWaits() {
  waitTip.hidden = true;
  cursor?.remove();
}

for (const type of ["pointermove", "pointerdown"]) {
  ui.counts.addEventListener(type, pointAtCount);
  ui.waits.addEventListener(type, pointAtWait);
}
ui.counts.addEventListener("pointerleave", leaveCounts);
ui.waits.addEventListener("pointerleave", leaveWaits);
for (const input of [ui.rate, ui.length, ui.start]) input.addEventListener("input", render);
for (const b of addButtons) b.addEventListener("click", () => { addSamples(Number(b.dataset.add)); render(); });
ui.reset.addEventListener("click", () => { samples = []; render(); });

// Browsers may restore earlier control values on reload, so read them here.
addSamples(1000);
render();

let width = ui.rows.clientWidth;
new ResizeObserver(() => {
  if (ui.rows.clientWidth === width) return;
  width = ui.rows.clientWidth;
  render();
}).observe(ui.rows);
