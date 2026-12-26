const DURATION = 700; // of the move between the two layouts, in ms
const COUNT_HEIGHT = 20; // the size written above a case
const AXIS_HEIGHT = 74;  // the case names, brackets and title below the cases

const root = document.getElementById("complement");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;
const chosen = name => root.querySelector(`input[name="complement-${name}"]:checked`).value;
const context = ui.canvas.getContext("2d");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let n, k, m;
let outcomes = []; // the n^k sequences, in lexicographic order, with their positions x and y
let cases = [];    // { name, formula, outcomes, inEvent }, those of the complement first
let size;          // the cells: { w, h, gap, font }, where font is 0 if they carry no digits
let height;
let progress = 1;  // of the current move
let frame = 0;
let picked = null; // the outcome under the pointer

const math = content => `<math displaystyle="true">${content}</math>`;
const mi = v => `<mi>${v}</mi>`;
const mn = v => `<mn>${v}</mn>`;
const mo = v => `<mo>${v}</mo>`;
const equals = mo("="), minus = mo("−"), times = mo("·"), plus = mo("+");
const power = (base, exponent) => exponent === 1 ? mn(base) : `<msup>${mn(base)}${mn(exponent)}</msup>`;
const binomial = (top, bottom) =>
  `<mrow>${mo("(")}<mfrac linethickness="0">${mn(top)}${mn(bottom)}</mfrac>${mo(")")}</mrow>`;
const cardinality = event => `${mo("|")}${event}${mo("|")}`;
// n(n − 1)⋯, with `factors` factors; it is 0 when factors > n
const falling = factors => Array.from({ length: factors }, (_, i) => mn(n - i)).join(times);

// The cases by the number of outcomes equal to n.
function topCases() {
  return Array.from({ length: k + 1 }, (_, j) => ({
    name: String(j),
    formula: j === 0 ? power(n - 1, k) : j === k ? mn(1) : binomial(k, j) + times + power(n - 1, k - j),
    has: s => s.filter(v => v === n).length === j,
    inEvent: j >= m,
  }));
}

// The cases by how many times each value occurs, such as 2, 1, 1.
function equalCases() {
  const patterns = {
    2: { xy: falling(2), xx: mn(n) },
    3: { xyz: falling(3), xxy: binomial(3, 2) + times + falling(2), xxx: mn(n) },
    4: {
      xyzw: falling(4),
      xxyz: binomial(4, 2) + times + falling(3),
      xxyy: binomial(4, 2) + times + binomial(n, 2),
      xxxy: binomial(4, 3) + times + falling(2),
      xxxx: mn(n),
    },
  }[k];
  const multiplicities = s => [...new Set(s)].map(v => s.filter(u => u === v).length).sort().join();
  return Object.entries(patterns).map(([name, formula], i) => ({
    name,
    formula,
    has: s => multiplicities(s) === multiplicities([...name]),
    inEvent: i > 0,
  }));
}

function sortIntoCases() {
  cases = chosen("event") === "top" ? topCases() : equalCases();
  for (const c of cases) c.outcomes = [];
  for (const outcome of outcomes) {
    outcome.case = cases.find(c => c.has(outcome.values));
    outcome.case.outcomes.push(outcome);
  }
}

// The last two elements give the column and the row in an n × n block. An
// earlier element gives the block, and two of them its column and row.
function gridShape(width) {
  const compact = width < 500;
  const blockGap = compact ? 6 : 12;
  const font = compact ? 11 : 13;
  const labelled = k * (compact ? 6.5 : 8) + (compact ? 6 : 8);
  let perRow = k === 2 ? 1 : k === 4 ? n : n === 4 ? 2 : Math.min(n, 3);
  const cellWidth = () => (width - (perRow - 1) * blockGap) / (perRow * n);
  if (k === 3 && cellWidth() < labelled) perRow = 2;
  const w = Math.min(cellWidth(), labelled + 8);
  const blocks = n ** (k - 2), rows = Math.ceil(blocks / perRow);
  if (w >= labelled) size = { w, h: compact ? 24 : 28, gap: compact ? 2 : 4, font };
  else size = { w: Math.min(w, 13), h: Math.min(w, 13), gap: w < 10 ? 1 : 2, font: 0 };
  return { perRow, rows, blockGap, height: rows * (n * size.h + blockGap) - blockGap };
}

function gridPositions(width, shape) {
  const { w, h } = size, { perRow, blockGap } = shape;
  const left = (width - perRow * (n * w + blockGap) + blockGap) / 2;
  return outcomes.map((_, i) => {
    const block = Math.floor(i / n ** 2);
    return [
      left + (block % perRow) * (n * w + blockGap) + (i % n) * w,
      Math.floor(block / perRow) * (n * h + blockGap) + (Math.floor(i / n) % n) * h,
    ];
  });
}

// One block of cells for each case, on a common baseline and at most `rows`
// high. Every cell keeps its size, so areas stay proportional to counts.
function placeCases(width, gridHeight) {
  const { w, h } = size;
  const compact = width < 500;
  const least = compact ? 34 : 48, gap = compact ? 8 : 20;
  let rows = Math.max(1, Math.floor(gridHeight / h)), total;
  for (; ; rows++) {
    for (const c of cases) {
      c.columns = Math.max(1, Math.ceil(c.outcomes.length / rows));
      c.width = Math.max(least, c.columns * w);
    }
    total = cases.reduce((sum, c) => sum + c.width + gap, -gap);
    if (total <= width || cases.every(c => c.columns === 1)) break;
  }
  const tallest = Math.max(...cases.map(c => Math.ceil(c.outcomes.length / c.columns))) * h;
  let x = (width - total) / 2;
  for (const c of cases) {
    c.left = x;
    x += c.width + gap;
  }
  return COUNT_HEIGHT + tallest;
}

function casePositions(baseline) {
  const { w, h } = size;
  const positions = new Map();
  for (const c of cases) {
    const left = c.left + (c.width - c.columns * w) / 2;
    c.top = baseline - Math.ceil(c.outcomes.length / c.columns) * h;
    c.outcomes.forEach((outcome, i) =>
      positions.set(outcome, [left + (i % c.columns) * w, baseline - (Math.floor(i / c.columns) + 1) * h]));
  }
  return outcomes.map(outcome => positions.get(outcome));
}

let baseline;

// Finds the position of every cell, and moves the cells there if `animate`.
function arrange(animate) {
  const width = ui.plot.clientWidth;
  const shape = gridShape(width);
  baseline = placeCases(width, shape.height);
  // Room for both layouts, so that the page stays still when they alternate.
  height = Math.ceil(Math.max(shape.height, baseline + AXIS_HEIGHT));
  const byCase = casePositions(baseline);
  const targets = chosen("layout") === "cases" ? byCase : gridPositions(width, shape);
  outcomes.forEach((outcome, i) => {
    outcome.from = animate ? [outcome.x, outcome.y] : targets[i];
    outcome.to = targets[i];
  });

  const ratio = devicePixelRatio || 1;
  ui.canvas.style.width = `${width}px`;
  ui.canvas.style.height = `${height}px`;
  ui.canvas.width = Math.round(width * ratio);
  ui.canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);

  cancelAnimationFrame(frame);
  pick(null);
  if (!animate || reducedMotion.matches) return move(1);
  const start = performance.now();
  const step = now => {
    const t = Math.min(1, Math.max(0, (now - start) / DURATION));
    move(t);
    if (t < 1) frame = requestAnimationFrame(step);
  };
  move(0);
  frame = requestAnimationFrame(step);
}

function move(t) {
  progress = t;
  const s = t * t * (3 - 2 * t);
  for (const outcome of outcomes) {
    outcome.x = outcome.from[0] + s * (outcome.to[0] - outcome.from[0]);
    outcome.y = outcome.from[1] + s * (outcome.to[1] - outcome.from[1]);
  }
  draw();
}

function draw() {
  const style = getComputedStyle(root);
  const colour = name => style.getPropertyValue(name).trim();
  const text = colour("--text"), muted = colour("--muted");
  const event = colour("--series-1"), rest = colour("--neutral");
  const { w, h, gap, font } = size;
  context.clearRect(0, 0, ui.plot.clientWidth, height);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineWidth = 1;
  for (const outcome of outcomes) {
    const { x, y } = outcome;
    const strength = picked && picked.case !== outcome.case ? .3 : 1;
    context.fillStyle = context.strokeStyle = outcome.case.inEvent ? event : rest;
    context.beginPath();
    if (font) context.roundRect(x + gap / 2 + .5, y + gap / 2 + .5, w - gap - 1, h - gap - 1, 4);
    else context.rect(x + gap / 2, y + gap / 2, w - gap, h - gap);
    context.globalAlpha = strength * (font ? .2 : .7);
    context.fill();
    if (font) {
      context.globalAlpha = strength * .65;
      context.stroke();
      context.globalAlpha = strength;
      context.fillStyle = text;
      context.font = `${font}px ${style.fontFamily}`;
      context.fillText(outcome.values.join(""), x + w / 2, y + h / 2 + 1);
    }
    if (outcome === picked) {
      context.globalAlpha = 1;
      context.strokeStyle = text;
      context.stroke();
    }
  }
  if (chosen("layout") === "cases") drawAxis(progress, style.fontFamily, text, muted, colour("--axis"));
  context.globalAlpha = 1;
}

function drawAxis(alpha, family, text, muted, axis) {
  context.globalAlpha = alpha;
  for (const c of cases) {
    const middle = c.left + c.width / 2;
    context.font = `13px ${family}`;
    context.fillStyle = text;
    context.fillText(c.outcomes.length, middle, c.top - 9);
    context.font = `12px ${family}`;
    context.fillStyle = muted;
    context.fillText(c.name, middle, baseline + 12);
  }
  // A bracket under the cases of each event
  for (const inEvent of [false, true]) {
    const group = cases.filter(c => c.inEvent === inEvent);
    const left = group[0].left, last = group.at(-1), right = last.left + last.width;
    const middle = (left + right) / 2, y = baseline + 26;
    context.strokeStyle = axis;
    context.beginPath();
    context.moveTo(left + .5, y - 3.5);
    context.lineTo(left + .5, y + .5);
    context.lineTo(right - .5, y + .5);
    context.lineTo(right - .5, y - 3.5);
    context.stroke();
    context.fillStyle = text;
    context.font = `italic 14px ${family}`;
    context.fillText("A", middle, y + 14);
    if (inEvent) continue;
    context.font = `10px ${family}`;
    context.fillText("c", middle + 8, y + 9);
  }
  context.font = `13px ${family}`;
  context.fillText(chosen("event") === "top" ? `Number of ${n}s` : "Values, in any order",
    ui.plot.clientWidth / 2, baseline + 64);
}

function count() {
  const inside = cases.filter(c => c.inEvent), outside = cases.filter(c => !c.inEvent);
  const add = list => list.reduce((sum, c) => sum + c.outcomes.length, 0);
  const formulas = list => list.map(c => c.formula).join(plus);
  const counts = list => list.map(c => mn(c.outcomes.length)).join(plus);
  const bracketed = (list, content) => list.length > 1 ? mo("(") + content + mo(")") : content;
  const a = mi("A"), ac = `<msup>${mi("A")}${mi("c")}</msup>`;
  const all = outcomes.length, favourable = add(inside);

  // Two parts, so that the line can break between them on a narrow screen
  ui.direct.innerHTML = math(cardinality(a) + equals + formulas(inside))
    + math(equals + (inside.length > 1 ? counts(inside) + equals : "") + mn(favourable));
  ui.complement.innerHTML = math(cardinality(a) + equals + power(n, k) + minus + bracketed(outside, formulas(outside)))
    + math(equals + mn(all) + minus + bracketed(outside, counts(outside)) + equals + mn(favourable));
  const p = event => `${mi("P")}${mo("(")}${event}${mo(")")}`;
  const fraction = top => `<mfrac>${mn(top)}${mn(all)}</mfrac>`;
  const value = favourable / all;
  ui.probability.innerHTML = math(p(a) + equals + mn(1) + minus + p(ac))
    + math(equals + mn(1) + minus + fraction(all - favourable) + equals + fraction(favourable)
      + mo(Number(value.toFixed(3)) === value ? "=" : "≈") + mn(value.toFixed(3)));
  ui.canvas.setAttribute("aria-label", `${favourable} of ${all} outcomes`);
}

function build() {
  n = Number(ui.n.value);
  k = Number(ui.k.value);
  ui.m.max = k; // the browser lowers the value if needed
  m = Number(ui.m.value);
  ui.nOut.textContent = ui.top.textContent = n;
  ui.kOut.textContent = k;
  ui.mOut.textContent = m;
  ui.mLabel.style.visibility = chosen("event") === "top" ? "" : "hidden";
  if (outcomes.length !== n ** k || outcomes[0].values.length !== k) {
    let sequences = [[]];
    for (let i = 0; i < k; i++)
      sequences = sequences.flatMap(s => Array.from({ length: n }, (_, v) => [...s, v + 1]));
    outcomes = sequences.map(values => ({ values }));
  }
  sortIntoCases();
  arrange(false);
  count();
}

// Marks the case of an outcome, and names the outcome if its cell cannot.
function pick(outcome) {
  if (outcome === picked) return;
  picked = outcome;
  draw();
  ui.tooltip.hidden = !outcome || size.font > 0;
  if (ui.tooltip.hidden) return;
  ui.tooltip.textContent = outcome.values.join("");
  const left = outcome.x + size.w / 2 - ui.tooltip.offsetWidth / 2;
  ui.tooltip.style.left = `${Math.max(0, Math.min(ui.plot.clientWidth - ui.tooltip.offsetWidth, left))}px`;
  const above = outcome.y - ui.tooltip.offsetHeight - 4;
  ui.tooltip.style.top = `${above < 0 ? outcome.y + size.h + 4 : above}px`;
}

function pickAt(e) {
  if (progress < 1) return;
  const box = ui.canvas.getBoundingClientRect();
  const x = e.clientX - box.left, y = e.clientY - box.top;
  pick(outcomes.find(o => x >= o.x && x < o.x + size.w && y >= o.y && y < o.y + size.h) ?? null);
}
ui.canvas.addEventListener("pointermove", pickAt);
ui.canvas.addEventListener("click", pickAt);
ui.canvas.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") pick(null); });

for (const radio of root.querySelectorAll('input[name="complement-event"]')) radio.addEventListener("change", build);
for (const radio of root.querySelectorAll('input[name="complement-layout"]'))
  radio.addEventListener("change", () => arrange(true));
for (const slider of [ui.n, ui.k, ui.m]) slider.addEventListener("input", build);

// Browsers may restore earlier control values on reload, so read them here.
build();

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
let width = ui.plot.clientWidth;
new ResizeObserver(() => {
  if (ui.plot.clientWidth === width) return;
  width = ui.plot.clientWidth;
  arrange(false);
}).observe(ui.plot);
