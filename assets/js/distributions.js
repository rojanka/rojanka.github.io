// Population distributions shared by the applets.
//
// Every distribution has mean, sd, view (the x-range to plot) and sample().
// Continuous ones have pdf(x). Discrete ones have pmf, a list of [value,
// probability] whose values are consecutive integers.

export const normalDraw = () =>
  Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

export const normalPdf = (x, mean = 0, sd = 1) =>
  Math.exp(-0.5 * ((x - mean) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));

export const distributions = {
  uniform: {
    name: "Uniform(0, 1)",
    mean: 0.5, sd: Math.sqrt(1 / 12), view: [-0.5, 1.5],
    pdf: x => (x >= 0 && x <= 1 ? 1 : 0),
    sample: () => Math.random(),
  },
  exponential: {
    name: "Exponential(1)",
    mean: 1, sd: 1, view: [-1, 6],
    pdf: x => (x >= 0 ? Math.exp(-x) : 0),
    sample: () => -Math.log(1 - Math.random()),
  },
  bimodal: {
    name: "Bimodal",
    mean: 0, sd: Math.sqrt(4.25), view: [-5, 5],
    pdf: x => (normalPdf(x, -2, 0.5) + normalPdf(x, 2, 0.5)) / 2,
    sample: () => (Math.random() < 0.5 ? -2 : 2) + 0.5 * normalDraw(),
  },
  die: {
    name: "Fair die",
    mean: 3.5, sd: Math.sqrt(35 / 12), view: [0, 7],
    pmf: [1, 2, 3, 4, 5, 6].map(k => [k, 1 / 6]),
    sample: () => 1 + Math.floor(6 * Math.random()),
  },
  bernoulli: {
    name: "Bernoulli(0.1)",
    mean: 0.1, sd: 0.3, view: [-0.6, 1.6],
    pmf: [[0, 0.9], [1, 0.1]],
    sample: () => (Math.random() < 0.1 ? 1 : 0),
  },
};
