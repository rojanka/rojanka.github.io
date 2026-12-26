// Bivariate distributions.
//
// Axis 0 is x and axis 1 is y. Every distribution has
//   range[axis]           the interval to plot
//   given[axis]           the smallest and largest value to condition on
//   f(x, y)               the joint density, or the joint probability if discrete
//   marginal(axis, v)     the marginal density or probability at v
//   support(axis, v)      the interval of the other variable where f > 0, given v
// Discrete distributions take consecutive integer values and have discrete: true.

import { normalPdf } from "./distributions.js";

const both = v => [v, v];

export const jointDistributions = {
  normal: rho => {
    const s = Math.sqrt(1 - rho * rho);
    return {
      range: both([-3.5, 3.5]), given: both([-2.5, 2.5]),
      f: (x, y) => normalPdf(x) * normalPdf(y, rho * x, s),
      marginal: (axis, v) => normalPdf(v),
      support: () => [-3.5, 3.5],
    };
  },
  disc: () => ({
    range: both([-1, 1]), given: both([-0.9, 0.9]),
    f: (x, y) => (x * x + y * y <= 1 + 1e-9 ? 1 / Math.PI : 0),
    marginal: (axis, v) => (2 / Math.PI) * Math.sqrt(Math.max(0, 1 - v * v)),
    support: (axis, v) => {
      const h = Math.sqrt(Math.max(0, 1 - v * v));
      return [-h, h];
    },
  }),
  triangle: () => ({
    range: both([0, 1]), given: both([0, 0.75]),
    f: (x, y) => (x >= 0 && y >= 0 && x + y <= 1 + 1e-9 ? 2 : 0),
    marginal: (axis, v) => 2 * (1 - v),
    support: (axis, v) => [0, 1 - v],
  }),
  sum: () => ({
    range: both([0, 1]), given: both([0, 1]),
    f: (x, y) => x + y,
    marginal: (axis, v) => v + 0.5,
    support: () => [0, 1],
  }),
  // X is the first of two dice and Y is the larger of the two.
  dice: () => ({
    discrete: true,
    range: both([0.5, 6.5]), given: both([1, 6]),
    f: (x, y) => (y < x ? 0 : y === x ? x / 36 : 1 / 36),
    marginal: (axis, v) => (axis === 0 ? 1 / 6 : (2 * v - 1) / 36),
    support: (axis, v) => (axis === 0 ? [v, 6] : [1, v]),
  }),
};

export const jointNames = {
  normal: "Bivariate normal",
  disc: "Uniform on a disc",
  triangle: "Uniform on a triangle",
  sum: "f(x, y) = x + y",
  dice: "Two dice: first, maximum",
};
