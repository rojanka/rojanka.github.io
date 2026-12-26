// A small SVG plot with axes, shared by the applets.

export const el = (tag, attrs = {}, text) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
};

// Round values in [lo, hi], about `count` of them, each with its label.
export function ticks(lo, hi, count) {
  const raw = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map(m => m * power).find(s => s >= raw * 0.999);
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const out = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + 1e-9 * step; i++)
    out.push([i * step, (i * step).toFixed(digits).replace(/^-(0(\.0+)?)$/, "$1").replace("-", "−")]);
  return out;
}

// Clears the container and draws axes. Returns the scales x and y, the pixel
// bounds, and add(), which draws a mark clipped to the horizontal plot range.
// `strip` reserves space, in pixels, between the baseline and the tick labels.
// The vertical axis starts at 0 unless `yMin` is given.
export function plot(container, { xRange, yMin = 0, yMax, xTitle, yTitle, height = 240, strip = 0 }) {
  const width = container.clientWidth;
  const left = 56, right = width - 12, top = 10, bottom = height - 44 - strip;
  const x = v => left + ((v - xRange[0]) / (xRange[1] - xRange[0])) * (right - left);
  const y = v => bottom - ((v - yMin) / (yMax - yMin)) * (bottom - top);

  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "img", "aria-label": `${yTitle}, ${xTitle}` });
  for (const [v, label] of ticks(yMin, yMax, 4)) {
    if (v > yMin) svg.append(el("line", { class: v === 0 ? "axis" : "grid", x1: left, x2: right, y1: y(v), y2: y(v) }));
    svg.append(el("text", { x: left - 8, y: y(v) + 4, "text-anchor": "end" }, label));
  }
  for (const [v, label] of ticks(...xRange, width < 500 ? 6 : 10)) {
    svg.append(el("line", { class: "axis", x1: x(v), x2: x(v), y1: bottom + strip, y2: bottom + strip + 4 }));
    svg.append(el("text", { x: x(v), y: bottom + strip + 17, "text-anchor": "middle" }, label));
  }
  svg.append(el("text", { class: "title", x: (left + right) / 2, y: height - 6, "text-anchor": "middle" }, xTitle));
  svg.append(el("text", { class: "title", transform: `translate(13 ${(top + bottom) / 2}) rotate(-90)`, "text-anchor": "middle" }, yTitle));

  const clipId = `clip-${container.dataset.el}`;
  const clip = el("clipPath", { id: clipId });
  clip.append(el("rect", { x: left, y: 0, width: right - left, height }));
  const marks = el("g", { "clip-path": `url(#${clipId})` });
  svg.append(clip, marks);
  svg.append(el("line", { class: "axis", x1: left, x2: right, y1: bottom, y2: bottom }));

  container.querySelector("svg")?.remove();
  container.prepend(svg);
  return { x, y, left, right, top, bottom, add: (tag, attrs) => marks.append(el(tag, attrs)) };
}

// SVG path through f, evaluated at every pixel.
export function curvePath(p, xRange, f) {
  const points = [];
  for (let px = p.left; px <= p.right; px++) {
    const v = xRange[0] + ((px - p.left) / (p.right - p.left)) * (xRange[1] - xRange[0]);
    points.push(`${px.toFixed(1)},${p.y(f(v)).toFixed(2)}`);
  }
  return "M" + points.join("L");
}
