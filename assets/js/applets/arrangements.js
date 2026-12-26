const STEP = 3; // offset between the cards of a pile

const root = document.getElementById("arrangements");
const ui = {};
for (const node of root.querySelectorAll("[data-el]")) ui[node.dataset.el] = node;
const chosen = name => root.querySelector(`input[name="arrangements-${name}"]:checked`).value;

const factorial = m => (m > 1 ? m * factorial(m - 1) : 1);

let n;
let repeats;    // how many times each repeated letter occurs, such as [3, 2] for AAABB
let units;      // the number of objects when each repeated letter forms one block
let tiles = []; // one for each of the n! arrangements, in lexicographic order
let piles = []; // the tiles that spell the same word, the one with rising numbers first
let picked = null;

const tooltip = document.createElement("div");
tooltip.className = "tooltip cards";
tooltip.hidden = true;

function permutations(items) {
  if (items.length === 0) return [[]];
  return items.flatMap((item, i) => permutations(items.toSpliced(i, 1)).map(rest => [item, ...rest]));
}

function build() {
  const word = chosen("letters");
  n = word.length;
  const times = letter => word.split(letter).length - 1;
  const letters = [...new Set(word)];
  repeats = letters.map(times).filter(r => r > 1);
  units = letters.length;

  // Only the letters that occur more than once are numbered.
  const objects = [...word].map((letter, i) => ({
    letter, number: times(letter) > 1 ? i - word.indexOf(letter) + 1 : 0,
  }));
  const face = arrangement => arrangement.map(({ letter, number }) =>
    `<i${number ? ` class="${letter.toLowerCase()}"` : ""}>${letter}${number ? `<sub>${number}</sub>` : ""}</i>`).join("");

  const byWord = new Map();
  tiles = permutations(objects).map((arrangement, index) => {
    const spelled = arrangement.map(o => o.letter).join("");
    if (!byWord.has(spelled))
      byWord.set(spelled, { tiles: [], adjacent: letters.every(l => spelled.includes(l.repeat(times(l)))) });
    const pile = byWord.get(spelled);
    const node = document.createElement("div");
    node.className = "tile";
    node.innerHTML = face(arrangement);
    // In lexicographic order, the arrangement with rising numbers comes first.
    const tile = { index, node, pile, depth: pile.tiles.length };
    node.style.zIndex = 20 - tile.depth;
    pile.tiles.push(tile);
    return tile;
  });
  piles = [...byWord.values()];
  picked = null;
  tooltip.hidden = true;
  ui.outcomes.classList.remove("picking");
  ui.outcomes.replaceChildren(...tiles.map(t => t.node), tooltip);
  render();
}

// Rows of equal cells. The number of columns divides the number of cells if
// possible, so that the last row is full.
function grid(width, number, dx, dy, gap) {
  const most = Math.min(number, Math.floor((width + gap) / dx));
  let columns = most;
  while (columns > most / 2 && number % columns > 0) columns--;
  if (number % columns > 0) columns = most;
  const left = (width - columns * dx + gap) / 2;
  return {
    height: Math.ceil(number / columns) * dy - gap,
    at: i => [left + (i % columns) * dx, Math.floor(i / columns) * dy],
  };
}

function render() {
  const inPiles = chosen("piles") === "1", condition = chosen("condition");
  const width = ui.outcomes.clientWidth;
  const compact = width < 500;
  const m = compact ? { cell: 11, height: 22, gap: 3 } : { cell: 17, height: 26, gap: 6 };
  const cardWidth = n * m.cell + 2;
  const spread = STEP * (piles[0].tiles.length - 1);
  const pileGap = m.gap + 8;
  const separate = grid(width, tiles.length, cardWidth + m.gap, m.height + m.gap, m.gap);
  const stacked = grid(width, piles.length, cardWidth + spread + pileGap, m.height + spread + pileGap, pileGap);
  ui.outcomes.classList.toggle("compact", compact);
  ui.outcomes.classList.toggle("stacked", inPiles);
  // Numbers matter within a pile only when their order does.
  ui.outcomes.classList.toggle("plain", inPiles && condition !== "order");
  ui.outcomes.classList.toggle("ordered", condition === "order");
  // The larger of the two heights, so that the page stays still when they alternate.
  ui.outcomes.style.height = `${Math.max(separate.height, stacked.height)}px`;

  piles.forEach((pile, i) => {
    const [px, py] = stacked.at(i);
    for (const { index, node, depth } of pile.tiles) {
      const [x, y] = inPiles ? [px + STEP * depth, py + spread - STEP * depth] : separate.at(index);
      node.style.transform = `translate(${x}px, ${y}px)`;
      node.style.width = `${cardWidth}px`;
      node.style.height = `${m.height}px`;
      node.classList.toggle("behind", inPiles && depth > 0);
      node.classList.toggle("excluded",
        condition === "adjacent" ? !pile.adjacent : condition === "order" && depth > 0);
    }
  });
  pick(null);
  count(inPiles, condition);
}

const mn = v => `<mn>${v}</mn>`;
const mo = v => `<mo>${v}</mo>`;
const equals = mo("=");
const fact = v => `<mrow>${mn(v)}${mo("!")}</mrow>`;
const fraction = (top, bottom) => `<mfrac><mrow>${top}</mrow><mrow>${bottom}</mrow></mfrac>`;
const show = (node, content) => { node.innerHTML = `<math displaystyle="true">${content}</math>`; };

function count(inPiles, condition) {
  const size = piles[0].tiles.length;
  const within = repeats.map(fact).join(mo("·"));
  const words = fraction(fact(n), within);
  show(ui.cards, fact(n) + equals + mn(tiles.length));
  ui.pilesRow.style.visibility = inPiles ? "" : "hidden";
  show(ui.piles, words + equals + fraction(mn(tiles.length), mn(size)) + equals + mn(piles.length));

  ui.probabilityRow.style.visibility = condition === "none" ? "hidden" : "";
  let formula, favourable, possible;
  if (condition === "order") {
    // One card in each pile.
    [favourable, possible] = inPiles ? [1, size] : [piles.length, tiles.length];
    formula = inPiles ? fraction(mn(1), within) : fraction(`${fact(n)}${mo("/")}${repeats.length > 1 ? `${mo("(")}${within}${mo(")")}` : within}`, fact(n));
  } else {
    const blocks = piles.filter(p => p.adjacent).length;
    [favourable, possible] = inPiles ? [blocks, piles.length] : [blocks * size, tiles.length];
    formula = inPiles
      ? fraction(fact(units), `${fact(n)}${mo("/")}${repeats.length > 1 ? `${mo("(")}${within}${mo(")")}` : within}`)
      : fraction(fact(units) + mo("·") + within, fact(n));
  }
  const value = favourable / possible;
  const rounded = Number(value.toFixed(3));
  show(ui.probability, formula + equals + fraction(mn(favourable), mn(possible))
    + mo(Math.abs(rounded - value) < 1e-9 ? "=" : "≈") + mn(rounded));
}

// Marks the cards of one word: where they lie, or as a list below their pile.
function pick(pile) {
  if (pile === picked) return;
  for (const tile of picked?.tiles ?? []) tile.node.classList.remove("picked");
  picked = pile;
  ui.outcomes.classList.toggle("picking", pile !== null);
  tooltip.hidden = pile === null || chosen("piles") === "0";
  if (pile === null) return;
  for (const tile of pile.tiles) tile.node.classList.add("picked");
  if (tooltip.hidden) return;
  tooltip.replaceChildren(...pile.tiles.map(({ node }) => {
    const card = document.createElement("div");
    card.innerHTML = node.innerHTML;
    card.classList.toggle("excluded", node.classList.contains("excluded"));
    return card;
  }));
  tooltip.style.gridTemplateColumns = `repeat(${Math.min(3, pile.tiles.length)}, auto)`;
  const box = ui.outcomes.getBoundingClientRect(), front = pile.tiles[0].node.getBoundingClientRect();
  const middle = (front.left + front.right) / 2 - box.left;
  tooltip.style.left = `${Math.max(0, Math.min(box.width - tooltip.offsetWidth, middle - tooltip.offsetWidth / 2))}px`;
  tooltip.style.top = `${front.bottom - box.top + 4}px`;
}

const pileAt = e => tiles.find(t => t.node === e.target.closest(".tile"))?.pile ?? null;
ui.outcomes.addEventListener("pointerover", e => pick(pileAt(e)));
ui.outcomes.addEventListener("click", e => pick(pileAt(e)));
ui.outcomes.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") pick(null); });

for (const radio of root.querySelectorAll("input"))
  radio.addEventListener("change", radio.name === "arrangements-letters" ? build : render);

// Browsers may restore earlier control values on reload, so read them here.
build();

let width = ui.outcomes.clientWidth;
new ResizeObserver(() => {
  if (ui.outcomes.clientWidth === width) return;
  width = ui.outcomes.clientWidth;
  render();
}).observe(ui.outcomes);
