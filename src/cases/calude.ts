/**
 * Worked examples from two papers by Calude, Dinneen & Hua — the first worked
 * examples in this library that do not come from Glover et al. (2019):
 *
 * - `calude2017`: "QUBO formulations for the graph isomorphism problem and
 *   related problems" (Theoretical Computer Science, 2017), §3.2. Page numbers
 *   are those of the 16-page corrected proof its `Reference.edition` names.
 * - `calude2020`: "Quantum solutions for densest k-subgraph problems" (Journal
 *   of Membrane Computing, 2020), §3 and §5. Page numbers count from the first
 *   page of the publisher PDF, whose pages are unnumbered.
 *
 * Each case below says which of the two it means by "the paper".
 *
 * **How both papers print Q.** Upper-triangular: the cell above the diagonal
 * holds the whole coefficient of `xᵢxⱼ`, and the cells below it are blank
 * (2017) or printed as 0 (2020). So every `paperQ` here is stored exactly as
 * printed, with `paperQLayout: 'upperTriangular'`, and the harness converts
 * the derived symmetric Q into that layout before the diff — never the other
 * way round. Both papers also drop the additive constant from Q; only one of
 * the four tables says by how much (`paperConstantSource`).
 *
 * The penalty recipes are Glover et al.'s (`transform1`); the weight `P` is
 * each paper's own (1 in 2017, α in 2020).
 */

import type { ConstrainedModel, Constraint, QuboCase, VarMeta } from '../types';
import { sub, unitRow } from './helpers';

// ── Graph isomorphism (Calude et al. 2017, §3.2) ────────────────────────────

/**
 * The direct formulation of §3.2 (eqs 2–4, pp.3–4) as a constrained model.
 *
 * Variable `x_{i,i'}` says vertex `i` of G₁ maps to vertex `i'` of G₂. The paper
 * numbers it `d = n·i + i' + 1` (§3.2.2, p.6; §3.2.3, p.6), so its 0-based
 * index here is `n·i + i'`.
 *
 * - The objective is `Σ_{ij∈E₁} P_{i,j}` (eq 4): for every edge `ij` of G₁
 *   and every pair `(i', j')` that is NOT an edge of G₂ — `i' = j'` included,
 *   since a simple graph has no loops — the term `x_{i,i'} x_{j,j'}` with
 *   coefficient 1.
 * - `H` (eq 3) is two families of one-hot rows: each vertex of G₁ has exactly
 *   one image, each vertex of G₂ exactly one preimage. Each is a
 *   `(1 − Σx)²`, which is Transformation #1 on `Σx = 1` at weight 1, so the
 *   paper's weight is `P = 1`.
 *
 * `E₁` and `E₂` are given 0-based, as the paper prints them.
 */
function isomorphismModel(
  n: number,
  e1: [number, number][],
  e2: [number, number][],
): ConstrainedModel {
  const N = n * n;
  const idx = (i: number, a: number) => n * i + a;
  const adj2 = (a: number, b: number) =>
    e2.some(([u, v]) => (u === a && v === b) || (u === b && v === a));

  const varMeta: VarMeta[] = [];
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < n; a++) {
      varMeta.push({
        name: `x${sub(idx(i, a) + 1)}`,
        kind: 'decision',
        origin: `x${sub(i)},${sub(a)}`,
      });
    }
  }

  const quadratic: ConstrainedModel['quadratic'] = [];
  for (const [i, j] of e1) {
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (!adj2(a, b)) quadratic.push({ i: idx(i, a), j: idx(j, b), coef: 1 });
      }
    }
  }

  const constraints: Constraint[] = [];
  for (let i = 0; i < n; i++) {
    constraints.push(
      unitRow(
        N,
        Array.from({ length: n }, (_, a) => idx(i, a)),
        '=',
        1,
        'transform1',
        `vertex ${i} of G₁ has exactly one image`,
      ),
    );
  }
  for (let a = 0; a < n; a++) {
    constraints.push(
      unitRow(
        N,
        Array.from({ length: n }, (_, i) => idx(i, a)),
        '=',
        1,
        'transform1',
        `vertex ${a} of G₂ has exactly one preimage`,
      ),
    );
  }

  return {
    sense: 'min',
    numVars: N,
    varMeta,
    linear: new Array<number>(N).fill(0),
    quadratic,
    constraints,
  };
}

/**
 * Calude et al. (2017) §3.2.2, pp.5–6 — Graph Isomorphism on the path P₃.
 *
 * G₁ has edges {0,1}, {1,2} and G₂ has {0,1}, {0,2}: two copies of P₃ whose
 * centres are 1 and 0. There are 9 variables. The paper prints Q
 * upper-triangular in Table 1 (p.6): −2 on the diagonal (each variable sits in
 * one row and one column family, −1 from each), 2 between two variables of
 * the same one-hot family, plus 1 for each `P_{i,j}` term — hence the 3s.
 *
 * The paper states the dropped constant: 6, one per one-hot row (p.6). It
 * proves only that `F = 0` exactly at an isomorphism (Theorem 4, p.5), so the
 * case uses graphs that ARE isomorphic, where the optimum is that 0: `xᵀQx =
 * −6`. Both isomorphisms map vertex 1 to vertex 0; the paper lists them as its
 * two optimal solutions, and the harness requires them to be the only ones.
 *
 * The weight on H is 1 in eq 3 and is not a free parameter in the paper. The
 * slider is ours; any `P > 0` keeps the optimum feasible here (see
 * `docs/CASE_CATALOG.md`).
 */
export const graphIsomorphismP3: QuboCase = {
  source: 'worked',
  id: 'graph-isomorphism-p3',
  ref: 'calude2017',
  section: '§3.2.2',
  pages: [5, 6],
  group: 'general',
  penalty: { paperValue: 1, min: 0, max: 4, step: 0.5 },
  editable: false,
  model: isomorphismModel(
    3,
    [
      [0, 1],
      [1, 2],
    ],
    [
      [0, 1],
      [0, 2],
    ],
  ),
  // Table 1, p.6, as printed: upper-triangular, blank cells stored as 0.
  paperQLayout: 'upperTriangular',
  paperQ: [
    [-2, 2, 2, 3, 0, 0, 2, 0, 0],
    [0, -2, 2, 0, 3, 1, 0, 2, 0],
    [0, 0, -2, 0, 1, 3, 0, 0, 2],
    [0, 0, 0, -2, 2, 2, 3, 0, 0],
    [0, 0, 0, 0, -2, 2, 0, 3, 1],
    [0, 0, 0, 0, 0, -2, 0, 1, 3],
    [0, 0, 0, 0, 0, 0, -2, 2, 2],
    [0, 0, 0, 0, 0, 0, 0, -2, 2],
    [0, 0, 0, 0, 0, 0, 0, 0, -2],
  ],
  paperConstant: 6, // "we have removed a constant value of 6" (p.6)
  paperConstantSource: 'printed',
  // x₁ and x₂ of p.6. F = 0 at both (Theorem 4), so xᵀQx = 0 − 6.
  paperSolution: { x: [0, 1, 0, 1, 0, 0, 0, 0, 1], yQubo: -6, yOriginal: 0 },
  paperOptima: [
    [0, 1, 0, 1, 0, 0, 0, 0, 1],
    [0, 0, 1, 1, 0, 0, 0, 1, 0],
  ],
};

/** The 4-cycle of §3.2.3: edges {0,1}, {1,2}, {2,3}, {0,3}. */
const C4_EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [0, 3],
];

/**
 * Calude et al. (2017) §3.2.3, pp.6–7 — Graph Isomorphism of the cycle C₄ with
 * itself.
 *
 * Same formulation as `graphIsomorphismP3`, 16 variables, Q printed
 * upper-triangular in Table 2 (p.6). Its own case rather than a second fixture
 * of the P₃ case: it is a separate instance with its own Q, constant and set
 * of optima, and as a case it passes through every check a worked example
 * gets — the diff, the constant, the optima, the constrained search, the
 * Python port and the emitted programs — with no second verification path.
 *
 * The paper does NOT print this table's constant. Eq 3 gives it: 8 one-hot
 * rows, each contributing 1, so 8 (`paperConstantSource: 'formula'`).
 *
 * The isomorphisms of C₄ onto itself are its 8 automorphisms (4 starting
 * vertices × 2 directions); the paper lists all eight as x₁…x₈ (pp.6–7), and
 * the harness requires exactly those eight optima.
 */
export const graphIsomorphismC4: QuboCase = {
  source: 'worked',
  id: 'graph-isomorphism-c4',
  ref: 'calude2017',
  section: '§3.2.3',
  pages: [6, 7],
  group: 'general',
  penalty: { paperValue: 1, min: 0, max: 4, step: 0.5 },
  editable: false,
  model: isomorphismModel(4, C4_EDGES, C4_EDGES),
  // Table 2, p.6, as printed: upper-triangular, blank cells stored as 0.
  paperQLayout: 'upperTriangular',
  paperQ: [
    [-2, 2, 2, 2, 3, 0, 1, 0, 2, 0, 0, 0, 3, 0, 1, 0],
    [0, -2, 2, 2, 0, 3, 0, 1, 0, 2, 0, 0, 0, 3, 0, 1],
    [0, 0, -2, 2, 1, 0, 3, 0, 0, 0, 2, 0, 1, 0, 3, 0],
    [0, 0, 0, -2, 0, 1, 0, 3, 0, 0, 0, 2, 0, 1, 0, 3],
    [0, 0, 0, 0, -2, 2, 2, 2, 3, 0, 1, 0, 2, 0, 0, 0],
    [0, 0, 0, 0, 0, -2, 2, 2, 0, 3, 0, 1, 0, 2, 0, 0],
    [0, 0, 0, 0, 0, 0, -2, 2, 1, 0, 3, 0, 0, 0, 2, 0],
    [0, 0, 0, 0, 0, 0, 0, -2, 0, 1, 0, 3, 0, 0, 0, 2],
    [0, 0, 0, 0, 0, 0, 0, 0, -2, 2, 2, 2, 3, 0, 1, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, -2, 2, 2, 0, 3, 0, 1],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -2, 2, 1, 0, 3, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -2, 0, 1, 0, 3],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -2, 2, 2, 2],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -2, 2, 2],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -2, 2],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -2],
  ],
  paperConstant: 8, // not printed: 2n = 8 one-hot rows of eq 3, each `(1 − Σx)²`
  paperConstantSource: 'formula',
  // x₁ of p.6, the identity map. F = 0 (Theorem 4), so xᵀQx = 0 − 8.
  paperSolution: {
    x: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    yQubo: -8,
    yOriginal: 0,
  },
  // x₁ … x₈, pp.6–7, in the paper's order.
  paperOptima: [
    [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0],
    [0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0],
    [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0],
    [0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1],
    [0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0],
  ],
};

// ── Densest k-subgraph (Calude et al. 2020, §3 and §5) ───────────────────────

/**
 * The bipartite graph of Fig. 1 (Calude et al. 2020, §3.1, p.3), 0-based as
 * printed: parts {0,…,4} and {5,…,9}, 12 edges.
 */
export const DKS_EDGES: [number, number][] = [
  [0, 6],
  [1, 5],
  [1, 6],
  [1, 7],
  [2, 6],
  [2, 7],
  [2, 8],
  [2, 9],
  [3, 7],
  [3, 8],
  [3, 9],
  [4, 8],
];

/** Order of the Fig. 1 graph; also the paper's α (Theorem 1, Corollary 1). */
const DKS_ORDER = 10;
/** The subgraph order k of §3.1 and §5.1. */
const DKS_K = 5;

/** `x₀ … x₉`, named as the paper names them (0-based). */
function zeroBasedVars(from: number, to: number): VarMeta[] {
  const out: VarMeta[] = [];
  for (let v = from; v < to; v++) out.push({ name: `x${sub(v)}`, kind: 'decision' });
  return out;
}

/**
 * Calude et al. (2020) §3.1, pp.3–4 — Densest k-subgraph on the bipartite
 * graph of Fig. 1, `k = 5`, every edge weight 1.
 *
 * Eq 1 (§3, p.2) minimises `F = α(Σxᵢ − k)² − Σ_{ij∈E} W_ij xᵢxⱼ`. Here that
 * is the original objective `min −Σ_{ij∈E} xᵢxⱼ` (minus the number of edges
 * kept) under the cardinality row `Σxᵢ = 5`, closed with Transformation #1 at
 * `P = α`. The paper sets `α = n = 10`, the bound Theorem 1 proves sufficient
 * for weights in [−1, 1] (Corollary 1 for constant weights).
 *
 * Table 1 (p.4) prints Q upper-triangular with explicit zeros below the
 * diagonal: `α(1 − 2k) = −90` on the diagonal, `2α = 20` above it, `2α − 1 =
 * 19` on the 12 edges. The constant `αk² = 250` is not printed anywhere; it is
 * eq 1's, evaluated here (`paperConstantSource: 'formula'`).
 *
 * The paper states the optimum is unique: {2, 3, 7, 8, 9}, which keeps 6
 * edges. So `yOriginal = −6` (Theorem 1's "total edge weight is −x*", with x*
 * the value of F) and `xᵀQx = −6 − 250 = −256` — a number the paper never
 * prints, because its table and its theorem disagree about the constant (see
 * the comparison notes in `docs/COVERAGE.md`).
 *
 * Structurally this is `max-diversity` with edge weights and a minimising
 * sign; what is new is that the paper proves its weight.
 */
export const densestKSubgraph: QuboCase = {
  source: 'worked',
  id: 'densest-k-subgraph',
  ref: 'calude2020',
  section: '§3.1',
  pages: [3, 4],
  group: 'general',
  penalty: { paperValue: DKS_ORDER, min: 0, max: 20, step: 0.5 },
  editable: false,
  model: {
    sense: 'min',
    numVars: DKS_ORDER,
    varMeta: zeroBasedVars(0, DKS_ORDER),
    linear: new Array<number>(DKS_ORDER).fill(0),
    quadratic: DKS_EDGES.map(([i, j]) => ({ i, j, coef: -1 })),
    constraints: [
      unitRow(
        DKS_ORDER,
        Array.from({ length: DKS_ORDER }, (_, j) => j),
        '=',
        DKS_K,
        'transform1',
        `choose exactly ${DKS_K} vertices`,
      ),
    ],
  },
  // Table 1, p.4, as printed: upper-triangular, zeros below the diagonal printed.
  paperQLayout: 'upperTriangular',
  paperQ: [
    [-90, 20, 20, 20, 20, 20, 19, 20, 20, 20],
    [0, -90, 20, 20, 20, 19, 19, 19, 20, 20],
    [0, 0, -90, 20, 20, 20, 19, 19, 19, 19],
    [0, 0, 0, -90, 20, 20, 20, 19, 19, 19],
    [0, 0, 0, 0, -90, 20, 20, 20, 19, 20],
    [0, 0, 0, 0, 0, -90, 20, 20, 20, 20],
    [0, 0, 0, 0, 0, 0, -90, 20, 20, 20],
    [0, 0, 0, 0, 0, 0, 0, -90, 20, 20],
    [0, 0, 0, 0, 0, 0, 0, 0, -90, 20],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, -90],
  ],
  paperConstant: 250, // αk² = 10 · 5², from eq 1; the table omits it
  paperConstantSource: 'formula',
  paperSolution: { x: [0, 0, 1, 1, 0, 0, 0, 1, 1, 1], yQubo: -256, yOriginal: -6 },
  // "This QUBO has a unique optimal solution" (p.3).
  paperOptima: [[0, 0, 1, 1, 0, 0, 0, 1, 1, 1]],
};

/** The specified subset S of §5.1; the paper relabels so that S = {0, …, c−1}. */
const DKS_S = [0, 1, 2, 3];

/**
 * Calude et al. (2020) §5.1, p.5 — the specified-subset variant: the same graph
 * and `k = 5`, but the subgraph must contain S = {0, 1, 2, 3}.
 *
 * Eq 7 (§5, p.5) fixes the variables of S to 1 and keeps only `x_c … x_{n−1}`,
 * here `x₄ … x₉` (6 variables, named as the paper names them). It minimises
 * `α(Σ_{i≥c} xᵢ − (k − c))² − Σ_{ij∈E, i,j∉S} W_ij xᵢxⱼ − Σ_{ij∈E, i∈S, j∉S}
 * W_ij xⱼ`, so the original model is: one vertex to add (`Σ = k − c = 1`), the
 * linear objective `−(edges from j into S)` on each `x_j`, and `−1` on the one
 * edge outside S, {4, 8}. Edges inside S are a constant and drop out; here
 * there are none.
 *
 * α is 10, the graph's order — "all other parameters are the same" as §3.1
 * (p.5), and Table 2's diagonal (−10 − degree into S) confirms it — not the 6
 * QUBO variables.
 *
 * Table 2 (p.5) is printed upper-triangular with explicit zeros. The constant
 * `α(k − c)² = 10` is not printed (`paperConstantSource: 'formula'`).
 *
 * The paper lists two optima, adding vertex 6 or vertex 7 (3 edges into S
 * each). It prints the second as `[0, 0, −0, 1, −0, 0]`: a typesetting slip,
 * stored here as 0 (see `docs/COVERAGE.md`). With S restored the subgraph
 * keeps 3 edges, so `yOriginal = −3` and `xᵀQx = −3 − 10 = −13`.
 */
export const densestKSubgraphFixedSubset: QuboCase = {
  source: 'worked',
  id: 'densest-k-subgraph-fixed-subset',
  ref: 'calude2020',
  section: '§5.1',
  pages: [5, 5],
  group: 'general',
  penalty: { paperValue: DKS_ORDER, min: 0, max: 20, step: 0.5 },
  editable: false,
  model: (() => {
    const c = DKS_S.length;
    const n = DKS_ORDER - c;
    const inS = (v: number) => DKS_S.includes(v);
    const linear = new Array<number>(n).fill(0);
    const quadratic: ConstrainedModel['quadratic'] = [];
    for (const [a, b] of DKS_EDGES) {
      if (inS(a) && !inS(b)) linear[b - c] -= 1;
      else if (!inS(a) && inS(b)) linear[a - c] -= 1;
      else if (!inS(a) && !inS(b)) quadratic.push({ i: a - c, j: b - c, coef: -1 });
    }
    return {
      sense: 'min' as const,
      numVars: n,
      varMeta: zeroBasedVars(c, DKS_ORDER),
      linear,
      quadratic,
      constraints: [
        unitRow(
          n,
          Array.from({ length: n }, (_, j) => j),
          '=',
          DKS_K - c,
          'transform1',
          `add exactly ${DKS_K - c} vertex outside S`,
        ),
      ],
    };
  })(),
  // Table 2, p.5, as printed: upper-triangular, zeros below the diagonal printed.
  paperQLayout: 'upperTriangular',
  paperQ: [
    [-10, 20, 20, 20, 19, 20],
    [0, -11, 20, 20, 20, 20],
    [0, 0, -13, 20, 20, 20],
    [0, 0, 0, -13, 20, 20],
    [0, 0, 0, 0, -12, 20],
    [0, 0, 0, 0, 0, -12],
  ],
  paperConstant: 10, // α(k − c)² = 10 · 1², from eq 7; the table omits it
  paperConstantSource: 'formula',
  paperSolution: { x: [0, 0, 1, 0, 0, 0], yQubo: -13, yOriginal: -3 },
  // x₁* and x₂* of p.5; the paper prints x₂* as [0, 0, −0, 1, −0, 0].
  paperOptima: [
    [0, 0, 1, 0, 0, 0],
    [0, 0, 0, 1, 0, 0],
  ],
};
