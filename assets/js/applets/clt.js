import { distributions, normalPdf } from "../distributions.js";
import { plot, curvePath } from "../plot.js";

const MAX_SAMPLES = 20000;
const BINS_PER_SE = 6;
const Z_RANGE = [-5, 5];
const X_BAR = "x\u0304";

const root = document.getElementById("clt");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;
const addButtons = [...root.querySelectorAll("[data-add]")];

for (const [key, d] of Object.entries(distributions)) ui.dist.add(new Option(d.name, key));

let dist, n, se, bins;
let counts = new Map(); // bin index -> number of sample means
let total = 0;          // sample means drawn so far
let target = 1000;      // sample means asked for
let lastSample = null;  // shown after +1
let jitter = [];
let frame = 0;

// Bins have edges start + k * width. The means of a discrete variable lie on a
// lattice with spacing 1/n, so there each bin covers a whole number of lattice
// points and has its edges halfway between them.
function makeBins() {
  if (dist.pmf) {
    const perBin = Math.max(1, Math.round((se * n) / BINS_PER_SE));
    const minSum = n * dist.pmf[0][0];
    return {
      width: perBin / n,
      start: (minSum - 0.5) / n,
      index: sum => Math.floor((sum - minSum) / perBin),
      single: perBin === 1,
    };
  }
  const perUnit = Math.ceil(BINS_PER_SE / se);
  return { width: 1 / perUnit, start: 0, index: sum => Math.floor((sum / n) * perUnit), single: false };
}

function draw(times) {
  for (let i = 0; i < times; i++) {
    let sum = 0;
    for (let j = 0; j < n; j++) sum += dist.sample();
    record(sum);
  }
}

function record(sum) {
  const k = bins.index(sum);
  counts.set(k, (counts.get(k) || 0) + 1);
  total++;
}

// Start over with the current settings and as many samples as before.
function restart() {
  cancelAnimationFrame(frame);
  dist = distributions[ui.dist.value];
  n = Number(ui.n.value);
  se = dist.sd / Math.sqrt(n);
  bins = makeBins();
  counts = new Map();
  total = 0;
  lastSample = null;
  draw(target);
  render();
}

function addSamples(k) {
  cancelAnimationFrame(frame);
  draw(target - total); // finish an interrupted animation
  target = Math.min(MAX_SAMPLES, target + k);
  if (k === 1) {
    lastSample = Array.from({ length: n }, dist.sample);
    jitter = lastSample.map(() => Math.random());
    record(lastSample.reduce((a, b) => a + b, 0));
    render();
    return;
  }
  lastSample = null;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const perFrame = still ? k : Math.ceil(k / 30);
  const step = () => {
    draw(Math.min(perFrame, target - total));
    render();
    if (total < target) frame = requestAnimationFrame(step);
  };
  step();
}

function renderPopulation() {
  const discrete = Boolean(dist.pmf);
  const peak = discrete
    ? Math.max(...dist.pmf.map(([, p]) => p))
    : Math.max(...Array.from({ length: 501 }, (_, i) => dist.pdf(dist.view[0] + (i / 500) * (dist.view[1] - dist.view[0]))));
  const strip = 34; // sample points above, their mean below
  const p = plot(ui.pop, {
    xRange: dist.view, yMax: peak * 1.1, xTitle: "x",
    yTitle: discrete ? "Probability" : "Density", height: 212, strip,
  });
  if (discrete) {
    for (const [v, prob] of dist.pmf)
      p.add("rect", { class: "mass", x: p.x(v) - 6, width: 12, y: p.y(prob), height: p.bottom - p.y(prob) });
  } else {
    p.add("path", { class: "population", d: curvePath(p, dist.view, dist.pdf) });
  }
  ui.popLegend.style.visibility = lastSample ? "visible" : "hidden";
  if (lastSample) {
    lastSample.forEach((v, i) =>
      p.add("circle", { class: "sample", r: 3, cx: p.x(v), cy: p.bottom + 5 + jitter[i] * 11 }));
    const mean = lastSample.reduce((a, b) => a + b, 0) / n;
    p.add("circle", { class: "mean", r: 6, cx: p.x(mean), cy: p.bottom + 26 });
  }
}

let hover = null; // geometry of the last histogram, for the tooltip

function renderMeans() {
  const z = root.querySelector("[name=clt-scale]:checked").value === "z";
  const toAxis = v => (z ? (v - dist.mean) / se : v);
  const unit = z ? se : 1; // densities scale by the standard error
  const xRange = z ? Z_RANGE : dist.view;
  const normal = z ? v => normalPdf(v) : v => normalPdf(v, dist.mean, se);
  const density = count => (count / (total * bins.width)) * unit;

  const tallest = total ? density(Math.max(...counts.values())) : 0;
  const yMax = Math.max(normalPdf(0) / (z ? 1 : se), tallest) * 1.1;
  const p = plot(ui.means, {
    xRange, yMax, yTitle: "Density",
    xTitle: z ? `(${X_BAR} − μ) / (σ/√n)` : X_BAR,
  });

  let d = "";
  for (const [k, count] of counts) {
    const lo = p.x(toAxis(bins.start + k * bins.width));
    const hi = p.x(toAxis(bins.start + (k + 1) * bins.width));
    const gap = hi - lo > 5 ? 1 : 0;
    d += `M${(lo + gap / 2).toFixed(2)},${p.bottom}V${p.y(density(count)).toFixed(2)}H${(hi - gap / 2).toFixed(2)}V${p.bottom}Z`;
  }
  p.add("path", { class: "bars", d });
  p.add("path", { class: "curve", d: curvePath(p, xRange, normal) });

  ui.barKey.innerHTML = z ? "(<i>x̄</i> − <i>μ</i>) / (<i>σ</i>/√<i>n</i>)" : "<i>x̄</i>";
  ui.curveKey.innerHTML = z ? "N(0, 1)" : "N(<i>μ</i>, <i>σ</i>²/<i>n</i>)";
  hover = { p, xRange, z, density };
}

function render() {
  ui.nOut.textContent = n;
  ui.count.textContent = total;
  for (const b of addButtons) b.disabled = target >= MAX_SAMPLES;
  renderPopulation();
  renderMeans();
  tooltip.hidden = true;
}

const tooltip = document.createElement("div");
tooltip.className = "tooltip";
tooltip.hidden = true;
ui.means.append(tooltip);

ui.means.addEventListener("pointermove", e => {
  const { p, xRange, z, density } = hover;
  const px = e.clientX - ui.means.getBoundingClientRect().left;
  const v = xRange[0] + ((px - p.left) / (p.right - p.left)) * (xRange[1] - xRange[0]);
  const k = Math.floor(((z ? dist.mean + v * se : v) - bins.start) / bins.width);
  const count = counts.get(k);
  tooltip.hidden = !count || px < p.left || px > p.right;
  if (tooltip.hidden) return;
  const show = u => (z ? (u - dist.mean) / se : u).toFixed(z || bins.width > 0.05 ? 2 : 3).replace("-", "−");
  const lo = bins.start + k * bins.width;
  const where = bins.single ? show(lo + bins.width / 2) : `${show(lo)} – ${show(lo + bins.width)}`;
  tooltip.textContent = `${where}: ${density(count).toFixed(3)}`;
  const w = tooltip.offsetWidth;
  tooltip.style.left = `${Math.min(p.right - w, Math.max(p.left, px - w / 2))}px`;
});
ui.means.addEventListener("pointerleave", () => { tooltip.hidden = true; });

ui.dist.addEventListener("change", restart);
ui.n.addEventListener("input", restart);
for (const b of addButtons) b.addEventListener("click", () => addSamples(Number(b.dataset.add)));
ui.reset.addEventListener("click", () => { target = 0; restart(); });
for (const r of root.querySelectorAll("[name=clt-scale]")) r.addEventListener("change", renderMeans);

restart(); // browsers may restore earlier control values on reload

let width = ui.means.clientWidth;
new ResizeObserver(() => {
  if (ui.means.clientWidth === width) return;
  width = ui.means.clientWidth;
  render();
}).observe(ui.means);
