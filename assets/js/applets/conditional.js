// Conditional probability as a change of sample space: the part of the sample
// space outside the condition is dropped, and the rest is stretched to length 1.
// Lengths equal probabilities in both strips.

import { el } from "../plot.js";

const root = document.getElementById("conditional");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;

const A = "<i>A</i>", B = "<i>B</i>";
const not = set => `${set}<sup>c</sup>`;
const P = set => `<i>P</i>(${set})`;

// The four regions from left to right. A set is a sum of their bits.
const regions = [
  { bit: 1, inA: true, inB: false },
  { bit: 2, inA: true, inB: true },
  { bit: 4, inA: false, inB: true },
  { bit: 8, inA: false, inB: false },
];
const sets = { "A": 3, "Ac": 12, "B": 6, "Bc": 9, "A∩B": 2, "Ac∩Bc": 8, "A∪B": 7, "A∪Bc": 11 };
const names = {
  0: "∅", 1: `${A} ∩ ${not(B)}`, 2: `${A} ∩ ${B}`, 3: A, 4: `${not(A)} ∩ ${B}`, 6: B, 7: `${A} ∪ ${B}`,
  8: `${not(A)} ∩ ${not(B)}`, 9: not(B), 11: `${A} ∪ ${not(B)}`, 12: not(A),
};

const HEIGHT = 84, GAP = 56, TOP = 46; // of a strip, between the strips, above the first one

const tooltip = document.createElement("div");
tooltip.className = "tooltip";

// Probabilities are whole numbers of ten-thousandths, so that sums are exact.
const decimal = p => (p / 1e4).toFixed(p % 100 ? 4 : 2);
const quotient = (p, q) => {
  const exact = (100 * p) % q === 0;
  return `${exact ? "=" : "≈"} ${(p / q).toFixed(exact ? 2 : 3)}`;
};

function hatching(name, angle) {
  const pattern = el("pattern", { id: `conditional-${name}`, width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: `rotate(${angle})` });
  pattern.append(el("rect", { class: `tint ${name}`, width: 7, height: 7 }), el("line", { class: `hatch ${name}`, x1: 3.5, x2: 3.5, y1: 0, y2: 7 }));
  return pattern;
}

// Places the regions of `set` side by side over the whole width.
function layout(p, set, width) {
  const inside = regions.filter(r => r.bit & set && p[r.bit] > 0);
  const total = inside.reduce((sum, r) => sum + p[r.bit], 0);
  let sum = 0;
  return inside.map(r => {
    const x0 = (sum / total) * width;
    sum += p[r.bit];
    return { ...r, x0, x1: (sum / total) * width };
  });
}

// Joins neighbouring pieces of `set` into intervals.
function intervals(pieces, set) {
  const out = [];
  for (const { bit, x0, x1 } of pieces) {
    if (!(bit & set)) continue;
    const last = out.at(-1);
    if (last && Math.abs(last[1] - x0) < 1e-6) last[1] = x1; else out.push([x0, x1]);
  }
  return out;
}

function drawStrip(svg, pieces, top, width, condition, event, describe) {
  for (const { bit, inA, inB, x0, x1 } of pieces) {
    const box = { x: x0, y: top, width: x1 - x0, height: HEIGHT };
    const group = el("g", bit & condition ? {} : { class: "outside" });
    if (inA) group.append(el("rect", { ...box, fill: "url(#conditional-a)" }));
    if (inB) group.append(el("rect", { ...box, fill: "url(#conditional-b)" }));
    const target = el("rect", { ...box, fill: "transparent" });
    const show = () => {
      tooltip.innerHTML = describe(bit);
      ui.view.append(tooltip);
      const left = (x0 + x1 - tooltip.offsetWidth) / 2;
      tooltip.style.left = `${Math.max(0, Math.min(width - tooltip.offsetWidth, left))}px`;
      // Between the strips, so that it hides neither of them.
      tooltip.style.top = `${top === TOP ? top + HEIGHT + 6 : top - tooltip.offsetHeight - 6}px`;
    };
    target.addEventListener("pointerenter", show);
    target.addEventListener("click", show);
    group.append(target);
    svg.append(group);
  }
  const frame = el("g", { class: "outside" });
  frame.append(el("rect", { class: "outline", x: 0, y: top, width, height: HEIGHT }));
  svg.append(frame);
  for (const [x0, x1] of intervals(pieces, condition))
    svg.append(el("rect", { class: "outline", x: x0, y: top, width: x1 - x0, height: HEIGHT }));
  // The part of the event outside the condition is faint, like its region.
  for (const [set, outside] of [[event & ~condition, true], [event & condition, false]]) {
    const group = el("g", outside ? { class: "outside" } : {});
    for (const [x0, x1] of intervals(pieces, set))
      group.append(el("rect", { class: "event", x: x0, y: top, width: x1 - x0, height: HEIGHT }));
    svg.append(group);
  }
}

const chosen = name => sets[root.querySelector(`input[name="conditional-${name}"]:checked`).value];

function render() {
  const a = Number(ui.a.value), b = Number(ui.b.value);
  // The browser moves the value into the new range if necessary.
  ui.both.min = Math.max(0, a + b - 100);
  ui.both.max = Math.min(a, b);
  const independent = ui.independent.checked;
  ui.both.disabled = independent;
  if (independent) ui.both.value = Math.round(a * b / 100);
  const pBoth = independent ? a * b : 100 * Number(ui.both.value);
  const p = { 1: 100 * a - pBoth, 2: pBoth, 4: 100 * b - pBoth, 8: 1e4 - 100 * a - 100 * b + pBoth };
  const prob = set => regions.reduce((sum, r) => sum + (r.bit & set ? p[r.bit] : 0), 0);
  ui.aOut.textContent = decimal(100 * a);
  ui.bOut.textContent = decimal(100 * b);
  ui.bothOut.textContent = decimal(pBoth);

  const event = chosen("event"), condition = chosen("condition");
  const width = ui.view.clientWidth - 4;
  const height = TOP + 2 * HEIGHT + GAP;
  const svg = el("svg", { viewBox: `-2 0 ${width + 4} ${height + 2}`, height: height + 2, role: "img", "aria-label": "Sample space before and after conditioning" });
  const defs = el("defs");
  defs.append(hatching("a", 45), hatching("b", -45));
  svg.append(defs);

  const before = layout(p, 15, width), after = layout(p, condition, width);
  const lower = TOP + HEIGHT + GAP;
  for (const [name, set, y] of [["a", sets.A, 12], ["b", sets.B, 32]]) {
    const [[x0, x1]] = intervals(before, set);
    svg.append(el("line", { class: `extent ${name}`, x1: x0, x2: x1, y1: y, y2: y }));
    svg.append(el("text", { class: "set-name", x: (x0 + x1) / 2, y: y + 5, "text-anchor": "middle" }, name.toUpperCase()));
  }
  // Each unbroken part of the condition widens on its way to the lower strip.
  for (const [x0, x1] of intervals(before, condition)) {
    const inside = before.filter(r => r.x0 >= x0 - 1e-6 && r.x1 <= x1 + 1e-6).map(r => r.bit);
    const ends = after.filter(r => inside.includes(r.bit));
    const y0 = lower - GAP, z0 = ends[0].x0, z1 = ends.at(-1).x1;
    svg.append(el("path", { class: "link", d: `M${x0},${y0}H${x1}L${z1},${lower}H${z0}Z` }));
    svg.append(el("line", { class: "link-edge", x1: x0, y1: y0, x2: z0, y2: lower }));
    svg.append(el("line", { class: "link-edge", x1, y1: y0, x2: z1, y2: lower }));
  }
  drawStrip(svg, before, TOP, width, condition, event, bit => `${P(names[bit])} = ${decimal(p[bit])}`);
  const pCondition = prob(condition);
  drawStrip(svg, after, lower, width, condition, event & condition,
    bit => `${P(`${names[bit]} | ${names[condition]}`)} ${quotient(p[bit], pCondition)}`);
  ui.view.replaceChildren(svg);

  const joint = event & condition, box = '<i class="box"></i>';
  ui.spaceCaption.innerHTML = `<span>${box}<span>${P(names[event])} = ${decimal(prob(event))}</span></span>`;
  const fraction = (over, under) => `<span class="fraction"><span>${over}</span><span>${under}</span></span>`;
  ui.conditionCaption.innerHTML = `<span>${box}<span>${P(`${names[event]} | ${names[condition]}`)}</span> = `
    + `${fraction(P(names[joint]), P(names[condition]))}</span>`
    + `<span>= ${fraction(decimal(prob(joint)), decimal(pCondition))} ${quotient(prob(joint), pCondition)}</span>`;
}

ui.view.addEventListener("pointerleave", () => tooltip.remove());
for (const input of root.querySelectorAll("input")) input.addEventListener("input", render);

// Browsers may restore earlier control values on reload, so read them here.
render();

let width = ui.view.clientWidth;
new ResizeObserver(() => {
  if (ui.view.clientWidth === width) return;
  width = ui.view.clientWidth;
  render();
}).observe(ui.view);
