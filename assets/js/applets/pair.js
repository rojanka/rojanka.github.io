// Two independent discrete variables. Every pair of values is a cell, and its
// probability is the product of the two marginal probabilities. In the layout
// "area" the sides of a cell are these two probabilities, so that its area is
// the product; in the layout "table" the cells are equally large.
//
// Po and Geo take infinitely many values. The first ones get a cell each, and
// the rest share a last row or column, "≥ k", with its exact probability.
// Inside it every value still has its own strip, so the event is drawn exactly.

import { el } from "../plot.js";

const MOST = 8;         // values with a cell of their own, if there are infinitely many
const SMALL_TAIL = 0.01; // they stop earlier when the rest is less probable than this
const NEGLIGIBLE = 1e-10; // the values beyond this tail probability are dropped
const LONGEST_SUM = 6;  // terms written out below the plot
const DURATION = 600;   // of the move between the two layouts, in ms

const root = document.getElementById("pair");
const collect = parent => Object.fromEntries([...parent.querySelectorAll("[data-el]")].map(node => [node.dataset.el, node]));
const ui = collect(root);
const chosen = name => root.querySelector(`input[name="pair-${name}"]:checked`).value;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

/* Distributions */

const choose = (n, k) => {
  if (k < 0 || k > n) return 0;
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return c;
};

// The values of p for Bin and Geo: multiples of 0.05, and the thirds.
const chances = [...Array.from({ length: 19 }, (_, i) => [(i + 1) / 20, ((i + 1) / 20).toFixed(2)]), [1 / 3, "1/3"], [2 / 3, "2/3"]]
  .sort((a, b) => a[0] - b[0]);
const chanceIndex = p => chances.findIndex(([value]) => Math.abs(value - p) < 1e-9);

const upTo = (n, f) => Array.from({ length: n + 1 }, (_, k) => [k, f(k)]);

function infinite(first, ratio) {
  const pmf = [];
  for (let k = 0, p = first, rest = 1; rest > NEGLIGIBLE; k++) {
    pmf.push([k, p]);
    rest -= p;
    p *= ratio(k + 1);
  }
  return pmf;
}

const kinds = {
  bin: { controls: ["n", "p"], pmf: s => upTo(s.n, k => choose(s.n, k) * s.p ** k * (1 - s.p) ** (s.n - k)) },
  hyp: {
    controls: ["N", "n", "p"],
    pmf: s => upTo(s.n, k => (choose(s.successes, k) * choose(s.N - s.successes, s.n - k)) / choose(s.N, s.n)),
  },
  po: { controls: ["lambda"], infinite: true, pmf: s => infinite(Math.exp(-s.lambda), k => s.lambda / k) },
  geo: { controls: ["p"], infinite: true, pmf: s => infinite(s.p, () => 1 - s.p) },
  table: { controls: ["table"], pmf: s => s.table },
};

// One variable: its controls, and the groups of values that they give. A group
// is one value, or the last one of an infinite distribution, "≥ k".
function variable(name, state) {
  const box = root.querySelector(`[data-variable="${name}"]`);
  const controls = collect(box);
  const self = { name, values: [], probs: [], groups: [] };

  const fields = state.table.map(([value, p], i) => {
    const pair = document.createElement("div");
    const field = (attributes, label) => {
      const input = Object.assign(document.createElement("input"), { type: "number", autocomplete: "off", ...attributes });
      input.setAttribute("aria-label", `${label} ${i + 1}, ${name}`);
      input.addEventListener("input", update);
      input.addEventListener("change", showTable);
      pair.append(input);
      return input;
    };
    const fields = [field({ min: -9, max: 9, step: 1, value }, "Value"), field({ min: 0, max: 1, step: 0.05, value: p }, "Probability")];
    controls.tableBox.append(pair);
    return fields;
  });
  const heads = document.createElement("div");
  const lower = name.toLowerCase();
  heads.innerHTML = `<span><i>${lower}</i></span><span><i>p<sub>${name}</sub></i>(<i>${lower}</i>)</span>`;
  controls.tableBox.prepend(heads);
  fields.at(-1)[1].disabled = true; // the last probability is what remains

  // Every field in its range, and the probabilities with the sum 1.
  function readTable() {
    let rest = 100;
    state.table = fields.map(([value, p], i) => {
      const share = i === fields.length - 1 ? rest : Math.max(0, Math.min(rest, Math.round(100 * Number(p.value))));
      rest -= share;
      return [Math.max(-9, Math.min(9, Math.round(Number(value.value)))), share / 100];
    });
    fields.at(-1)[1].value = state.table.at(-1)[1];
  }
  function showTable() {
    state.table.forEach(([value, p], i) => { fields[i][0].value = value; fields[i][1].value = p; });
  }

  function showControls() {
    const { controls: shown } = kinds[state.kind];
    for (const c of ["N", "n", "p", "lambda", "table"]) controls[`${c}Box`].hidden = !shown.includes(c);
    controls.kind.value = state.kind;
    if (state.kind === "hyp") {
      state.n = Math.min(state.n, state.N);
      controls.n.max = Math.min(6, state.N);
      controls.p.min = 1;
      controls.p.max = state.N - 1;
      controls.p.value = state.successes;
      const p = state.successes / state.N;
      controls.pOut.textContent = Number.isInteger(Math.round(1e6 * p) / 1e4) ? p.toFixed(2) : `${state.successes}/${state.N}`;
    } else {
      controls.n.max = 6;
      controls.p.min = 0;
      controls.p.max = chances.length - 1;
      controls.p.value = chanceIndex(state.p);
      controls.pOut.textContent = chances[chanceIndex(state.p)][1];
    }
    controls.N.value = controls.NOut.textContent = state.N;
    controls.n.value = controls.nOut.textContent = state.n;
    controls.lambda.value = state.lambda;
    controls.lambdaOut.textContent = state.lambda.toFixed(1);
  }

  function update() {
    if (state.kind === "table") readTable();
    showControls();
    // Equal values are merged, and impossible ones have no cell.
    const merged = new Map();
    for (const [value, p] of kinds[state.kind].pmf(state)) if (p > 0) merged.set(value, (merged.get(value) ?? 0) + p);
    const pmf = [...merged].sort((a, b) => a[0] - b[0]);
    self.values = pmf.map(([value]) => value);
    self.probs = pmf.map(([, p]) => p);
    let single = pmf.length, rest = 1;
    if (kinds[state.kind].infinite)
      for (single = 0; single < MOST && rest >= SMALL_TAIL; single++) rest -= self.probs[single];
    self.groups = self.values.slice(0, single).map((value, i) => ({ from: i, to: i + 1, p: self.probs[i], label: minus(value), relation: "=" }));
    if (single < pmf.length)
      self.groups.push({ from: single, to: pmf.length, p: rest, label: String(self.values[single]), relation: "≥" });
    render();
  }

  controls.kind.addEventListener("change", () => { state.kind = controls.kind.value; update(); });
  controls.N.addEventListener("input", () => {
    const p = state.successes / state.N;
    state.N = Number(controls.N.value);
    state.successes = Math.max(1, Math.min(state.N - 1, Math.round(p * state.N)));
    update();
  });
  controls.n.addEventListener("input", () => { state.n = Number(controls.n.value); update(); });
  controls.lambda.addEventListener("input", () => { state.lambda = Number(controls.lambda.value); update(); });
  controls.p.addEventListener("input", () => {
    if (state.kind === "hyp") state.successes = Number(controls.p.value);
    else state.p = chances[controls.p.value][0];
    update();
  });
  self.update = update;
  return self;
}

/* Events */

const relations = {
  "<": (a, b) => a < b, "≤": (a, b) => a <= b, "=": (a, b) => a === b, "≥": (a, b) => a >= b, ">": (a, b) => a > b,
};
const opposite = { "<": "≥", "≤": ">", "=": "≠", "≥": "<", ">": "≤" };
const marks = new Set(); // the marked cells, as pairs of group labels
const markOf = (gx, gy) => `${gx.relation}${gx.label},${gy.relation}${gy.label}`;

let c = 1;

// The event: contains(i, j) for the values with these indices, and its name in
// capitals (variables) or lower case (values).
function currentEvent() {
  const kind = chosen("event");
  if (kind === "marked") {
    const groupOf = axis => axis.groups.flatMap(g => Array(g.to - g.from).fill(g));
    const gx = groupOf(X), gy = groupOf(Y);
    return {
      marked: true,
      contains: (i, j) => marks.has(markOf(gx[i], gy[j])),
      name: () => mi("A"),
      complement: `<i>A</i><sup>c</sup>`,
      html: "<i>A</i>",
    };
  }
  const relation = chosen("relation"), holds = relations[relation];
  const left = { sum: (x, y) => x + y, order: x => x, square: x => x * x }[kind];
  const right = kind === "sum" ? () => c : (x, y) => y;
  const html = r => ({
    sum: `<i>X</i> + <i>Y</i> ${r} ${minus(c)}`, order: `<i>X</i> ${r} <i>Y</i>`, square: `<i>X</i><sup>2</sup> ${r} <i>Y</i>`,
  }[kind]);
  const name = (x, y) => ({
    sum: mi(x) + mo("+") + mi(y), order: mi(x), square: `<msup>${mi(x)}<mn>2</mn></msup>`,
  }[kind]) + mo(escaped(relation)) + (kind === "sum" ? `<mn>${minus(c)}</mn>` : mi(y));
  return {
    contains: (i, j) => holds(left(X.values[i], Y.values[j]), right(X.values[i], Y.values[j])),
    name,
    html: html(escaped(relation)),
    complement: html(escaped(opposite[relation])),
  };
}

/* Text */

const minus = v => String(v).replace("-", "−");
const escaped = r => r.replace("<", "&lt;").replace(">", "&gt;");
const mi = v => `<mi>${v}</mi>`;
const mo = v => `<mo>${v}</mo>`;
const P = event => `<i>P</i>(${event})`;
const isExact = (p, digits) => Math.abs(p - Number(p.toFixed(digits))) < 1e-9;
const equality = (p, digits) => (isExact(p, digits) ? "=" : "≈");
const short = p => (p < 0.0005 ? "<0.001" : p.toFixed(3));

function writeSum(event, cells) {
  const p = mass(event);
  const index = event.marked ? `${mo("(")}${mi("x")}${mo(",")}${mi("y")}${mo(")")}${mo("∈")}${mi("A")}` : event.name("x", "y");
  const pmf = v => `<msub>${mi("p")}${mi(v.toUpperCase())}</msub>${mo("(")}${mi(v)}${mo(")")}`;
  ui.sum.innerHTML = `<math displaystyle="true">${mi("P")}${mo("(")}${event.name("X", "Y")}${mo(")")}${mo("=")}`
    + `<munder>${mo("∑")}<mrow>${index}</mrow></munder>${pmf("x")}${pmf("y")}${mo(equality(p, 4))}<mn>${p.toFixed(4)}</mn></math>`;

  // The shorter of the event and its complement, as a sum of cells. A cell that
  // the event divides (in a row or column "≥ k") cannot be a term.
  const whole = cells.every(cell => cell.share === "all" || cell.share === "none");
  const inside = cells.filter(cell => cell.share === "all"), outside = cells.filter(cell => cell.share === "none");
  const direct = inside.length <= outside.length;
  const terms = direct ? inside : outside;
  ui.terms.innerHTML = "";
  if (!whole || terms.length === 0 || terms.length > LONGEST_SUM) return;
  const relation = terms.every(({ gx, gy }) => isExact(gx.p, 3) && isExact(gy.p, 3)) ? "=" : "≈";
  const sum = terms.map(({ gx, gy }, i) => {
    const open = i ? "+ " : direct ? "" : "(", close = direct || i < terms.length - 1 ? "" : ")";
    return `<span>${open}${short(gx.p)} · ${short(gy.p)}${close}</span>`;
  }).join(" ");
  ui.terms.innerHTML = direct
    ? `<span>${P(event.html)} ${relation}</span> ${sum}`
    : `<span>${P(event.html)} = 1 − ${P(event.complement)}</span> <span>${relation} 1 −</span> ${sum}`;
}

function mass(event) {
  let sum = 0;
  X.probs.forEach((px, i) => Y.probs.forEach((py, j) => { if (event.contains(i, j)) sum += px * py; }));
  // The dropped values can only make a certain event look slightly uncertain.
  return Math.min(1, sum);
}

/* Drawing */

let tableness = 0; // 0 in the layout "area", 1 in "table", and between them during a move
let frame = 0;
let picked = null; // the cell under the pointer, as [index of gx, index of gy]
let view = null;   // what the pointer needs to know about the last drawing

// The boundaries between the values, from 0 to 1.
function edges({ probs, groups }) {
  const out = [0];
  let sum = 0;
  groups.forEach((g, index) => {
    let inside = 0;
    const total = probs.slice(g.from, g.to).reduce((a, b) => a + b, 0);
    for (let i = g.from; i < g.to; i++) {
      sum += probs[i];
      inside += probs[i];
      out.push((1 - tableness) * sum + tableness * ((index + inside / total) / groups.length));
    }
  });
  const last = out.at(-1);
  return out.map(v => v / last);
}

// Whether only a part of the cell belongs to the event.
const isDivided = (gx, gy, inside) =>
  inside.slice(gx.from, gx.to).some(column => column.slice(gy.from, gy.to).some(v => v !== inside[gx.from][gy.from]));

function draw() {
  const event = currentEvent();
  const width = ui.plot.clientWidth, compact = width < 500;
  if (!width) return null; // the applet is hidden
  const left = compact ? 58 : 96, right = width - 2, top = 4, height = compact ? 380 : 460;
  const strip = 40, bottom = height - strip - 24;
  const size = compact ? 11 : 12, digit = size * 0.6;
  const xs = edges(X).map(v => left + v * (right - left));
  const ys = edges(Y).map(v => bottom - v * (bottom - top));
  const inside = X.values.map((_, i) => Y.values.map((_, j) => event.contains(i, j)));
  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "img", "aria-label": "Joint probabilities of X and Y" });
  const text = (x, y, content, attributes = {}) => svg.append(el("text", { x, y: y + size * 0.36, "text-anchor": "middle", style: `font-size:${size}px`, ...attributes }, content));

  // One path for the whole event, so that no seams show between its cells.
  let area = "", outline = "";
  Y.values.forEach((_, j) => {
    for (let i = 0; i < X.values.length; i++) {
      if (!inside[i][j]) continue;
      const start = i;
      while (inside[i + 1]?.[j]) i++;
      area += `M${xs[start]} ${ys[j]}H${xs[i + 1]}V${ys[j + 1]}H${xs[start]}Z`;
    }
  });
  const at = (i, j) => inside[i]?.[j] ?? false;
  for (let i = 0; i <= X.values.length; i++)
    for (let j = 0; j <= Y.values.length; j++) {
      if (j < Y.values.length && at(i - 1, j) !== at(i, j)) outline += `M${xs[i]} ${ys[j]}V${ys[j + 1]}`;
      if (i < X.values.length && at(i, j - 1) !== at(i, j)) outline += `M${xs[i]} ${ys[j]}H${xs[i + 1]}`;
    }
  svg.append(el("path", { class: "chosen", d: area }));

  // The marginal probabilities, along the two axes.
  const columns = X.groups.map(g => [xs[g.from], xs[g.to]]), rows = Y.groups.map(g => [ys[g.to], ys[g.from]]);
  const name = g => (g.relation === "≥" ? "≥ " : "") + g.label;
  columns.forEach(([x0, x1], i) => {
    const g = X.groups[i], w = x1 - x0;
    svg.append(el("rect", { class: `margin x${picked?.[0] === i ? " lit" : ""}`, x: x0, y: bottom, width: w, height: strip }));
    const full = short(g.p).length * digit + 4 <= w;
    if (name(g).length * digit + 2 <= w) text((x0 + x1) / 2, bottom + (full ? 12 : strip / 2), name(g), { class: "value" });
    if (full) text((x0 + x1) / 2, bottom + 28, short(g.p), { class: "value" });
  });
  rows.forEach(([y0, y1], j) => {
    const g = Y.groups[j], from = left - (compact ? 40 : 72);
    svg.append(el("rect", { class: `margin y${picked?.[1] === j ? " lit" : ""}`, x: from, y: y0, width: left - from, height: y1 - y0 }));
    const middle = (y0 + y1) / 2;
    if (compact && y1 - y0 >= 28) {
      text((from + left) / 2, middle - 7, name(g), { class: "value" });
      text((from + left) / 2, middle + 7, short(g.p), { class: "value" });
    } else if (y1 - y0 >= size + 1) {
      text(compact ? (from + left) / 2 : from + 17, middle, name(g), { class: "value" });
      if (!compact) text(from + 50, middle, short(g.p), { class: "value" });
    }
  });
  text((left + right) / 2, height - 9, "x", { class: "name" });
  text(compact ? 8 : 10, (top + bottom) / 2, "y", { class: "name" });

  // Lines between the groups, and the products in the cells.
  for (const [x0] of columns) svg.append(el("line", { class: "cell", x1: x0, x2: x0, y1: top, y2: bottom + strip }));
  for (const [, y1] of rows) svg.append(el("line", { class: "cell", x1: left - (compact ? 40 : 72), x2: right, y1, y2: y1 }));
  svg.append(el("rect", { class: "outline", x: left, y: top, width: right - left, height: bottom - top }));
  columns.forEach(([x0, x1], i) => rows.forEach(([y0, y1], j) => {
    if (isDivided(X.groups[i], Y.groups[j], inside)) return; // the boundary would cross the number
    const label = short(X.groups[i].p * Y.groups[j].p);
    if (label.length * digit + 6 <= x1 - x0 && size + 5 <= y1 - y0) text((x0 + x1) / 2, (y0 + y1) / 2, label, { class: "value" });
  }));
  svg.append(el("path", { class: "boundary", d: outline }));
  if (picked) {
    const [x0, x1] = columns[picked[0]], [y0, y1] = rows[picked[1]];
    svg.append(el("rect", { class: "pointed", x: x0, y: y0, width: x1 - x0, height: y1 - y0 }));
  }

  ui.plot.querySelector("svg")?.remove();
  ui.plot.prepend(svg);
  view = { columns, rows, width, below: bottom + strip + 1 };
  return { event, inside };
}

function render() {
  if (!X?.groups.length || !Y?.groups.length) return; // the other variable is not ready yet
  picked = null;
  ui.tooltip.hidden = true;
  const kind = chosen("event");
  ui.relationBox.hidden = kind === "marked";
  ui.cBox.hidden = kind !== "sum";
  for (const node of root.querySelectorAll(".relation")) node.textContent = chosen("relation");
  const lowest = X.values[0] + Y.values[0];
  const highest = X.values[X.groups.at(-1).from] + Y.values[Y.groups.at(-1).from];
  c = Math.max(lowest, Math.min(highest, c));
  ui.c.min = lowest;
  ui.c.max = highest;
  ui.c.value = c;
  ui.cOut.textContent = minus(c);
  root.classList.toggle("marking", kind === "marked");

  const drawn = draw();
  if (!drawn) return;
  const { event, inside } = drawn;
  ui.eventKey.innerHTML = event.html;
  const cells = X.groups.flatMap(gx => Y.groups.map(gy => ({
    gx, gy, share: isDivided(gx, gy, inside) ? "part" : inside[gx.from][gy.from] ? "all" : "none",
  })));
  writeSum(event, cells);
}

function rearrange() {
  cancelAnimationFrame(frame);
  const target = chosen("layout") === "table" ? 1 : 0, from = tableness, start = performance.now();
  point(null);
  const step = now => {
    const t = reducedMotion.matches ? 1 : Math.max(0, Math.min(1, (now - start) / DURATION));
    tableness = from + (target - from) * t * t * (3 - 2 * t);
    draw();
    if (t < 1) frame = requestAnimationFrame(step);
  };
  step(start);
}

/* Pointer */

function point(cell) {
  if (String(cell) === String(picked)) return;
  picked = cell;
  draw();
  ui.tooltip.hidden = !cell;
  if (!cell) return;
  const gx = X.groups[cell[0]], gy = Y.groups[cell[1]];
  ui.tooltip.innerHTML = `${P(`<i>X</i> ${gx.relation} ${gx.label}, <i>Y</i> ${gy.relation} ${gy.label}`)} = `
    + `${gx.p.toFixed(4)} · ${gy.p.toFixed(4)} ${equality(gx.p * gy.p, 4)} ${(gx.p * gy.p).toFixed(4)}`;
  const [x0, x1] = view.columns[cell[0]];
  const place = (x0 + x1 - ui.tooltip.offsetWidth) / 2;
  ui.tooltip.style.left = `${Math.max(0, Math.min(view.width - ui.tooltip.offsetWidth, place))}px`;
  ui.tooltip.style.top = `${view.below}px`; // below the plot, so that it hides no cell
}

function cellAt(e) {
  const box = ui.plot.getBoundingClientRect();
  const x = e.clientX - box.left, y = e.clientY - box.top;
  const i = view.columns.findIndex(([x0, x1]) => x >= x0 && x < x1), j = view.rows.findIndex(([y0, y1]) => y >= y0 && y < y1);
  return i < 0 || j < 0 ? null : [i, j];
}

ui.plot.addEventListener("pointermove", e => point(cellAt(e)));
ui.plot.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") point(null); });
ui.plot.addEventListener("click", e => {
  const cell = cellAt(e);
  if (cell && chosen("event") === "marked") {
    const mark = markOf(X.groups[cell[0]], Y.groups[cell[1]]);
    if (!marks.delete(mark)) marks.add(mark);
    render();
  }
  point(cell);
});

const start = { kind: "bin", N: 8, n: 2, p: 0.5, successes: 4, lambda: 2 };
let X, Y;
X = variable("X", { ...start, table: [[-1, 0.1], [1, 0.4], [3, 0.5]] });
Y = variable("Y", { ...start, kind: "hyp", table: [[-1, 0.2], [1, 0.5], [9, 0.3]] });
X.update();
Y.update();

for (const name of ["event", "relation"])
  for (const radio of root.querySelectorAll(`input[name="pair-${name}"]`)) radio.addEventListener("change", render);
for (const radio of root.querySelectorAll('input[name="pair-layout"]')) radio.addEventListener("change", rearrange);
ui.c.addEventListener("input", () => { c = Number(ui.c.value); render(); });

let width = ui.plot.clientWidth;
new ResizeObserver(() => {
  if (ui.plot.clientWidth === width) return;
  width = ui.plot.clientWidth;
  render();
}).observe(ui.plot);
