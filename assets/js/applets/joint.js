import { jointDistributions, jointNames } from "../joint-distributions.js";
import { plot, curvePath, ticks } from "../plot.js";

const HEIGHT = 1.3;     // of the box, whose floor is the square [-1, 1]²
const STRIPS = 40;      // strips the joint density is divided into when projected
const HALF_BAR = 0.35;  // half the width of a bar, for discrete distributions
const NAMES = ["x", "y"];

const root = document.getElementById("joint");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;
const radios = [...root.querySelectorAll("[name=joint-given]")];
const ctx = ui.scene.getContext("2d");

for (const [key, name] of Object.entries(jointNames)) ui.dist.add(new Option(name, key));

let dist;
let g = 0;         // the axis conditioned on; the other axis is o = 1 - g
let given = 0;     // the value conditioned on
let zMax = 1;
let sectionMax = 1;
let azimuth = 0.6, elevation = 0.5;

const lerp = (a, b, t) => a + (b - a) * t;
const grid = (lo, hi, n) => Array.from({ length: n + 1 }, (_, i) => lerp(lo, hi, i / n));
const joint = (c, v) => (g === 0 ? dist.f(c, v) : dist.f(v, c)); // c on axis g, v on the other
const number = v => v.toFixed(dist.discrete ? 0 : 2).replace("-", "−");

// ---- State ----

function setDistribution() {
  dist = jointDistributions[ui.dist.value](Number(ui.rho.value));
  ui.rhoBox.hidden = ui.dist.value !== "normal";
  ui.rhoOut.textContent = Number(ui.rho.value).toFixed(2).replace("-", "−");
  zMax = 0;
  for (const axis of [0, 1]) {
    for (const v of values(axis)) {
      zMax = Math.max(zMax, dist.marginal(axis, v));
      for (const w of values(1 - axis)) zMax = Math.max(zMax, axis === 0 ? dist.f(v, w) : dist.f(w, v));
    }
  }
  setGiven();
}

const values = axis => {
  const [lo, hi] = dist.range[axis];
  return dist.discrete ? grid(lo + 0.5, hi - 0.5, hi - lo - 1) : grid(lo, hi, 60);
};

// Keeps the position of the slice when `reset` is false.
function setGiven(reset = false) {
  g = Number(radios.find(r => r.checked).value);
  const [lo, hi] = dist.given[g];
  ui.slice.min = lo;
  ui.slice.max = hi;
  ui.slice.step = dist.discrete ? 1 : (hi - lo) / 100;
  if (reset) ui.slice.value = dist.discrete ? 3 : lerp(lo, hi, 0.7);
  sectionMax = 0;
  for (const v of values(1 - g)) {
    sectionMax = Math.max(sectionMax, dist.marginal(1 - g, v));
    for (const c of dist.discrete ? values(g) : grid(lo, hi, 60))
      sectionMax = Math.max(sectionMax, joint(c, v) / dist.marginal(g, c));
  }
  writeLabels();
  render();
}

function writeLabels() {
  const f = `<i>${dist.discrete ? "p" : "f"}</i>`;
  const marginal = axis => `${f}<sub><i>${"XY"[axis]}</i></sub>(<i>${NAMES[axis]}</i>)`;
  const both = `${f}(<i>x</i>, <i>y</i>)`;
  const o = 1 - g;
  ui.sliceVar.textContent = NAMES[g];
  ui.jointKey.innerHTML = both;
  ui.marginalsKey.innerHTML = `${marginal(0)}, ${marginal(1)}`;
  ui.projKey.innerHTML = marginal(g);
  ui.marginalKey.innerHTML = marginal(o);
  ui.conditionalKey.innerHTML =
    `${f}<sub><i>${"XY"[o]}</i>|<i>${"XY"[g]}</i></sub>(<i>${NAMES[o]}</i> | <i>${NAMES[g]}</i>)`;
}

function render() {
  if (!ui.section.clientWidth) return; // no layout yet; the observer below renders later
  given = Number(ui.slice.value);
  ui.sliceOut.textContent = number(given);
  const at = `<i>${dist.discrete ? "p" : "f"}</i>(${g === 0 ? number(given) : "<i>x</i>"}, ${g === 1 ? number(given) : "<i>y</i>"})`;
  ui.sliceKey.innerHTML = ui.sectionKey.innerHTML = at;
  renderScene();
  renderSection();
}

// ---- The three-dimensional scene ----
//
// The projection is orthographic, and everything is painted from back to front.

let colors, view;

function rgb(name) {
  const hex = getComputedStyle(root).getPropertyValue(name).trim();
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const css = (color, alpha = 1) => `rgba(${color.map(Math.round).join(",")},${alpha})`;

function setView() {
  const canvas = ui.scene, ratio = devicePixelRatio || 1;
  const width = canvas.parentElement.clientWidth, height = Math.min(440, width);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const sinA = Math.sin(azimuth), cosA = Math.cos(azimuth);
  const sinE = Math.sin(elevation), cosE = Math.cos(elevation);
  const scale = Math.min((width - 84) / (2 * Math.SQRT2), (height - 58) / (2 * Math.SQRT2 * sinE + HEIGHT * cosE));
  view = {
    sinA, cosA, sinE, cosE, scale,
    x0: width / 2,
    y0: height - 44 - Math.SQRT2 * sinE * scale,
    far: [sinA > 0 ? -1 : 1, cosA > 0 ? 1 : -1], // the side of each axis away from the viewer
  };
}

const unit = (axis, v) => {
  const [lo, hi] = dist.range[axis];
  return (2 * (v - lo)) / (hi - lo) - 1;
};
const farEnd = axis => dist.range[axis][view.far[axis] > 0 ? 1 : 0];
const nearEnd = axis => dist.range[axis][view.far[axis] > 0 ? 0 : 1];

function project(x, y, z) {
  const u = unit(0, x), v = unit(1, y);
  const depth = v * view.cosA - u * view.sinA;
  return [
    view.x0 + view.scale * (u * view.cosA + v * view.sinA),
    view.y0 - view.scale * (depth * view.sinE + (z / zMax) * HEIGHT * view.cosE),
  ];
}
// A point given by its coordinate c on `axis`, v on the other axis, and height z.
const at = (axis, c, v, z) => (axis === 0 ? project(c, v, z) : project(v, c, z));

function shape(points, { fill, stroke, width = 1, dash = [], close = Boolean(fill) }) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.setLineDash(dash);
    ctx.stroke();
  }
}

function label(text, [x, y], color, { align = "center", font = "12px" } = {}) {
  ctx.font = `${font} system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = css(color);
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

function drawBox() {
  for (const axis of [0, 1]) {
    const other = 1 - axis, [lo, hi] = dist.range[axis];
    const wall = farEnd(other), front = nearEnd(other);
    // Direction on the screen, away from the floor, in which the labels go.
    const [ax, ay] = at(axis, lo, wall, 0), [bx, by] = at(axis, lo, front, 0);
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const out = ([x, y], d) => [x + ((bx - ax) / length) * d, y + ((by - ay) / length) * d];
    for (const [v, text] of ticks(lo, hi, dist.discrete ? 6 : 5)) {
      shape([at(axis, v, front, 0), at(axis, v, wall, 0), at(axis, v, wall, zMax)], { stroke: css(colors.grid) });
      label(text, out(at(axis, v, front, 0), 15), colors.muted);
    }
    label(NAMES[axis], out(at(axis, (lo + hi) / 2, front, 0), 36), colors.text, { font: "italic 15px" });
    shape([at(axis, lo, front, 0), at(axis, hi, front, 0)], { stroke: css(colors.axis) });
    shape([at(axis, lo, wall, 0), at(axis, hi, wall, 0)], { stroke: css(colors.axis) });
  }
  // The vertical axis stands at the leftmost corner.
  const corners = [[farEnd(0), nearEnd(1)], [nearEnd(0), farEnd(1)]];
  const [x, y] = corners.sort((a, b) => project(...a, 0)[0] - project(...b, 0)[0])[0];
  shape([project(x, y, 0), project(x, y, zMax)], { stroke: css(colors.axis) });
  for (const [z, text] of ticks(0, zMax, 4)) {
    shape([project(x, y, z), project(farEnd(0), farEnd(1), z)], { stroke: css(colors.grid) });
    if (z === 0) continue;
    const [px, py] = project(x, y, z);
    label(text, [px - 7, py], colors.muted, { align: "right" });
  }
}

// The marginal distribution of `axis`, on the wall behind the joint one.
function drawMarginal(axis) {
  const wall = farEnd(1 - axis), [lo, hi] = dist.range[axis];
  const style = { fill: css(colors.marginal, 0.15) };
  const line = { stroke: css(colors.marginal), width: 2 };
  if (dist.discrete) {
    for (const v of values(axis)) {
      const p = dist.marginal(axis, v), a = v - HALF_BAR, b = v + HALF_BAR;
      shape([at(axis, a, wall, 0), at(axis, a, wall, p), at(axis, b, wall, p), at(axis, b, wall, 0)], { ...style, ...line });
    }
    return;
  }
  const curve = grid(lo, hi, 200).map(v => at(axis, v, wall, dist.marginal(axis, v)));
  shape([at(axis, lo, wall, 0), ...curve, at(axis, hi, wall, 0)], style);
  shape(curve, line);
}

// The area of the slice equals the height of the marginal at the same point.
function drawLink() {
  const wall = farEnd(1 - g), front = nearEnd(1 - g), height = dist.marginal(g, given);
  shape([at(g, given, front, 0), at(g, given, wall, 0), at(g, given, wall, height)],
    { stroke: css(colors.slice), width: 1.5, dash: [4, 3] });
  const [x, y] = at(g, given, wall, height);
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, 2 * Math.PI);
  ctx.fillStyle = css(colors.marginal);
  ctx.strokeStyle = css(colors.surface);
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
}

// Brightness of a plane through three points given as [c, v, z].
function shade(p, q, r) {
  const w = ([c, v, z]) => {
    const [x, y] = g === 0 ? [c, v] : [v, c];
    return [unit(0, x), unit(1, y), (z / zMax) * HEIGHT];
  };
  const [a, b, c] = [w(p), w(q), w(r)];
  const s = b.map((v, i) => v - a[i]), t = c.map((v, i) => v - a[i]);
  let n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
  const size = Math.hypot(...n);
  if (!size) return 0.5;
  if (n[2] < 0) n = n.map(v => -v);
  // The light comes from the viewer's upper left.
  const right = n[0] * view.cosA + n[1] * view.sinA, depth = n[1] * view.cosA - n[0] * view.sinA;
  return Math.max(0, (-0.55 * right - 0.35 * depth + 0.76 * n[2]) / size);
}
const solid = light => css(mix(colors.dark, colors.light, light));

// The profile of the joint density at c, as a closed region.
function profile(c) {
  const [lo, hi] = dist.support(g, c);
  return [at(g, c, lo, 0), ...grid(lo, hi, 80).map(v => at(g, c, v, joint(c, v))), at(g, c, hi, 0)];
}

function drawSolid() {
  const n = 48, back = farEnd(g), front = nearEnd(g);
  const cs = grid(back, given, n);
  const row = c => {
    const [lo, hi] = dist.support(g, c);
    const vs = view.far[1 - g] > 0 ? grid(hi, lo, n) : grid(lo, hi, n);
    return vs.map(v => [c, v, joint(c, v)]);
  };
  const quad = (a, b, c, d, light) => {
    const color = solid(light);
    shape([a, b, c, d].map(p => at(g, ...p)), { fill: color, stroke: color, width: 0.6 });
  };
  const side = (a, b) => quad([a[0], a[1], 0], a, b, [b[0], b[1], 0], 0.25);
  let previous = row(cs[0]);
  for (const c of cs.slice(1)) {
    const next = row(c);
    side(previous[0], next[0]);
    for (let j = 0; j < n; j++)
      quad(previous[j], next[j], next[j + 1], previous[j + 1], shade(previous[j], next[j + 1], previous[j + 1]));
    side(previous[n], next[n]);
    previous = next;
  }
  // The section where the solid is cut, and the outline of the part cut away.
  shape(profile(given), { fill: css(mix(colors.surface, colors.slice, 0.5)), stroke: css(colors.slice), width: 2 });
  const [lo, hi] = dist.range[g];
  const spaced = grid(lo, hi, 20).filter(c => (c - given) * (front - given) > 1e-9);
  for (const c of spaced) shape(profile(c), { stroke: css(colors.joint, 0.35) });
}

function drawPlane() {
  const [lo, hi] = dist.range[1 - g];
  shape([at(g, given, lo, 0), at(g, given, lo, zMax), at(g, given, hi, zMax), at(g, given, hi, 0)],
    { fill: css(colors.slice, 0.06), stroke: css(colors.slice, 0.5) });
}

// The joint density in strips that slide to the wall and pile up there. A strip
// of width w adds w · f to the marginal, so its height shrinks by the factor w.
function drawStrips(t) {
  const o = 1 - g, wall = farEnd(o), front = nearEnd(o);
  const cs = grid(...dist.range[g], 240);
  const w = Math.abs(front - wall) / STRIPS;
  const below = cs.map(() => 0);
  const color = mix(colors.joint, colors.marginal, t);
  for (let k = 0; k < STRIPS; k++) {
    const v = lerp(wall, front, (k + 0.5) / STRIPS);
    const top = [], bottom = [];
    cs.forEach((c, i) => {
      const z = joint(c, v);
      if (z > 0) {
        bottom.push(at(g, c, lerp(v, wall, t), t * below[i]));
        top.push(at(g, c, lerp(v, wall, t), t * below[i] + lerp(1, w, t) * z));
      }
      below[i] += w * z;
    });
    if (top.length) shape([...bottom, ...top.reverse()], { fill: css(mix(colors.surface, color, 0.45)), stroke: css(color), width: 0.75 });
  }
}

function drawBars(t) {
  const o = 1 - g, h = HALF_BAR;
  const order = axis => (view.far[axis] > 0 ? values(axis).reverse() : values(axis));
  const wall = farEnd(o) - view.far[o] * h;
  for (const c of order(g)) {
    const isSlice = t === 0 && c === given;
    if (isSlice) drawPlane();
    const cutAway = t === 0 && (given - c) * view.far[g] > 0;
    let below = 0;
    for (const v of order(o)) {
      const p = joint(c, v);
      if (!p) continue;
      const m = lerp(v, wall, t), z0 = t * below, z1 = z0 + p;
      below += p;
      const cn = c - view.far[g] * h, cf = c + view.far[g] * h;
      const vn = m - view.far[o] * h, vf = m + view.far[o] * h;
      const faces = [
        [[cn, vn, z0], [cn, vn, z1], [cn, vf, z1], [cn, vf, z0]],
        [[cn, vn, z0], [cn, vn, z1], [cf, vn, z1], [cf, vn, z0]],
        [[cn, vn, z1], [cn, vf, z1], [cf, vf, z1], [cf, vn, z1]],
      ];
      const base = isSlice ? colors.slice : mix(colors.joint, colors.marginal, t);
      faces.forEach((face, i) => shape(face.map(q => at(g, ...q)), cutAway
        ? { stroke: css(colors.joint, 0.35), close: true }
        : { fill: css(mix(colors.surface, base, [0.6, 0.75, 0.4][i])), stroke: css(base) }));
    }
  }
}

function renderScene() {
  colors = {
    surface: rgb("--surface"), text: rgb("--text"), muted: rgb("--muted"), grid: rgb("--grid"), axis: rgb("--axis"),
    joint: rgb("--neutral"), marginal: rgb("--series-1"), slice: rgb("--series-2"),
  };
  colors.dark = mix(colors.joint, [0, 0, 0], 0.35);
  colors.light = mix(colors.joint, [255, 255, 255], 0.7);
  setView(); // also clears the canvas
  const t = Number(ui.proj.value);
  drawBox();
  drawMarginal(0);
  drawMarginal(1);
  if (t === 0) drawLink();
  if (dist.discrete) drawBars(t);
  else if (t > 0) drawStrips(t);
  else { drawSolid(); drawPlane(); }
}

// ---- The slice, rescaled to the conditional distribution ----

let hover = null;

function renderSection() {
  const o = 1 - g, xRange = dist.range[o], area = dist.marginal(g, given);
  const p = plot(ui.section, {
    xRange, yMax: sectionMax * 1.1, xTitle: NAMES[o], yTitle: dist.discrete ? "Probability" : "Density", height: 230,
  });
  const curves = { section: v => joint(given, v), curve: v => joint(given, v) / area, marginal: v => dist.marginal(o, v) };
  if (dist.discrete) {
    const w = Math.min(24, (p.x(1) - p.x(0)) * 0.36);
    for (const v of values(o)) {
      for (const [name, f] of Object.entries(curves)) {
        const x = name === "marginal" ? p.x(v) + 2 : p.x(v) - w - 2;
        p.add("rect", { class: name, x, width: w, y: p.y(f(v)), height: p.bottom - p.y(f(v)) });
      }
    }
  } else {
    p.add("path", { class: "section", d: `${curvePath(p, xRange, curves.section)}V${p.bottom}H${p.left}Z` });
    p.add("path", { class: "marginal", d: curvePath(p, xRange, curves.marginal) });
    p.add("path", { class: "curve", d: curvePath(p, xRange, curves.curve) });
  }
  hover = { p, xRange, curves };
  tooltip.hidden = true;
}

const tooltip = document.createElement("div");
tooltip.className = "tooltip";
tooltip.hidden = true;
ui.section.append(tooltip);

ui.section.addEventListener("pointermove", e => {
  const { p, xRange, curves } = hover;
  const px = e.clientX - ui.section.getBoundingClientRect().left;
  tooltip.hidden = px < p.left || px > p.right;
  if (tooltip.hidden) return;
  let v = lerp(...xRange, (px - p.left) / (p.right - p.left));
  if (dist.discrete) v = Math.min(xRange[1] - 0.5, Math.max(xRange[0] + 0.5, Math.round(v)));
  const line = (key, f) => `${key.innerHTML} = ${f(v).toFixed(3)}`;
  tooltip.innerHTML = [
    `<i>${NAMES[1 - g]}</i> = ${number(v)}`,
    line(ui.sectionKey, curves.section), line(ui.conditionalKey, curves.curve), line(ui.marginalKey, curves.marginal),
  ].join("<br>");
  const w = tooltip.offsetWidth;
  tooltip.style.left = `${px + 14 + w > p.right ? px - 14 - w : px + 14}px`;
});
ui.section.addEventListener("pointerleave", () => { tooltip.hidden = true; });

// ---- Input ----

// The near side of the scene follows the pointer.
function rotate(da, de) {
  azimuth -= da;
  elevation = Math.min(1.35, Math.max(0.15, elevation + de));
  renderScene();
}
ui.scene.addEventListener("pointerdown", e => ui.scene.setPointerCapture(e.pointerId));
ui.scene.addEventListener("pointermove", e => {
  if (ui.scene.hasPointerCapture(e.pointerId)) rotate(e.movementX * 0.008, e.movementY * 0.008);
});
ui.scene.addEventListener("keydown", e => {
  const step = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
  if (!step) return;
  e.preventDefault();
  rotate(...step);
});

ui.dist.addEventListener("change", () => { setDistribution(); setGiven(true); });
ui.rho.addEventListener("input", setDistribution);
for (const r of radios) r.addEventListener("change", () => setGiven(true));
ui.slice.addEventListener("input", () => { ui.proj.value = 0; render(); });
ui.proj.addEventListener("input", renderScene);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", renderScene);

setDistribution();
setGiven(true);

let width = ui.section.clientWidth;
new ResizeObserver(() => {
  if (ui.section.clientWidth === width) return;
  width = ui.section.clientWidth;
  render();
}).observe(ui.section);
