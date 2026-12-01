/**
 * Domain types for the QUBO Model Explorer.
 *
 * Design rule that governs this whole file: **the Q matrix is never authored by
 * hand**. Every case declares its ORIGINAL constrained model plus the penalty
 * rules its source paper applies to it; `derive.ts` computes Q from that. Where
 * that paper prints a Q matrix, it is stored separately (`paperQ`) purely so
 * the app can diff the two and prove the derivation reproduces the publication.
 *
 * "The paper" below always means a case's own source, the one its `ref` names
 * (see `references.ts`). The penalty recipes and the vocabulary (§5, the p.10
 * table, Transformation #1/#2) are those of Glover, Kochenberger & Du (2019),
 * `ref: 'glover2019'`, whichever paper a case comes from.
 */

/** Objective direction. Penalties are ADDED when minimising, SUBTRACTED when maximising. */
export type Sense = 'min' | 'max';

/** Constraint relation as written in the case's source paper. */
export type Relation = '<=' | '=' | '>=';

/**
 * How a given constraint is turned into a quadratic penalty. Section and page
 * numbers here are Glover, Kochenberger & Du (2019).
 *
 * - `transform1`   — the general recipe of §5: `P(a·x − b)²`. Requires an equality,
 *                    so inequalities must first be closed with a slack variable.
 * - `transform2`   — §5's special case for `Σ_{j∈S} x_j ≤ 1` → `P Σ_{i<j∈S} x_i x_j`.
 *                    Covers rows 1 and 5 of the p.10 table.
 * - `atLeastOne`   — row 2 of the p.10 table: `x_i + x_j ≥ 1` → `P(1 − x_i − x_j + x_i x_j)`.
 * - `exactlyOne2`  — row 3: `x_i + x_j = 1` → `P(1 − x_i − x_j + 2 x_i x_j)`.
 * - `implication`  — row 4: `x_i ≤ x_j` → `P(x_i − x_i x_j)`.
 * - `equal2`       — row 6: `x_i = x_j` → `P(x_i + x_j − 2 x_i x_j)`.
 */
export type PenaltyMethod =
  | 'transform1'
  | 'transform2'
  | 'atLeastOne'
  | 'exactlyOne2'
  | 'implication'
  | 'equal2';

/** A linear constraint `Σ coeffs[j]·x_j  rel  rhs` over the CURRENT variable list. */
export type Constraint = {
  coeffs: number[];
  rel: Relation;
  rhs: number;
  /** Which penalty recipe is applied to this row (the source paper's, where it states one). */
  method: PenaltyMethod;
  /** Human label used in the formulation trace, e.g. `node 1: exactly one colour`. */
  label?: string;
  /**
   * For an inequality closed by a slack variable: the upper bound chosen for
   * the slack activity — by the source paper, for its worked examples. Glover
   * et al. (2019) pick these by inspection ("... estimating a reasonable value
   * for how large the slack activity could be", p.25), so they are data, not
   * something we may silently derive.
   */
  slackBound?: number;
};

/** One literal of a clause: variable index plus polarity. */
export type Literal = { v: number; negated: boolean };

/**
 * A disjunction of literals, `(l₁ ∨ l₂ ∨ …)`. §4.3's clauses have two; longer
 * ones make the penalty a polynomial of higher degree, which `derive()` brings
 * back to quadratic with Rosenberg's reduction (§7 point 4).
 */
export type Clause = Literal[];

/** Per-variable metadata — drives axis labels and the domain views. */
export type VarMeta = {
  /** Display name, e.g. `x₁` or `x₁₁`. */
  name: string;
  /**
   * `slack` closes an inequality (§5); `aux` stands for a product of two
   * variables, introduced by the higher-order reduction (§7 point 4).
   */
  kind: 'decision' | 'slack' | 'aux';
  /** Original double-subscript label before the source paper's renumbering, if any. */
  origin?: string;
  /** Domain coordinates, consumed by the domain views. */
  node?: number;
  color?: number;
  facility?: number;
  location?: number;
  /** For a slack bit: which constraint it belongs to, and its power-of-two weight. */
  slackOf?: number;
  weight?: number;
  /** For an aux variable: the two variable indices whose product it replaces. */
  auxOf?: [number, number];
};

/** An undirected graph, shared by Max-Cut / MVC / Graph Colouring. */
export type Graph = {
  nodes: number[];
  edges: [number, number][];
  /** Optional vertex weights (weighted vertex cover, §4.1 Remark). */
  weights?: number[];
};

/**
 * The original, human-readable model — exactly as the case's source paper
 * states it (or, for an instance chosen here, as the problem is defined there)
 * before any QUBO recasting.
 */
export type ConstrainedModel = {
  sense: Sense;
  /** Number of ORIGINAL decision variables (before slack bits are appended). */
  numVars: number;
  varMeta: VarMeta[];
  /** Linear objective coefficients, length `numVars`. */
  linear: number[];
  /**
   * Quadratic objective terms `coef · x_i x_j` with `i < j`, stated ONCE
   * (the builder performs the symmetric split).
   */
  quadratic: { i: number; j: number; coef: number }[];
  constraints: Constraint[];
  /**
   * Satisfiability models: the objective is the number of UNSATISFIED clauses,
   * each counted with weight 1 whatever the penalty scalar.
   */
  clauses?: Clause[];
  /** Max-Cut only: the objective is generated from the edge list. */
  cutEdges?: [number, number][];
};

/** Where a number in Q came from — powers the heatmap's provenance tooltip. */
export type Contribution = {
  /** `objective` | `constraint:<k>` | `clause:<k>` | `edge:<k>` */
  source: string;
  /** Human-readable explanation, already localised at render time. */
  detail: string;
  amount: number;
};

/** The derived QUBO instance. */
export type QuboModel = {
  /** Total variable count including slack bits. */
  n: number;
  varMeta: VarMeta[];
  sense: Sense;
  /** Symmetric Q. Off-diagonal entries may be halves (see §4.3). */
  Q: number[][];
  /**
   * The additive constant dropped from the QUBO. Recovering the ORIGINAL
   * objective value requires adding it back: `y_original = xᵀQx + constant`.
   */
  constant: number;
  /** Provenance per cell, keyed `"i,j"`. */
  provenance: Map<string, Contribution[]>;
  /** Penalty scalar actually used. */
  P: number;
};

/** Result of solving a QUBO. */
export type SampleSet = {
  /** Best assignments found, ascending in objective for `min`, descending for `max`. */
  best: { x: number[]; energy: number }[];
  /** How many distinct assignments attain the best value (degeneracy). */
  degeneracy: number;
  /** `exact` means every assignment was enumerated; `heuristic` means best-found only. */
  quality: 'exact' | 'heuristic';
  /** Energy histogram for the landscape view. */
  histogram: { min: number; max: number; bins: number[] };
  /** Feasible/infeasible split (only meaningful when the case has constraints). */
  feasibleCount?: number;
  evaluated: number;
  elapsedMs: number;
};

/** Which pedagogical group a case belongs to (mirrors the arc of Glover et al. 2019, §3–§5). */
export type CaseGroup = 'natural' | 'knownPenalty' | 'general';

// ── provenance ────────────────────────────────────────────────────────────

/**
 * Identifier of a paper in `REFERENCES` (`references.ts`): first author and
 * year, camel-cased.
 *
 * A closed union on purpose: a case that cites a paper missing from the table
 * is a compile error, not a dangling string. Adding a paper means adding it here
 * and to `REFERENCES` together.
 */
export type RefId =
  | 'glover2019'
  | 'kochenbergerGlover2006'
  | 'lucas2014'
  | 'pakin2017'
  | 'neukart2017'
  | 'mniszewski2016'
  | 'ushijimaMwesigwa2017'
  | 'mniszewski2018'
  | 'negre2019'
  | 'chapuis2018'
  | 'lewis2005'
  | 'feld2018'
  | 'clark2019'
  | 'ohzeki2018'
  | 'elsokkary2017'
  | 'kalra2018'
  | 'kochenbergerMa2019'
  | 'calude2017'
  | 'calude2020';

/**
 * A published source a case can be traced to.
 *
 * Every field is a recorded fact, never a guess: one that has not been checked
 * against the paper itself, or against the bibliography of a paper that cites
 * it, is left out (`undefined`), and `peerReviewed` is `null` when that has not
 * been established. In particular no DOI is ever filled in from memory.
 */
export type Reference = {
  id: RefId;
  /** Every author, as the paper (or the citing bibliography) prints them. */
  authors: string[];
  /**
   * Short form for running text, generated code and badges, e.g.
   * `Glover et al. (2019)`. Unique across the table.
   */
  label: string;
  year: number;
  title: string;
  /**
   * The title to quote in a credit line, when it differs from `title` — e.g. the
   * shorter title of an arXiv listing. Kept so existing output stays as it was.
   */
  shortTitle?: string;
  /**
   * Authors as a credit line names them, when the paper is credited in
   * generated code, e.g. `Glover, Kochenberger & Du`.
   */
  creditAuthors?: string;
  /** Journal, proceedings or report series, with volume and pages where recorded. */
  venue?: string;
  /** Publisher DOI, without the `https://doi.org/` prefix. */
  doi?: string;
  /** arXiv identifier, e.g. `1811.11538`, without a version suffix. */
  arxiv?: string;
  /** Where the version cited here can be read. */
  url?: string;
  /** The terms the text is available under, where recorded. Cases cite and re-derive; they never copy text. */
  licence?: string;
  /** `true` journal or refereed proceedings; `false` preprint, white paper or report; `null` not established. */
  peerReviewed: boolean | null;
  /**
   * The exact version that section and page numbers in this library refer to,
   * when it matters (page numbers differ between preprint and journal).
   */
  edition?: string;
  /** Where the facts above were taken from, and anything else a reader should know. */
  note?: string;
};

/** How a case's formulation relates to the paper it is compared with. */
export type FormulationRelation =
  /** The case uses that paper's QUBO (objective, penalty and, where given, the weight rule). */
  | 'follows'
  /** Built independently here, then checked to coincide with that paper's QUBO term for term. */
  | 'agrees'
  /** That paper uses another formulation of the problem; the case deliberately does not follow it. */
  | 'differs'
  /** That paper's formulation could not be read, so no comparison was made. */
  | 'unchecked';

/**
 * Whose formulation a case follows, or is compared with — recorded only when
 * that is a different paper from the one the case is traced to (`ref`).
 *
 * Kept apart from `ref` because the two answer different questions: `ref` says
 * where the PROBLEM appears (Glover et al. cite traffic-flow optimisation on
 * p.32); `formulation` says where the QUBO comes from (Neukart et al.'s).
 */
export type FormulationSource = {
  ref: RefId;
  relation: FormulationRelation;
  /** Section of that paper, where recorded. */
  section?: string;
  /** Inclusive page range in that paper, where recorded. */
  pages?: [number, number];
  /** One or two sentences, in English, on what matches or differs. */
  note: string;
};

/**
 * How a paper prints a Q matrix.
 *
 * - `symmetric`       — the full symmetric matrix: a term `c·xᵢxⱼ` (i ≠ j) puts
 *                       `c/2` in both `Q[i][j]` and `Q[j][i]`. What `derive()`
 *                       produces, and what Glover et al. (2019) print.
 * - `upperTriangular` — `Q[i][j]` with `i < j` holds the whole coefficient `c`,
 *                       and every cell below the diagonal is blank or 0 (stored
 *                       as 0). The diagonal is the same in both layouts.
 */
export type PaperQLayout = 'symmetric' | 'upperTriangular';

/** Fields every catalogued case carries, whatever its relationship to its source paper. */
type CaseCommon = {
  id: string;
  /**
   * The paper this case is traced to: the one `section` and `pages` point into,
   * and the one "the paper" means everywhere else on this case. For a worked
   * example it is the paper that works it, and whose `paperQ` is diffed; for a
   * mentioned case, the paper that names it.
   *
   * Required, so a new case cannot silently inherit Glover et al. (2019).
   */
  ref: RefId;
  /**
   * e.g. `§5.2` — shown in the source badge. For a worked example this is where
   * `ref` works it; for a mentioned one, where `ref` names it.
   */
  section: string;
  /** Inclusive page range in `ref`, in the version its `Reference.edition` names, e.g. `[21, 24]`. */
  pages: [number, number];
  /**
   * When the QUBO follows, or is compared with, a paper other than `ref`. Absent
   * when the case follows `ref` itself (every Glover worked example) or a
   * textbook form with no single paper to compare with.
   */
  formulation?: FormulationSource;
  /**
   * Other works `ref` credits for this problem — the studies a `cited` case is
   * cited through, or works `ref` names elsewhere in connection with it.
   * Provenance only; nothing here is checked against them.
   */
  citedWorks?: RefId[];
  group: CaseGroup;
  /**
   * The reference penalty plus the slider range we expose. For a worked example
   * `paperValue` is the choice of the paper that works it; for a mentioned case
   * that paper made no choice, so it is ours (or the `formulation` paper's rule)
   * and the case file must say why.
   */
  penalty: { paperValue: number; min: number; max: number; step: number } | null;
  model: ConstrainedModel;
  /** Optional graph payload for the domain view / custom editor. */
  graph?: Graph;
  /** Whether the first release ships a custom-input editor for this case. */
  editable: boolean;
  /**
   * Set once a reader edits the input data. The case then describes a different
   * problem, so nothing may claim agreement with any reference — see `applyEdit`
   * in `cases/mutate.ts`.
   */
  custom?: boolean;
};

/**
 * A case its paper (`ref`) works numerically: it prints Q, the constant and the
 * answer.
 *
 * Glover et al.'s eleven are in `ALL_CASES`; worked examples from any other
 * paper go in `OTHER_WORKED_CASES`. Both are diffed against `paperQ` the same
 * way. The name predates `ExtendedCase` and is kept because consumers iterate
 * `ALL_CASES` and read `paperQ` straight off each element.
 */
export type QuboCase = CaseCommon & {
  source: 'worked';
  /**
   * The Q matrix exactly as printed in `ref`, in the layout `paperQLayout`
   * names — used ONLY for the reconciliation diff. It is never retyped into
   * another layout and never adjusted to match: the harness converts the
   * DERIVED Q into the paper's layout instead (`toPaperLayout`), and checks
   * that the stored matrix has the shape that layout implies.
   */
  paperQ: number[][];
  /**
   * How `ref` lays Q out. Absent means `'symmetric'`: the full symmetric form
   * `derive()` produces, and the one Glover et al. (2019) print (their §1).
   */
  paperQLayout?: PaperQLayout;
  /**
   * The additive constant dropped from Q (0 when there is none). Normally the
   * number `ref` states; see `paperConstantSource`.
   */
  paperConstant: number;
  /**
   * Whose number `paperConstant` is: `'printed'` (the default) when `ref`
   * states it, `'formula'` when `ref` only gives the formula it follows from
   * and prints Q without it — e.g. a table that drops `αk²` without saying
   * so. Either way the derived constant must equal it; the flag records only
   * that the value was evaluated here from the paper's formula.
   */
  paperConstantSource?: 'printed' | 'formula';
  /**
   * Every optimal assignment `ref` lists, when it lists them all, or a
   * one-element list when it states the optimum is unique. The harness then
   * requires the set of QUBO optima, and the set of optima of the original
   * constrained model, to be exactly this set; `paperSolution.x` must be one
   * of them. Absent when the paper says nothing about how many optima exist.
   */
  paperOptima?: number[][];
  /**
   * The solution `ref` reports.
   *
   * Both values are recorded because Glover et al. consistently quote them as a
   * pair — e.g. §5.4: "Solving QUBO gives y = −982 … we get the original
   * objective function value of 1200 − 982 = 218". The invariant
   * `yOriginal = yQubo + constant` therefore holds for every case and is
   * asserted by the reconciliation harness.
   */
  paperSolution: { x: number[]; yQubo: number; yOriginal: number };
};

/**
 * A problem its paper (`ref`) names but never works: no instance, no Q, no
 * answer.
 *
 * The instance is ours, so there is nothing published to diff against and the
 * case must not pretend otherwise — it deliberately has no `paperQ`. What
 * replaces it is a reference that does not run through `derive()` at all:
 * exhaustive search over the ORIGINAL constrained model (`solveConstrained`),
 * which the QUBO optimum has to reproduce. Inventing a `paperQ` from our own
 * output instead would make the check compare `derive()` with itself.
 */
export type ExtendedCase = CaseCommon & {
  source: 'mentioned';
  /**
   * How `ref` mentions the problem. `listed` (the default): it names it as one
   * QUBO covers — for Glover et al. (2019), the §1 list. `cited`: it appears only
   * as the subject of someone else's work `ref` cites (for Glover et al., §6) —
   * a weaker claim, and the page should say which it is. Those works are in
   * `citedWorks`.
   */
  mention?: 'listed' | 'cited';
  /**
   * An optimum `ref` implies without printing it, when one exists — e.g. a
   * value that follows by a theorem from one of its worked examples. Asserted
   * against the constrained search, so it ties the instance back to a number
   * the paper does print.
   */
  anchor?: {
    yOriginal: number;
    /** How the value follows, in English — quoted by the harness and the emitted code. */
    via: string;
  };
};

/** Anything in the catalogue: a worked example or a mentioned extension. */
export type CatalogCase = QuboCase | ExtendedCase;

/** Guard rails for browser-side solving (see the scale meter). */
export const EXACT_LIMIT = 24;
export const EXACT_COMFORT = 20;
export const HARD_LIMIT = 26;
export const HISTOGRAM_BINS = 64;
