// De Morgan's laws as a square of Venn diagrams: joining A and B and then taking
// the complement gives the same set as taking complements and then joining them.
// The sample space has area 1, and every area equals the probability of its set.

import { el } from "../plot.js";

const root = document.getElementById("demorgan");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;
const views = [ui.sets, ui.joined, ui.complements, ui.result];

const A = "<i>A</i>", B = "<i>B</i>";
const not = set => `${set}<sup>c</sup>`;
const P = set => `<i>P</i>(${set})`;
const decimal = percent => (percent / 100).toFixed(2);

let figure = null; // the geometry and the four regions, as last drawn
let picked = null; // the name of the marked region

const tooltip = document.createElement("div");
tooltip.className = "tooltip";

// Area common to two circles whose centres lie d apart.
function lensArea(r, s, d) {
  if (d >= r + s) return 0;
  if (d <= Math.abs(r - s)) return Math.PI * Math.min(r, s) ** 2;
  const x = (d * d + r * r - s * s) / (2 * d);
  return r * r * Math.acos(x / r) + s * s * Math.acos((d - x) / s) - d * Math.sqrt(r * r - x * x);
}

function distance(r, s, area) {
  let lo = Math.abs(r - s), hi = r + s;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (lensArea(r, s, mid) > area) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

const circle = ({ x, y, r }) => `M${x - r},${y}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`;

// Paths, to be filled by the even-odd rule, for the circles and their combinations.
function geometry(width, pA, pB, pBoth) {
  const height = width / 2;
  const radius = p => Math.sqrt((p / 100) * width * height / Math.PI);
  const a = { r: radius(pA), y: height / 2 }, b = { r: radius(pB), y: height / 2 };
  const nested = pBoth === Math.min(pA, pB);
  let d;
  if (pBoth === 0) d = a.r + b.r + Math.min(width / 20, (width - 2 * (a.r + b.r)) / 3);
  else if (nested) d = Math.abs(a.r - b.r) / 2;
  else d = distance(a.r, b.r, (pBoth / 100) * width * height);
  const left = Math.min(-a.r, d - b.r), right = Math.max(a.r, d + b.r);
  a.x = width / 2 - (left + right) / 2;
  b.x = a.x + d;

  const space = `M0,0H${width}V${height}H0Z`;
  let union, both, onlyA, onlyB;
  if (pBoth === 0) {
    [union, both, onlyA, onlyB] = [circle(a) + circle(b), "", circle(a), circle(b)];
  } else if (nested) {
    const [inner, outer] = pA <= pB ? [a, b] : [b, a];
    const rest = pA === pB ? "" : circle(outer) + circle(inner);
    [union, both, onlyA, onlyB] = [circle(outer), circle(inner), pA > pB ? rest : "", pB > pA ? rest : ""];
  } else {
    // The circles cross at horizontal distance x from the centre of A.
    const x = (d * d + a.r ** 2 - b.r ** 2) / (2 * d), h = Math.sqrt(a.r ** 2 - x * x);
    const top = `${a.x + x},${a.y - h}`, bottom = `${a.x + x},${a.y + h}`;
    const arc = (r, large, sweep, end) => `A${r},${r} 0 ${large ? 1 : 0} ${sweep} ${end}`;
    const leftOfA = arc(a.r, x > 0, 0, bottom), rightOfA = arc(a.r, x < 0, 0, top);
    union = `M${top}${leftOfA}${arc(b.r, x < d, 0, top)}Z`;
    both = `M${top}${arc(b.r, x > d, 0, bottom)}${rightOfA}Z`;
    onlyA = `M${top}${leftOfA}${arc(b.r, x > d, 1, top)}Z`;
    onlyB = `M${top}${arc(b.r, x < d, 1, bottom)}${rightOfA}Z`;
  }
  return {
    width, height, a, b, space, union, both,
    regions: {
      both: { path: both, p: pBoth, name: `${A} ∩ ${B}` },
      onlyA: { path: onlyA, p: pA - pBoth, name: `${A} ∩ ${not(B)}` },
      onlyB: { path: onlyB, p: pB - pBoth, name: `${not(A)} ∩ ${B}` },
      neither: { path: space + union, p: 100 - pA - pB + pBoth, name: `${not(A)} ∩ ${not(B)}` },
    },
  };
}

function hatching(id, name, angle) {
  const pattern = el("pattern", { id, width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: `rotate(${angle})` });
  pattern.append(el("rect", { class: `tint ${name}`, width: 7, height: 7 }), el("line", { class: `hatch ${name}`, x1: 3.5, x2: 3.5, y1: 0, y2: 7 }));
  return pattern;
}

function venn(view, label, fills) {
  const { width, height, a, b, space } = figure;
  const svg = el("svg", { viewBox: `-1 -1 ${width + 2} ${height + 2}`, role: "img", "aria-label": label });
  const id = `demorgan-${view.dataset.el}`;
  const defs = el("defs");
  defs.append(hatching(`${id}-a`, "a", 45), hatching(`${id}-b`, "b", -45));
  svg.append(defs);
  for (const [name, path] of fills) {
    const attrs = { d: path, "fill-rule": "evenodd" };
    if (name === "set") attrs.class = "set"; else attrs.fill = `url(#${id}-${name})`;
    svg.append(el("path", attrs));
  }
  svg.append(el("path", { class: "outline", d: space + circle(a) + circle(b) }));
  svg.append(el("path", { class: "marked", "fill-rule": "evenodd" }));
  const offset = Math.SQRT1_2;
  svg.append(el("text", { class: "set-name", x: a.x - offset * a.r - 3, y: a.y - offset * a.r - 2, "text-anchor": "end" }, "A"));
  svg.append(el("text", { class: "set-name", x: b.x + offset * b.r + 3, y: b.y - offset * b.r - 2 }, "B"));
  view.querySelector("svg")?.remove();
  view.prepend(svg);
}

const term = (set, p, swatch) =>
  `<span>${swatch ? `<i class="box ${swatch}"></i>` : ""}<span>${P(set)} = ${decimal(p)}</span></span>`;

function render() {
  const pA = Number(ui.a.value), pB = Number(ui.b.value);
  ui.both.max = Math.min(pA, pB); // the browser lowers the value if necessary
  const pBoth = Number(ui.both.value);
  ui.aOut.textContent = decimal(pA);
  ui.bOut.textContent = decimal(pB);
  ui.bothOut.textContent = decimal(pBoth);

  const isUnion = root.querySelector('input[name="demorgan-law"]:checked').value === "union";
  const [join, dual] = isUnion ? ["∪", "∩"] : ["∩", "∪"];
  ui.join.textContent = join;
  ui.joinComplements.textContent = dual;

  figure = geometry(ui.sets.clientWidth - 2, pA, pB, pBoth);
  const { space, a, b } = figure;
  const joined = isUnion ? figure.union : figure.both;
  const p = isUnion ? pA + pB - pBoth : pBoth;
  venn(ui.sets, "A, B", [["a", circle(a)], ["b", circle(b)]]);
  venn(ui.joined, `A ${join} B`, [["set", joined]]);
  venn(ui.complements, "Complements of A and B", [["a", space + circle(a)], ["b", space + circle(b)]]);
  venn(ui.result, `Complement of A ${join} B`, [["set", space + joined]]);

  ui.setsCaption.innerHTML = term(A, pA, "a") + term(B, pB, "b");
  ui.joinedCaption.innerHTML = term(`${A} ${join} ${B}`, p);
  ui.complementsCaption.innerHTML = term(not(A), 100 - pA, "a") + term(not(B), 100 - pB, "b");
  ui.resultCaption.innerHTML = `<span>${P(not(`(${A} ${join} ${B})`))}</span>` + `<span>= ${P(`${not(A)} ${dual} ${not(B)}`)}</span>`
    + `<span>= ${decimal(100 - p)}</span>`;
  pick(null);
}

// Outlines one of the four regions in every diagram and names it in `view`.
function pick(name, view) {
  if (name !== picked) {
    picked = name;
    for (const mark of root.querySelectorAll(".marked")) mark.setAttribute("d", name ? figure.regions[name].path : "");
  }
  if (!name) return tooltip.remove();
  const region = figure.regions[name];
  tooltip.innerHTML = `${P(region.name)} = ${decimal(region.p)}`;
  view.append(tooltip);
}

function regionAt(event) {
  const box = event.currentTarget.querySelector("svg").getBoundingClientRect();
  const x = event.clientX - box.left - 1, y = event.clientY - box.top - 1;
  const inside = c => Math.hypot(x - c.x, y - c.y) < c.r;
  const inA = inside(figure.a), inB = inside(figure.b);
  return inA ? (inB ? "both" : "onlyA") : inB ? "onlyB" : "neither";
}

for (const view of views) {
  view.addEventListener("pointermove", e => { if (e.pointerType === "mouse") pick(regionAt(e), view); });
  view.addEventListener("click", e => pick(regionAt(e), view));
  view.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") pick(null); });
}
for (const input of root.querySelectorAll("input")) input.addEventListener("input", render);

// Browsers may restore earlier control values on reload, so read them here.
render();

let width = ui.sets.clientWidth;
new ResizeObserver(() => {
  if (ui.sets.clientWidth === width) return;
  width = ui.sets.clientWidth;
  render();
}).observe(ui.sets);
