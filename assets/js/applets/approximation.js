import { normalPdf } from "../distributions.js";
import { plot, curvePath, el } from "../plot.js";

const DURATION = 350;    // of the move between uncorrected and corrected limits, in ms
const ZOOM_HEIGHT = 190;

const root = document.getElementById("approximation");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;
const chosen = name => root.querySelector(`input[name="approximation-${name}"]:checked`).value;

// Each pmf lists [value, probability, label]. All differences between values
// are multiples of `step`, so the possible sums lie `step` apart.
const summands = {
  die: { name: "Fair die", step: 1, pmf: [1, 2, 3, 4, 5, 6].map(v => [v, 1 / 6, "1/6"]) },
  marked: { name: "Die marked 1, 1, 1, 2, 2, 3", step: 1, pmf: [[1, 1 / 2, "1/2"], [2, 1 / 3, "1/3"], [3, 1 / 6, "1/6"]] },
  bernoulli: { name: "Bernoulli(p)", step: 1 },
  bags: { name: "0, 1 or 2", step: 1, pmf: [[0, .2, "0.2"], [1, .5, "0.5"], [2, .3, "0.3"]] },
  game: { name: "−1, 0 or 1", step: 1, pmf: [[-1, 1 / 3, "1/3"], [0, 1 / 2, "1/2"], [1, 1 / 6, "1/6"]] },
  coin: { name: "−1 or 1", step: 2, pmf: [[-1, 1 / 2, "1/2"], [1, 1 / 2, "1/2"]] },
  uneven: { name: "−0.5, 0 or 2", step: .5, pmf: [[-.5, .2, "0.2"], [0, .5, "0.5"], [2, .3, "0.3"]] },
};
for (const [key, d] of Object.entries(summands)) ui.dist.add(new Option(d.name, key));

// The limits of each event: whether it bounds S from above, the direction of
// the half-correction, and whether the limit itself belongs to the event.
const events = {
  le: [{ upper: true, sign: 1, included: true }],
  lt: [{ upper: true, sign: -1, included: false }],
  ge: [{ upper: false, sign: -1, included: true }],
  gt: [{ upper: false, sign: 1, included: false }],
  between: [{ upper: false, sign: -1, included: true }, { upper: true, sign: 1, included: true }],
};

let n, pmf, step;
let mean, variance;      // of one summand
let centre, sd;          // of the sum
let lowest;              // the smallest possible sum
let probabilities = [];  // of lowest + k * step, for k = 0, 1, …
let limits = [];         // a and b, as indices k
let positions = [];      // a and b in standard deviations from the mean, as last set
let range;               // the smallest and the largest k that a and b may take
let shift = 0;           // 0 for uncorrected limits, 1 for corrected ones
let frame = 0;

const value = k => lowest + k * step;
const number = v => String(Number(v.toFixed(4))).replace("-", "−");
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// The standard normal distribution function (Abramowitz and Stegun, 26.2.17),
// with an error below 1e-7
function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = normalPdf(z) * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - tail : tail;
}

function convolve() {
  const offsets = pmf.map(([v, p]) => [Math.round((v - pmf[0][0]) / step), p]);
  const span = offsets.at(-1)[0];
  let current = new Float64Array([1]);
  for (let i = 1; i <= n; i++) {
    const next = new Float64Array(i * span + 1);
    for (const [offset, p] of offsets)
      for (let k = 0; k < current.length; k++) next[k + offset] += p * current[k];
    current = next;
  }
  probabilities = current;
}

// Reads the distribution and n. The limits keep their distance from the mean,
// counted in standard deviations.
function update() {
  n = Number(ui.n.value);
  const p = Number(ui.p.value);
  const summand = summands[ui.dist.value];
  step = summand.step;
  pmf = summand.pmf ?? [[0, 1 - p, (1 - p).toFixed(2)], [1, p, p.toFixed(2)]];
  mean = pmf.reduce((sum, [v, q]) => sum + v * q, 0);
  variance = pmf.reduce((sum, [v, q]) => sum + (v - mean) ** 2 * q, 0);
  centre = n * mean;
  sd = Math.sqrt(n * variance);
  lowest = n * pmf[0][0];
  convolve();

  const reach = Math.max(3.5 * sd, 2 * step);
  range = [
    Math.max(0, Math.ceil((centre - reach - lowest) / step)),
    Math.min(probabilities.length - 1, Math.floor((centre + reach - lowest) / step)),
  ];
  limits = positions.map(z => clamp(Math.round((centre + z * sd - lowest) / step), ...range));

  ui.nBox.value = n;
  ui.pOut.textContent = p.toFixed(2);
  ui.pLabel.hidden = Boolean(summand.pmf);
  for (const name of ["a", "b"])
    for (const input of [ui[name], ui[`${name}Box`]]) {
      input.min = value(range[0]);
      input.max = value(range[1]);
      input.step = step;
    }
  renderSummand();
  render();
}

// Moves limit i. In a ≤ S ≤ b, one limit pushes the other ahead of it.
function setLimit(i, k) {
  if (!Number.isFinite(k)) return render();
  limits[i] = clamp(Math.round(k), ...range);
  if (chosen("event") === "between") {
    if (i === 0) limits[1] = Math.max(...limits);
    else limits[0] = Math.min(...limits);
  }
  positions = limits.map(k => (value(k) - centre) / sd);
  render();
}

function renderSummand() {
  const lo = pmf[0][0], hi = pmf.at(-1)[0];
  const xRange = [lo - 1, hi + 1];
  const p = plot(ui.summand, {
    xRange, yMax: Math.max(...pmf.map(([, q]) => q)) * 1.35, xTitle: "Xᵢ", yTitle: "Probability", height: 150,
  });
  const svg = ui.summand.querySelector("svg");
  for (const [v, q, label] of pmf) {
    p.add("rect", { class: "mass", x: p.x(v) - 6, width: 12, y: p.y(q), height: p.bottom - p.y(q) });
    svg.append(el("text", { class: "part", x: p.x(v), y: p.y(q) - 5, "text-anchor": "middle" }, label));
  }
}

// The event as the first and last k inside it, and the limits of the normal
// area at the current stage of the correction.
function currentEvent() {
  const sides = events[chosen("event")].map((side, i) => ({ ...side, k: limits[i] }));
  let first = 0, last = probabilities.length - 1, from = -Infinity, to = Infinity;
  for (const side of sides) {
    side.at = value(side.k) + shift * side.sign * step / 2;
    if (side.upper) {
      last = side.included ? side.k : side.k - 1;
      to = side.at;
    } else {
      first = side.included ? side.k : side.k + 1;
      from = side.at;
    }
  }
  return { sides, first, last, from, to };
}

// Bars from k = first to last, whose areas are the probabilities. Bars too
// narrow for gaps form one outline, so that no seams show between them.
function barPath(x, y, first, last) {
  first = Math.max(0, first);
  last = Math.min(probabilities.length - 1, last);
  const gap = x(step) - x(0) > 5 ? 1 : 0;
  let d = "";
  for (let k = first; k <= last; k++) {
    const left = x(value(k) - step / 2) + gap / 2, right = x(value(k) + step / 2) - gap / 2;
    const top = y(probabilities[k] / step).toFixed(2);
    if (gap || k === first) d += `M${left.toFixed(2)},${y(0)}`;
    d += `V${top}H${right.toFixed(2)}`;
    if (gap || k === last) d += `V${y(0)}Z`;
  }
  return d;
}

const density = v => normalPdf(v, centre, sd);

function areaPath(x, y, from, to) {
  if (from >= to) return "";
  const points = Array.from({ length: 201 }, (_, i) => {
    const v = from + (i / 200) * (to - from);
    return `${x(v).toFixed(2)},${y(density(v)).toFixed(2)}`;
  });
  return `M${x(from).toFixed(2)},${y(0)}L${points.join("L")}V${y(0)}Z`;
}

function hatch(id) {
  const pattern = el("pattern", { id, width: 6, height: 6, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
  pattern.append(el("line", { class: "hatch b", x1: 3, x2: 3, y1: 0, y2: 6 }));
  return pattern;
}

// Draws the bars, the normal area, the curve and the limits.
function drawMarks(add, { x, y, view, ks, curve, pattern }) {
  const { sides, first, last, from, to } = currentEvent();
  add("path", { class: "bars other", d: barPath(x, y, ks[0], Math.min(ks[1], first - 1)) });
  add("path", { class: "bars other", d: barPath(x, y, Math.max(ks[0], last + 1), ks[1]) });
  add("path", { class: "bars", d: barPath(x, y, Math.max(ks[0], first), Math.min(ks[1], last)) });
  add("path", { fill: `url(#${pattern})`, d: areaPath(x, y, Math.max(view[0], from), Math.min(view[1], to)) });
  add("path", { class: "curve", d: curve });
  for (const side of sides)
    if (side.at >= view[0] && side.at <= view[1])
      add("line", { class: "limit", x1: x(side.at), x2: x(side.at), y1: 10, y2: y(0) });
  return sides;
}

let main; // geometry of the plot of the whole distribution

function windowRadius() {
  const width = ui.zoom.clientWidth, two = chosen("event") === "between";
  if (width < 500) return two ? 2 : 4;
  return two ? 3 : 6;
}

function renderSum() {
  const reach = Math.max(4 * sd, 2.5 * step);
  const xRange = [centre - reach, centre + reach];
  const yMax = Math.max(density(centre), Math.max(...probabilities) / step) * 1.1;
  const p = plot(ui.sum, { xRange, yMax, xTitle: "S = X₁ + … + Xₙ", yTitle: "Density", height: 250 });
  ui.sum.querySelector("svg").append(hatch("approximation-hatch"));
  const radius = windowRadius();
  for (const { k } of currentEvent().sides) {
    const left = p.x(value(k - radius - .5)), right = p.x(value(k + radius + .5));
    p.add("rect", { class: "window", x: left, width: right - left, y: p.top, height: p.bottom - p.top });
  }
  drawMarks(p.add, {
    ...p, view: xRange, pattern: "approximation-hatch", curve: curvePath(p, xRange, density),
    ks: [Math.floor((xRange[0] - lowest) / step), Math.ceil((xRange[1] - lowest) / step)],
  });
  main = { ...p, xRange };
}

let panels = []; // geometry of the magnified parts, for the tooltip

// One magnified part around each limit
function renderZoom() {
  const width = ui.zoom.clientWidth, height = ZOOM_HEIGHT;
  const count = events[chosen("event")].length, radius = windowRadius();
  const gap = 16, panelWidth = (width - (count - 1) * gap) / count;
  const top = 34, bottom = height - 26;
  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "img", "aria-label": "Magnified limits" });
  svg.append(hatch("approximation-zoom-hatch"));
  panels = currentEvent().sides.map((side, i) => {
    const left = i * (panelWidth + gap), right = left + panelWidth;
    const view = [value(side.k - radius - .5), value(side.k + radius + .5)];
    const x = v => left + ((v - view[0]) / (view[1] - view[0])) * panelWidth;
    let peak = density(clamp(centre, ...view));
    for (let k = side.k - radius; k <= side.k + radius; k++) peak = Math.max(peak, (probabilities[k] ?? 0) / step);
    const y = v => bottom - (v / peak) * (bottom - top);

    const clip = el("clipPath", { id: `approximation-panel-${i}` });
    clip.append(el("rect", { x: left, y: 0, width: panelWidth, height }));
    const marks = el("g", { "clip-path": `url(#approximation-panel-${i})` });
    marks.append(el("rect", { class: "window", x: left, y: 0, width: panelWidth, height: bottom }));
    svg.append(clip, marks);
    drawMarks((tag, attrs) => marks.append(el(tag, attrs)), {
      x, y, view, pattern: "approximation-zoom-hatch", ks: [side.k - radius, side.k + radius],
      curve: curvePath({ left, right, y }, view, density),
    });
    svg.append(el("line", { class: "axis", x1: left, x2: right, y1: bottom, y2: bottom }));
    for (let k = side.k - radius; k <= side.k + radius; k++) {
      const node = el("text", { x: x(value(k)), y: bottom + 17, "text-anchor": "middle" }, number(value(k)));
      if (k === side.k) node.setAttribute("class", "title");
      svg.append(node);
    }
    const label = el("text", { class: "part", x: x(side.at) + 6, y: 20 },
      number(value(side.k) + Math.round(shift) * side.sign * step / 2));
    svg.append(label);
    return { left, right, view };
  });
  ui.zoom.querySelector("svg")?.remove();
  ui.zoom.prepend(svg);
}

const math = content => `<math displaystyle="true">${content}</math>`;
const mi = v => `<mi>${v}</mi>`;
const mn = v => `<mn>${v}</mn>`;
const mo = v => `<mo>${v}</mo>`;
const rounded = v => v <= -0.005 ? `<mrow>${mo("−")}${mn((-v).toFixed(2))}</mrow>` : mn(Math.abs(v).toFixed(2));
const signed = v => v < 0 ? `<mrow>${mo("(")}${mo("−")}${mn(number(-v))}${mo(")")}</mrow>` : mn(number(v));
const plain = v => v < 0 ? `<mrow>${mo("−")}${mn(number(-v))}</mrow>` : mn(number(v));

function renderRules() {
  const name = chosen("event"), sides = events[name];
  const values = sides.map((_, i) => value(limits[i]));
  const condition = {
    le: () => mi("S") + mo("≤") + plain(values[0]),
    lt: () => mi("S") + mo("&lt;") + plain(values[0]),
    ge: () => mi("S") + mo("≥") + plain(values[0]),
    gt: () => mi("S") + mo("&gt;") + plain(values[0]),
    between: () => plain(values[0]) + mo("≤") + mi("S") + mo("≤") + plain(values[1]),
  }[name]();
  const { first, last } = currentEvent();
  let exact = 0;
  for (let k = first; k <= last; k++) exact += probabilities[k];

  const moment = (letter, one, all) => math(`${mi(letter)}${mo("(")}${mi("S")}${mo(")")}${mo("=")}${mn(n)}${mo("·")}`
    + `${signed(Number(one.toFixed(4)))}${mo(Number(one.toFixed(4)) === Number(one.toFixed(9)) ? "=" : "≈")}${plain(Number(all.toFixed(2)))}`);
  ui.moments.innerHTML = moment("E", mean, centre) + moment("V", variance, n * variance);

  const probability = `${mi("P")}${mo("(")}${condition}${mo(")")}`;
  ui.exact.innerHTML = math(probability + mo("≈") + mn(exact.toFixed(4)));

  const phi = content => `${mi("Φ")}<mrow>${mo("(")}${content}${mo(")")}</mrow>`;
  // P = Φ(upper) − Φ(lower), where a missing upper limit gives 1
  const combine = parts => {
    const upper = sides.findIndex(side => side.upper), lower = sides.findIndex(side => !side.upper);
    return (upper < 0 ? mn(1) : parts[upper]) + (lower < 0 ? "" : mo("−") + parts[lower]);
  };
  for (const [row, corrected] of [[ui.off, 0], [ui.on, 1]]) {
    const z = sides.map((side, i) => (values[i] + corrected * side.sign * step / 2 - centre) / sd);
    const fractions = sides.map((side, i) => phi(`<mfrac><mrow>${plain(values[i])}`
      + (corrected ? mo(side.sign > 0 ? "+" : "−") + mn(number(step / 2)) : "")
      + `${mo("−")}${signed(Number(centre.toFixed(2)))}</mrow>${mn(sd.toFixed(2))}</mfrac>`));
    const result = sides.reduce((sum, side, i) => sum + (side.upper ? normalCdf(z[i]) : -normalCdf(z[i])),
      sides.some(side => side.upper) ? 0 : 1);
    // Parts, so that the line can break between them on a narrow screen
    row.innerHTML = math(combine(fractions))
      + math(mo("≈") + combine(z.map(v => phi(rounded(v)))))
      + math(mo("≈") + mn(result.toFixed(4)));
  }
  const on = chosen("correction") === "on";
  ui.onRow.classList.toggle("inactive", !on);
  ui.offRow.classList.toggle("inactive", on);
}

function draw() {
  renderSum();
  renderZoom();
}

function render() {
  ui.bGroup.style.visibility = chosen("event") === "between" ? "" : "hidden";
  ["a", "b"].forEach((name, i) => {
    ui[name].value = ui[`${name}Box`].value = value(limits[i]);
  });
  draw();
  renderRules();
  tooltip.hidden = true;
}

function correct() {
  cancelAnimationFrame(frame);
  renderRules();
  const from = shift, to = chosen("correction") === "on" ? 1 : 0;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    shift = to;
    return draw();
  }
  const start = performance.now();
  const move = now => {
    const t = clamp((now - start) / DURATION, 0, 1);
    shift = from + (to - from) * t * t * (3 - 2 * t);
    draw();
    if (t < 1) frame = requestAnimationFrame(move);
  };
  frame = requestAnimationFrame(move);
}

// The tooltip names the sum under the pointer, in either plot.
const tooltip = document.createElement("div");
tooltip.className = "tooltip";
tooltip.hidden = true;

function showProbability(container, px, geometry) {
  tooltip.hidden = true;
  if (!geometry || px < geometry.left || px > geometry.right) return;
  const { left, right } = geometry, [lo, hi] = geometry.view ?? geometry.xRange;
  const k = Math.round((lo + ((px - left) / (right - left)) * (hi - lo) - lowest) / step);
  if (!(probabilities[k] > 0)) return;
  container.append(tooltip);
  tooltip.hidden = false;
  tooltip.textContent = `P(S = ${number(value(k))}) ≈ ${probabilities[k].toFixed(4)}`;
  const w = tooltip.offsetWidth;
  tooltip.style.left = `${clamp(px - w / 2, 0, container.clientWidth - w)}px`;
}

const pointerX = (e, container) => e.clientX - container.getBoundingClientRect().left;
let dragged = -1; // the limit that follows the pointer

function dragTo(px) {
  const { left, right, xRange } = main;
  const v = xRange[0] + ((px - left) / (right - left)) * (xRange[1] - xRange[0]);
  setLimit(dragged, (v - lowest) / step);
}
ui.sum.addEventListener("pointerdown", e => {
  const px = pointerX(e, ui.sum);
  if (e.button !== 0 || px < main.left || px > main.right) return;
  const distances = events[chosen("event")].map((_, i) => Math.abs(main.x(value(limits[i])) - px));
  dragged = distances.indexOf(Math.min(...distances));
  // Equal limits part in the direction of the pointer.
  if (distances[0] === distances[1] && px > main.x(value(limits[1]))) dragged = 1;
  ui.sum.setPointerCapture(e.pointerId);
  dragTo(px);
});
ui.sum.addEventListener("pointermove", e => {
  const px = pointerX(e, ui.sum);
  if (dragged >= 0) dragTo(px);
  else showProbability(ui.sum, px, main);
});
for (const type of ["pointerup", "pointercancel"]) ui.sum.addEventListener(type, () => { dragged = -1; });
const showInPanel = e => {
  const px = pointerX(e, ui.zoom);
  showProbability(ui.zoom, px, panels.find(panel => px >= panel.left && px <= panel.right));
};
ui.zoom.addEventListener("pointermove", showInPanel);
ui.zoom.addEventListener("click", showInPanel);
for (const container of [ui.sum, ui.zoom])
  container.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") tooltip.hidden = true; });

ui.dist.addEventListener("change", update);
for (const slider of [ui.p, ui.n]) slider.addEventListener("input", update);
ui.nBox.addEventListener("change", () => {
  if (ui.nBox.value) ui.n.value = ui.nBox.value; // the slider rounds and limits it
  update();
});
["a", "b"].forEach((name, i) => {
  ui[name].addEventListener("input", () => setLimit(i, (Number(ui[name].value) - lowest) / step));
  const box = ui[`${name}Box`];
  box.addEventListener("change", () => setLimit(i, box.value ? (Number(box.value) - lowest) / step : NaN));
});
for (const radio of root.querySelectorAll('input[name="approximation-event"]'))
  radio.addEventListener("change", () => {
    if (limits[1] < limits[0]) limits[1] = limits[0];
    render();
  });
for (const radio of root.querySelectorAll('input[name="approximation-correction"]')) radio.addEventListener("change", correct);

// Browsers may restore earlier control values on reload, so read them here.
shift = chosen("correction") === "on" ? 1 : 0;
positions = [-.5, 1];
update();

let width = ui.sum.clientWidth;
new ResizeObserver(() => {
  if (ui.sum.clientWidth === width) return;
  width = ui.sum.clientWidth;
  renderSummand();
  render();
}).observe(ui.sum);
