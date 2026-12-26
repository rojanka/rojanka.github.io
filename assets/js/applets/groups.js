const COLOURS = ["blue", "orange", "grey"];

const root = document.getElementById("groups");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;

let sizes;       // balls of each colour in the urn
let drawn;       // balls in one selection
let splits = []; // the ways to divide the drawn balls between the colours, such as [2, 1, 0]
let split;       // the one shown in the table

// Subsets of {1, …, n} with k elements, in lexicographic order.
function subsets(n, k, from = 1) {
  if (k === 0) return [[]];
  const result = [];
  for (let first = from; first <= n - k + 1; first++)
    for (const rest of subsets(n, k - 1, first + 1)) result.push([first, ...rest]);
  return result;
}
const choose = (n, k) => subsets(n, k).length;
const waysPerColour = s => s.map((k, c) => choose(sizes[c], k));
const product = values => values.reduce((a, b) => a * b, 1);
const sum = values => values.reduce((a, b) => a + b, 0);

function element(className, ...children) {
  const node = document.createElement("div");
  node.className = className;
  node.append(...children);
  return node;
}
function ball(c, number) {
  const node = element(`ball ${COLOURS[c]}`, String(number));
  node.dataset.ball = `${c}-${number}`;
  return node;
}

// The colours that span the rows, the columns and the separate tables. Colours
// of which nothing is drawn come last, because they contribute a factor of 1.
function dimensions(s) {
  const order = [0, 1, 2].sort((a, b) => (s[b] > 0) - (s[a] > 0) || a - b);
  return order.map(c => ({ c, sets: subsets(sizes[c], s[c]) }));
}

function build(event) {
  const before = split;
  sizes = COLOURS.map(name => Number(ui[name].value));
  drawn = Number(ui.drawn.value);
  for (const name of [...COLOURS, "drawn"]) ui[`${name}Out`].textContent = ui[name].value;

  ui.urn.replaceChildren(...sizes.flatMap((n, c) => Array.from({ length: n }, (_, i) => ball(c, i + 1))));

  splits = [];
  for (let blue = Math.min(drawn, sizes[0]); blue >= 0; blue--)
    for (let orange = Math.min(drawn - blue, sizes[1]); orange >= 0; orange--)
      if (drawn - blue - orange <= sizes[2]) splits.push([blue, orange, drawn - blue - orange]);
  // Keep the split if it is still possible. Otherwise show the most common one.
  const counts = splits.map(s => product(waysPerColour(s)));
  split = splits.find(s => String(s) === String(before)) ?? splits[counts.indexOf(Math.max(...counts))];
  if (!event) split = splits.find(s => String(s) === "2,1,0") ?? split;

  ui.splits.replaceChildren(...splits.map(splitButton));
  layout();
  show();
}

// A button with one small square for each selection, arranged as in the table.
function splitButton(s) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "groups-split";
  input.checked = s === split;
  input.setAttribute("aria-label", s.map((k, c) => `${k} ${COLOURS[c]}`).join(", "));
  input.addEventListener("change", () => { split = s; show(); });
  const dots = element("dots", ...s.flatMap((k, c) => Array.from({ length: k }, () => element(`ball ${COLOURS[c]}`))));
  const [rows, columns, tables] = dimensions(s).map(d => d.sets.length);
  const map = element("map", ...Array.from({ length: tables }, () => {
    const node = element("cells");
    node.style.setProperty("--rows", rows);
    node.style.setProperty("--columns", columns);
    return node;
  }));
  const face = document.createElement("span");
  face.append(dots, map, String(rows * columns * tables));
  label.append(input, face);
  return label;
}

// One table for each choice of the third colour. The first colour gives the
// row, the second the column, and each cell is one selection.
function tablesFor(s) {
  const [rows, columns, tables] = dimensions(s);
  const balls = ({ c }, set) => set.map(number => ball(c, number));
  const nodes = tables.sets.map(third => {
    const node = element("selections", element("head", ...balls(tables, third)));
    node.style.setProperty("--columns", columns.sets.length);
    for (const second of columns.sets) node.append(element("head column", ...balls(columns, second)));
    for (const first of rows.sets) {
      node.append(element("head row", ...balls(rows, first)));
      for (const second of columns.sets)
        node.append(element("card", ...[[rows, first], [columns, second], [tables, third]]
          .sort(([a], [b]) => a.c - b.c).flatMap(([d, set]) => balls(d, set))));
    }
    return node;
  });
  return nodes;
}

// Reserves the height of the tallest table, so that the page stays still when
// another split is chosen.
function layout() {
  const compact = root.clientWidth < 500;
  root.classList.toggle("compact", compact);
  root.style.setProperty("--per-line", compact && drawn > 2 ? 2 : drawn);
  ui.table.style.minHeight = "";
  let height = 0;
  for (const s of splits) {
    ui.table.replaceChildren(...tablesFor(s));
    height = Math.max(height, ui.table.offsetHeight);
  }
  ui.table.style.minHeight = `${height}px`;
}

const mn = v => `<mn>${v}</mn>`;
const mo = v => `<mo>${v}</mo>`;
const equals = mo("=");
const binomial = (top, bottom, colour = "") =>
  `<mrow class="${colour}">${mo("(")}<mfrac linethickness="0">${mn(top)}${mn(bottom)}</mfrac>${mo(")")}</mrow>`;
const fraction = (top, bottom) => `<mfrac>${mn(top)}${mn(bottom)}</mfrac>`;
const write = (node, content) => { node.innerHTML = `<math displaystyle="true">${content}</math>`; };

function show() {
  ui.table.replaceChildren(...tablesFor(split));
  mark(null);

  const colours = [0, 1, 2].filter(c => sizes[c] > 0);
  const ways = waysPerColour(split);
  const selected = product(ways), all = choose(sum(sizes), drawn);
  write(ui.all, binomial(sum(sizes), drawn) + equals + mn(all));
  write(ui.selected, colours.map(c => binomial(sizes[c], split[c], COLOURS[c])).join(mo("·")) + equals
    + colours.map(c => mn(ways[c])).join(mo("·")) + equals + mn(selected));
  const value = selected / all, rounded = Number(value.toFixed(3));
  write(ui.probability, fraction(selected, all) + mo(Math.abs(rounded - value) < 1e-9 ? "=" : "≈") + mn(rounded));
}

// Marks a selection in the urn and in the heads of its row, column and table.
// A head marks every selection that contains its balls.
function mark(target) {
  root.classList.toggle("picking", target !== null);
  const numbers = node => [...node.querySelectorAll(".ball")].map(b => b.dataset.ball);
  const wanted = target ? numbers(target) : [];
  const isCard = target?.classList.contains("card");
  for (const node of ui.urn.children) node.classList.toggle("picked", wanted.includes(node.dataset.ball));
  for (const node of ui.table.querySelectorAll(".card, .head")) {
    const own = numbers(node);
    node.classList.toggle("picked", target !== null && own.length > 0 && (
      node.classList.contains("card") ? wanted.every(b => own.includes(b))
        : isCard ? own.every(b => wanted.includes(b)) : String(own) === String(wanted)));
  }
}

const targetOf = e => {
  const node = e.target.closest(".card, .head");
  return node?.querySelector(".ball") ? node : null;
};
ui.table.addEventListener("pointerover", e => mark(targetOf(e)));
ui.table.addEventListener("click", e => mark(targetOf(e)));
ui.table.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") mark(null); });

for (const name of [...COLOURS, "drawn"]) ui[name].addEventListener("input", build);

// Browsers may restore earlier control values on reload, so read them here.
build();

let width = root.clientWidth;
new ResizeObserver(() => {
  if (root.clientWidth === width) return;
  width = root.clientWidth;
  layout();
  show();
}).observe(root);
