const LETTERS = "ABCDE";
const STEP = 3;        // offset between the cards of a pile
const SIZE_HEIGHT = 18; // the group size written below a pile

const root = document.getElementById("order");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;
const chosen = name => root.querySelector(`input[name="order-${name}"]:checked`).value === "1";

let n, k;
let tiles = [];  // one for each of the n^k sequences, in lexicographic order
let groups = []; // the tiles that differ only in order, the sorted sequence first
let picked = null;

const tooltip = document.createElement("div");
tooltip.className = "tooltip";
tooltip.hidden = true;

function build() {
  n = Number(ui.n.value);
  k = Number(ui.k.value);
  ui.nOut.textContent = n;
  ui.kOut.textContent = k;

  let sequences = [""];
  for (let i = 0; i < k; i++)
    sequences = sequences.flatMap(s => [...LETTERS.slice(0, n)].map(letter => s + letter));

  const byKey = new Map();
  tiles = sequences.map((sequence, index) => {
    const key = [...sequence].sort().join("");
    if (!byKey.has(key)) byKey.set(key, { tiles: [], repeated: new Set(key).size < k });
    const group = byKey.get(key);
    const node = document.createElement("div");
    const tile = { sequence, index, node, group, depth: group.tiles.length };
    group.tiles.push(tile);
    node.className = "tile";
    node.classList.toggle("repeated", group.repeated);
    node.classList.toggle("behind", tile.depth > 0);
    node.style.zIndex = 10 - tile.depth;
    return tile;
  });
  groups = [...byKey.values()];
  picked = null;
  tooltip.hidden = true;
  ui.outcomes.classList.remove("picking");
  ui.outcomes.replaceChildren(...tiles.map(t => t.node), tooltip);
  render();
}

// Sequences in n × n blocks: the first element gives the block, the second the
// row and the third the column. Shorter sequences fill one block or one row.
function sequenceLayout(width, m) {
  const dx = m.width + m.gap, dy = m.height + m.gap;
  const blockWidth = n * dx - m.gap, blockHeight = (k > 1 ? n : 1) * dy - m.gap;
  const blocks = k > 2 ? n : 1;
  const perRow = Math.min(blocks, Math.max(1, Math.floor((width + m.blockGap) / (blockWidth + m.blockGap))));
  const left = (width - perRow * (blockWidth + m.blockGap) + m.blockGap) / 2;
  return {
    height: Math.ceil(blocks / perRow) * (blockHeight + m.blockGap) - m.blockGap,
    at({ index }) {
      const block = Math.floor(index / n ** 2);
      return [
        left + (block % perRow) * (blockWidth + m.blockGap) + (index % n) * dx,
        Math.floor(block / perRow) * (blockHeight + m.blockGap) + (Math.floor(index / n) % n) * dy,
      ];
    },
  };
}

// One pile for each group; its cards are shifted up and to the right.
function pileLayout(width, m) {
  const spread = STEP * (Math.max(...groups.map(g => g.tiles.length)) - 1);
  const dx = m.setWidth + spread + m.blockGap, dy = m.height + spread + SIZE_HEIGHT + m.gap;
  const columns = Math.min(groups.length, Math.max(1, Math.floor((width + m.blockGap) / dx)));
  const left = (width - columns * dx + m.blockGap) / 2;
  return {
    height: Math.ceil(groups.length / columns) * dy - m.gap,
    at: i => [left + (i % columns) * dx, Math.floor(i / columns) * dy + spread],
  };
}

function render() {
  const order = chosen("order"), repetition = chosen("repetition");
  const width = ui.outcomes.clientWidth;
  const compact = width < 500;
  const m = compact
    ? { width: 28, setWidth: 54, height: 26, gap: 4, blockGap: 10 }
    : { width: 38, setWidth: 66, height: 28, gap: 5, blockGap: 14 };
  const sequences = sequenceLayout(width, m), piles = pileLayout(width, m);
  ui.outcomes.classList.toggle("compact", compact);
  // The larger of the two heights, so that the page stays still when they alternate.
  ui.outcomes.style.height = `${Math.max(sequences.height, piles.height)}px`;

  for (const node of ui.outcomes.querySelectorAll(".size")) node.remove();
  groups.forEach((group, i) => {
    const excluded = group.repeated && !repetition;
    const [px, py] = piles.at(i);
    for (const tile of group.tiles) {
      const [x, y] = order ? sequences.at(tile) : [px + STEP * tile.depth, py - STEP * tile.depth];
      const { node } = tile;
      node.style.transform = `translate(${x}px, ${y}px)`;
      node.style.width = `${order ? m.width : m.setWidth}px`;
      node.style.height = `${m.height}px`;
      node.textContent = order || tile.depth > 0 ? tile.sequence : `{${[...tile.sequence].join(", ")}}`;
      node.classList.toggle("excluded", excluded);
      node.classList.toggle("behind", !order && tile.depth > 0);
    }
    if (order || excluded) return;
    const size = document.createElement("div");
    size.className = "size";
    size.textContent = group.tiles.length;
    size.style.width = `${m.setWidth}px`;
    size.style.transform = `translate(${px}px, ${py + m.height + 1}px)`;
    ui.outcomes.append(size);
  });
  pick(null);
  count(order, repetition);
}

const math = content => `<math displaystyle="true">${content}</math>`;
const mi = v => `<mi>${v}</mi>`;
const mn = v => `<mn>${v}</mn>`;
const mo = v => `<mo>${v}</mo>`;
const binomial = (top, bottom) =>
  `<mrow>${mo("(")}<mfrac linethickness="0"><mrow>${top}</mrow><mrow>${bottom}</mrow></mfrac>${mo(")")}</mrow>`;

function count(order, repetition) {
  const included = groups.filter(g => repetition || !g.repeated);
  const sequences = included.reduce((sum, g) => sum + g.tiles.length, 0);
  // n(n − 1)⋯(n − k + 1), which is 0 when k > n
  const product = Array.from({ length: k }, (_, i) => mn(n - i)).join(mo("·"));
  const minus = mo("−"), equals = mo("=");
  let formula;
  if (order && repetition)
    formula = `<msup>${mi("n")}${mi("k")}</msup>${equals}<msup>${mn(n)}${mn(k)}</msup>`;
  else if (order)
    formula = mi("n") + mo("(") + mi("n") + minus + mn(1) + mo(")") + mo("⋯")
      + mo("(") + mi("n") + minus + mi("k") + mo("+") + mn(1) + mo(")") + (k > 1 ? equals + product : "");
  else if (repetition)
    formula = binomial(mi("n") + mo("+") + mi("k") + minus + mn(1), mi("k")) + equals + binomial(mn(n + k - 1), mn(k));
  else
    formula = binomial(mi("n"), mi("k")) + equals + `<mfrac><mrow>${product}</mrow><mrow>${mn(k)}${mo("!")}</mrow></mfrac>`;
  ui.count.innerHTML = math(formula + equals + mn(order ? sequences : included.length));

  // The ordered outcomes, as number of groups · group size, summed over the sizes.
  ui.sizesRow.style.visibility = order ? "hidden" : "";
  const numbers = new Map();
  for (const g of included) numbers.set(g.tiles.length, (numbers.get(g.tiles.length) ?? 0) + 1);
  const terms = [...numbers].sort(([a], [b]) => a - b).map(([size, number]) => mn(number) + mo("·") + mn(size));
  ui.sizes.innerHTML = math((terms.length ? terms.join(mo("+")) + equals : "") + mn(sequences));
}

// Marks a group: its sequences where they stand, or its pile with a list of them.
function pick(group) {
  if (group && group.repeated && !chosen("repetition")) group = null;
  if (group === picked) return;
  for (const tile of picked?.tiles ?? []) tile.node.classList.remove("picked");
  picked = group;
  ui.outcomes.classList.toggle("picking", group !== null);
  tooltip.hidden = group === null || chosen("order");
  if (group === null) return;
  for (const tile of group.tiles) tile.node.classList.add("picked");
  if (tooltip.hidden) return;
  tooltip.textContent = group.tiles.map(t => t.sequence).join("  ");
  const box = ui.outcomes.getBoundingClientRect(), front = group.tiles[0].node.getBoundingClientRect();
  const middle = (front.left + front.right) / 2 - box.left;
  tooltip.style.left = `${Math.max(0, Math.min(box.width - tooltip.offsetWidth, middle - tooltip.offsetWidth / 2))}px`;
  tooltip.style.top = `${front.bottom - box.top + SIZE_HEIGHT}px`;
}

const groupAt = e => tiles.find(t => t.node === e.target)?.group ?? null;
ui.outcomes.addEventListener("pointerover", e => pick(groupAt(e)));
ui.outcomes.addEventListener("click", e => pick(groupAt(e)));
ui.outcomes.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") pick(null); });

for (const radio of root.querySelectorAll("input[type=radio]")) radio.addEventListener("change", render);
for (const slider of [ui.n, ui.k]) slider.addEventListener("input", build);

// Browsers may restore earlier control values on reload, so read them here.
build();

let width = ui.outcomes.clientWidth;
new ResizeObserver(() => {
  if (ui.outcomes.clientWidth === width) return;
  width = ui.outcomes.clientWidth;
  render();
}).observe(ui.outcomes);
