// Bayes' theorem as a change of population. The first square holds everyone:
// a cause takes P(A_i) of the width, and B takes P(B | A_i) of the height
// there. The second square holds only those who meet the condition.
//
// Probabilities are whole per cent, so in a population of 100 × 100 every
// count is a whole number and nothing has to be rounded. Three equal causes
// get 33 columns each, which makes the population 99 × 100.

const ROWS = 100;
const LEFT = 26, GAP = 36;    // beside the first square, and between the squares
const TOP = 28, BOTTOM = 38;  // above and below a square
const LARGEST = 400;          // side of a square

const root = document.getElementById("bayes");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;
const chosen = name => root.querySelector(`input[name="bayes-${name}"]:checked`).value;
const context = ui.canvas.getContext("2d");

let causes = [];     // { index, columns, inB }, where inB counts the rows in B
let columns;         // of the first square
let onB;             // whether the condition is B, not its complement
let squares = [];    // the places of the two squares, in pixels
let picked = null;   // { index, inB }: the part under the pointer

const count = (cause, inB) => cause.columns * (inB ? cause.inB : ROWS - cause.inB);
const total = inB => causes.reduce((sum, c) => sum + count(c, inB), 0);

const math = content => `<math displaystyle="true">${content}</math>`;
const mi = v => `<mi>${v}</mi>`;
const mn = v => `<mn>${v}</mn>`;
const mo = v => `<mo>${v}</mo>`;
const equals = mo("="), plus = '<mo form="infix">+</mo>', times = mo("·");
const fraction = (top, bottom) => `<mfrac><mrow>${top}</mrow><mrow>${bottom}</mrow></mfrac>`;
const P = (event, given) => mi("P") + mo("(") + event + (given ? mo("|") + given : "") + mo(")");
const a = c => `<msub>${mi("A")}${mn(c.index)}</msub>`;

// At most four decimals, which is exact for a product of two percentages.
const decimal = v => String(Number(v.toFixed(4)));
const rounded = v => {
  const text = v.toFixed(3);
  return (Math.abs(Number(text) - v) < 1e-9 ? equals + mn(decimal(v)) : mo("≈") + mn(text));
};

function read() {
  const n = Number(chosen("causes")), equal = ui.equal.checked;
  const priors = [];
  let left = 100;
  for (let i = 1; i <= 3; i++) {
    ui[`cause${i}`].hidden = i > n;
    if (i > n) continue;
    const slider = ui[`prior${i}`];
    slider.disabled = equal || i === n;
    // The last cause takes the rest, and every cause keeps at least 1 %.
    const value = equal ? Math.floor(100 / n)
      : i === n ? left : Math.min(Math.max(1, Number(slider.value)), left - (n - i));
    left -= value;
    slider.value = value;
    priors.push(value);
    ui[`priorOut${i}`].textContent = equal && n === 3 ? "1/3" : (value / 100).toFixed(2);
    ui[`likelihoodOut${i}`].textContent = (Number(ui[`likelihood${i}`].value) / 100).toFixed(2);
  }
  columns = priors.reduce((sum, v) => sum + v);
  causes = priors.map((v, i) => ({ index: i + 1, columns: v, inB: Number(ui[`likelihood${i + 1}`].value) }));
  onB = chosen("condition") === "B";
}

function write() {
  const b = onB ? mi("B") : `<msup>${mi("B")}${mi("c")}</msup>`;
  const prior = c => columns === 99 ? fraction(mn(1), mn(3)) : mn(decimal(c.columns / 100));
  const likelihood = c => mn(decimal((onB ? c.inB : ROWS - c.inB) / ROWS));
  const everyone = columns * ROWS, inside = total(onB);
  // Each line consists of parts, so that it can break on a narrow screen.
  const sum = term => causes.map((c, i) => (i ? plus : equals) + term(c));
  const lines = [[
    P(b),
    ...sum(c => P(a(c)) + times + P(b, a(c))),
    ...sum(c => prior(c) + times + likelihood(c)),
    columns === 100 ? equals + mn(decimal(inside / everyone)) : rounded(inside / everyone),
  ]];
  for (const c of causes) {
    const parts = [P(a(c), b) + equals + fraction(P(a(c)) + times + P(b, a(c)), P(b))];
    if (inside) parts.push(equals + fraction(mn(count(c, onB)), mn(inside)) + rounded(count(c, onB) / inside));
    lines.push(parts);
  }
  ui.rules.innerHTML = lines.map((parts, i) =>
    `<div>${i ? `<i class="box cause-${i}"></i>` : ""}${parts.map(math).join("")}</div>`).join("");
}

const number = v => v.toLocaleString("en").replace(",", "\u202f");

// The columns and rows for `n` cells in a square, with few empty places and
// cells that are nearly square.
function gridFor(n) {
  let best = null;
  for (let c = Math.max(1, Math.floor(Math.sqrt(n) * .8)); c <= Math.ceil(Math.sqrt(n) * 1.25); c++) {
    const r = Math.ceil(n / c);
    const cost = (c * r - n) / n + .3 * Math.abs(Math.log(c / r));
    if (!best || cost < best.cost) best = { c, r, cost };
  }
  return best;
}

function resize() {
  const width = ui.plot.clientWidth, ratio = devicePixelRatio || 1;
  const stacked = width < 560;
  const room = stacked ? width - LEFT - 8 : (width - LEFT - GAP) / 2;
  // Cells of the first square cover whole pixels of the screen.
  const side = Math.max(1, Math.floor(Math.min(room, LARGEST) * ratio / 100)) * 100 / ratio;
  const content = stacked ? side : 2 * side + GAP;
  const left = LEFT + Math.max(0, (width - LEFT - content) / 2);
  const snap = v => Math.round(v * ratio) / ratio;
  squares = [
    { x: snap(left), y: TOP, side },
    stacked ? { x: snap(left), y: snap(TOP + side + BOTTOM + TOP), side } : { x: snap(left + side + GAP), y: TOP, side },
  ];
  const height = Math.ceil(squares[1].y + side + BOTTOM);
  ui.canvas.style.width = `${width}px`;
  ui.canvas.style.height = `${height}px`;
  ui.canvas.width = Math.round(width * ratio);
  ui.canvas.height = Math.round(height * ratio);
}

function draw() {
  const ratio = devicePixelRatio || 1;
  const style = getComputedStyle(root);
  const colour = name => style.getPropertyValue(name).trim();
  const colours = ["--series-1", "--series-2", "--neutral"].map(colour);
  const text = colour("--text"), muted = colour("--muted");
  const [all, part] = squares, inside = total(onB);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, ui.canvas.width, ui.canvas.height);

  // In pixels of the screen, so that all gaps are sharp and equally wide.
  const cell = (x0, x1, y0, y1) => {
    x0 = Math.round(x0 * ratio);
    y0 = Math.round(y0 * ratio);
    const gap = Math.max(1, Math.round(Math.min(x1 - x0 / ratio, 12) * ratio / 8));
    context.rect(x0, y0, Math.max(1, Math.round(x1 * ratio) - x0 - gap), Math.max(1, Math.round(y1 * ratio) - y0 - gap));
  };
  const faded = (c, inB) => picked && (picked.index !== c.index || picked.inB !== inB);
  const unit = all.side / 100;
  let column = 0;
  for (const c of causes) {
    context.fillStyle = colours[c.index - 1];
    for (const inB of [true, false]) {
      context.beginPath();
      for (let i = column; i < column + c.columns; i++)
        for (let j = inB ? 0 : c.inB; j < (inB ? c.inB : ROWS); j++)
          cell(all.x + i * unit, all.x + (i + 1) * unit, all.y + all.side - (j + 1) * unit, all.y + all.side - j * unit);
      context.globalAlpha = (inB === onB ? .85 : .3) * (faded(c, inB) ? .35 : 1);
      context.fill();
    }
    column += c.columns;
  }

  if (inside) {
    const { c: across, r: down } = gridFor(inside);
    const w = part.side / across, h = part.side / down;
    let i = 0;
    for (const c of causes) {
      context.beginPath();
      for (const end = i + count(c, onB); i < end; i++) {
        const x = part.x + Math.floor(i / down) * w, y = part.y + part.side - (i % down + 1) * h;
        cell(x, x + w, y, y + h);
      }
      context.fillStyle = colours[c.index - 1];
      context.globalAlpha = .85 * (faded(c, onB) ? .35 : 1);
      context.fill();
    }
  }

  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.globalAlpha = 1;
  context.strokeStyle = colour("--axis");
  context.strokeRect(part.x - 2.5, part.y - 2.5, part.side + 4, part.side + 4);
  const write = (value, x, y, { size = 12, align = "center", fill = muted, italic = "" } = {}) => {
    context.font = `${italic} ${size}px ${style.fontFamily}`;
    context.textAlign = align;
    context.fillStyle = fill;
    context.fillText(value, x, y);
    return context.measureText(value).width;
  };
  // Writes pieces after each other; a string is upright, and [s] is italic,
  // [s, "sub"] a subscript and [s, "sup"] a superscript.
  const formula = (pieces, x, y, centred) => {
    const attributes = piece => typeof piece === "string" ? { size: 13 }
      : piece[1] ? { size: 9, shift: piece[1] === "sub" ? 3 : -5, italic: piece[2] ?? "" } : { size: 13, italic: "italic" };
    const wide = pieces.reduce((sum, piece) => {
      const { size, italic = "" } = attributes(piece);
      context.font = `${italic} ${size}px ${style.fontFamily}`;
      return sum + context.measureText(typeof piece === "string" ? piece : piece[0]).width;
    }, 0);
    if (centred) x -= wide / 2;
    for (const piece of pieces) {
      const { size, italic, shift = 0 } = attributes(piece);
      x += write(typeof piece === "string" ? piece : piece[0], x, y + shift, { size, italic, align: "left", fill: text });
    }
  };
  const bottom = all.y + all.side, right = all.x + columns * unit;
  write("0", all.x, bottom + 15);
  write("1", right, bottom + 15);
  write("0", part.x, part.y + part.side + 15);
  write("1", part.x + part.side, part.y + part.side + 15);
  formula([["P"], "(", ["A"], ["i", "sub", "italic"], " | ", ["B"], ...(onB ? [] : [["c", "sup"]]), ")"],
    part.x + part.side / 2, part.y + part.side + 17, true);
  write("0", all.x - 6, bottom, { align: "right" });
  write("1", all.x - 6, all.y + 9, { align: "right" });
  formula([["P"], "(", ["A"], ["i", "sub", "italic"], ")"], (all.x + right) / 2, bottom + 17, true);
  context.save();
  context.translate(all.x - 12, all.y + all.side / 2);
  context.rotate(-Math.PI / 2);
  formula([["P"], "(", ["B"], " | ", ["A"], ["i", "sub", "italic"], ")"], 0, 0, true);
  context.restore();
  formula([["Ω"], `:  ${number(columns * ROWS)}`], all.x, all.y - 11);
  const counts = causes.map(c => number(count(c, onB))).join(" + ");
  formula([["B"], ...(onB ? [] : [["c", "sup"]]), `:  ${counts} = ${number(inside)}`], part.x - 2, part.y - 11);
  ui.canvas.setAttribute("aria-label", `${inside} of ${columns * ROWS} meet the condition: ${counts}`);
}

function pickAt(e) {
  const box = ui.canvas.getBoundingClientRect();
  const x = e.clientX - box.left, y = e.clientY - box.top;
  const [all, part] = squares, inside = total(onB);
  const within = s => x >= s.x && x < s.x + s.side && y > s.y && y <= s.y + s.side;
  let found = null;
  if (within(all)) {
    let column = Math.floor((x - all.x) / all.side * 100);
    const cause = causes.find(c => (column -= c.columns) < 0);
    if (cause) found = { index: cause.index, inB: (all.y + all.side - y) / all.side * ROWS < cause.inB };
  } else if (within(part) && inside) {
    const { c: across, r: down } = gridFor(inside);
    let i = Math.floor((x - part.x) / part.side * across) * down + Math.floor((part.y + part.side - y) / part.side * down);
    const cause = causes.find(c => (i -= count(c, onB)) < 0);
    if (cause) found = { index: cause.index, inB: onB };
  }
  pick(found, x, y);
}

// Marks one part in both squares and gives its size.
function pick(part, x, y) {
  if (part?.index !== picked?.index || part?.inB !== picked?.inB) {
    picked = part;
    draw();
  }
  ui.tooltip.hidden = !part;
  if (!part) return;
  const cause = causes[part.index - 1];
  ui.tooltip.innerHTML = `<i>A</i><sub>${part.index}</sub> ∩ <i>B</i>${part.inB ? "" : "<sup>c</sup>"}: ${number(count(cause, part.inB))}`;
  const left = x - ui.tooltip.offsetWidth / 2;
  ui.tooltip.style.left = `${Math.max(0, Math.min(ui.plot.clientWidth - ui.tooltip.offsetWidth, left))}px`;
  ui.tooltip.style.top = `${y - ui.tooltip.offsetHeight - 12}px`;
}

function update() {
  read();
  pick(null);
  write();
  draw();
}

ui.canvas.addEventListener("pointermove", pickAt);
ui.canvas.addEventListener("click", pickAt);
ui.canvas.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") pick(null); });
// A third cause takes half of what the second one had.
root.querySelector('input[name="bayes-causes"][value="3"]').addEventListener("input", () => {
  ui.prior2.value = Math.floor((100 - Number(ui.prior1.value)) / 2);
});
for (const input of root.querySelectorAll("input")) input.addEventListener("input", update);

// Browsers may restore earlier control values on reload, so read them here.
resize();
update();

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
let width = ui.plot.clientWidth;
new ResizeObserver(() => {
  if (ui.plot.clientWidth === width) return;
  width = ui.plot.clientWidth;
  resize();
  draw();
}).observe(ui.plot);
