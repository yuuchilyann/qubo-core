/**
 * Python emitters.
 *
 * Two tiers, mirroring the two levels of abstraction Glover et al. (2019) work at:
 *
 *   **Tier 1 — "this one problem".** Carries Q as a literal and calls a sampler.
 *   The numbers come from the same derivation the page is displaying, so there
 *   is nothing to drift.
 *
 *   **Tier 2 — "the modelling function".** Ships `build_qubo()` and the original
 *   constrained model, and derives Q inside Python. This is what that tutorial
 *   is actually teaching, and it is the only artefact with a TS↔Python sync
 *   obligation — guarded by `npm run verify:python`.
 *
 * Every program credits the paper its case is traced to (`ref`, from
 * `references.ts`) and, where the QUBO follows or is compared with another
 * paper, names that one too. "The paper" appears in a program only while it
 * names a single paper, so the phrase cannot point at the wrong one.
 */

import type { CatalogCase, ConstrainedModel, FormulationSource, QuboModel, RefId } from '../types';
import { CONSTRAINED_LIMIT, solveConstrained } from '../constrained';
import { nativeForm, splitPenalty } from '../hardware/daConstraints';
import { toUpperTriangular } from '../qubo';
import { findReference } from '../references';
import { DA_FUNCTION } from './digitalAnnealer';
import { FUNCTION_MODULE } from './module';
import { findSampler, type SamplerId, type SamplerSpec } from './samplers';
import { pyRepr, toPythonModel } from './serialize';

export type NotebookCell = { source: string };

function num(v: number): string {
  return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(10)));
}

/**
 * Everything the emitters need that is not the model itself.
 *
 * Introduced so a model assembled at runtime can be emitted without inventing
 * a catalogue entry around it — which would mean fabricating a section number,
 * a page range and a published solution it does not have. The caller supplies
 * its own labels; this module has no opinion about who is asking or whose
 * claim an expected answer is.
 */
export type EmitContext = {
  /** First line of the docstring. */
  title: string;
  /** Attribution, when the model comes from a published source. */
  credit?: string | null;
  /** `null` when the model has no constraints and P is meaningless. */
  penalty?: number | null;
  /** What the program should print, and whose claim that is. */
  expectation?: Expectation;
};

export type Expectation =
  | { kind: 'answer'; label: string; x: number[]; yQubo: number; yOriginal: number }
  | { kind: 'none'; note: string };

/** A credit line for a paper: `Authors, "Title".` */
function creditFor(id: RefId): string {
  const r = findReference(id);
  return `${r.creditAuthors ?? r.authors.join(', ')}, "${r.shortTitle ?? r.title}".`;
}

function pageLabel(pages: [number, number]): string {
  const [a, b] = pages;
  return a === b ? `p.${a}` : `pp.${a}–${b}`;
}

/** One sentence on where the QUBO comes from, when that is a second paper. */
function formulationLine(f: FormulationSource | undefined): string | null {
  if (!f) return null;
  const r = findReference(f.ref);
  const at = [f.section, f.pages && pageLabel(f.pages)].filter(Boolean).join(', ');
  const where = at ? `${r.label}, ${at}` : r.label;
  switch (f.relation) {
    case 'follows':
      return `The QUBO follows ${where}.`;
    case 'agrees':
      return `The QUBO agrees term for term with ${where}.`;
    case 'differs':
      return `The QUBO is not the one in ${where}; another formulation is used.`;
    case 'unchecked':
      return `The QUBO was not compared with ${where}, whose formulation could not be read.`;
  }
}

/**
 * How a program refers to the case's own paper: "the paper" while that is the
 * only paper the program names, its label once a second one appears.
 */
function ownPaper(qcase: CatalogCase): string {
  return qcase.formulation ? findReference(qcase.ref).label : 'the paper';
}

/**
 * The context a catalogued case implies. Keeps the published output identical
 * for the worked examples.
 *
 * A mentioned case has no published answer, so its expectation is computed by
 * searching the original constrained model — and labelled as exactly that, so
 * the program never attributes to a paper a number that paper does not print.
 */
function contextFor(qcase: CatalogCase, model: QuboModel): EmitContext {
  const pages = pageLabel(qcase.pages);
  const penalty = qcase.penalty ? model.P : null;
  const formulation = formulationLine(qcase.formulation);

  if (qcase.source === 'mentioned') {
    const cited = qcase.mention === 'cited';
    const via = cited && qcase.citedWorks?.length
      ? `It is cited there through the work of ${qcase.citedWorks.map((id) => findReference(id).label).join('; ')}.`
      : null;
    return {
      title: `QUBO Model Explorer — ${qcase.id} (${cited ? 'cited' : 'named'} in ${qcase.section}, ${pages})`,
      credit: [
        `Problem ${cited ? 'cited' : 'named'} in ${creditFor(qcase.ref)}`,
        'No example of it is worked there; this instance is chosen here.',
        via,
        formulation,
      ]
        .filter(Boolean)
        .join('\n'),
      penalty,
      expectation: qcase.custom
        ? { kind: 'none', note: 'Custom input: there is no reference answer to compare against.' }
        : searchedExpectation(qcase, model),
    };
  }

  return {
    title: `QUBO Model Explorer — ${qcase.section} ${qcase.id} (${pages})`,
    credit: [creditFor(qcase.ref), formulation].filter(Boolean).join('\n'),
    penalty,
    expectation: qcase.custom
      ? {
          kind: 'none',
          note: `Custom input: this model no longer matches ${qcase.section} of ${ownPaper(qcase)},
so there is no published answer to compare against.`,
        }
      : {
          kind: 'answer',
          label: `per ${ownPaper(qcase)} (${qcase.section})`,
          x: qcase.paperSolution.x,
          yQubo: qcase.paperSolution.yQubo,
          yOriginal: qcase.paperSolution.yOriginal,
        },
  };
}

/** Expectation from exhaustive search of the original model; `x` covers decision variables only. */
function searchedExpectation(qcase: CatalogCase, model: QuboModel): Expectation {
  if (qcase.model.numVars > CONSTRAINED_LIMIT) {
    return { kind: 'none', note: 'Too many variables to compute a reference answer here.' };
  }
  const ref = solveConstrained(qcase.model);
  if (ref.best === null) {
    return { kind: 'none', note: 'The original model has no feasible assignment.' };
  }
  return {
    kind: 'answer',
    label: 'by exhaustive search of the original constrained model (not from any paper)',
    x: ref.argmins[0],
    yQubo: ref.best - model.constant,
    yOriginal: ref.best,
  };
}

function header(ctx: EmitContext, extra = ''): string {
  const penaltyLine =
    ctx.penalty === null || ctx.penalty === undefined
      ? 'This model needs no penalty scalar.'
      : `Penalty scalar P = ${num(ctx.penalty)}.`;
  const body = [ctx.credit, penaltyLine].filter(Boolean).join('\n');
  return `"""${ctx.title}

${body}${extra ? `\n${extra}` : ''}
"""`;
}

/** `{(i, j): c, …}` wrapped at a readable width. */
function quboDictLiteral(model: QuboModel): string {
  return upperDictLiteral(toUpperTriangular(model.Q));
}

function upperDictLiteral(upper: number[][]): string {
  const entries: string[] = [];
  for (let i = 0; i < upper.length; i++) {
    for (let j = i; j < upper.length; j++) {
      if (upper[i][j] !== 0) entries.push(`(${i}, ${j}): ${num(upper[i][j])}`);
    }
  }
  const lines: string[] = [];
  let line = '';
  for (const e of entries) {
    const next = line ? `${line} ${e},` : `    ${e},`;
    if (next.length > 88) {
      lines.push(line);
      line = `    ${e},`;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return entries.length ? `{\n${lines.join('\n')}\n}` : '{}';
}

const PRINT_RESULT = `print("x          =", x)
print("x^T Q x    =", y_qubo)
print("original y =", y_original)`;

const SOLVE_AND_REPORT = (samplerId: SamplerId) => {
  const s = findSampler(samplerId);
  if (s.family === 'standalone') {
    return `# The Digital Annealer's ALGORITHM, run here on your own machine. It is a
# heuristic: it reports the best assignment it found, not a proof of optimality.
x = digital_annealer(Q, N, SENSE, ${s.sampleArgs})
y_qubo = sum(c for (i, j), c in Q.items() if x[i] and x[j])
y_original = y_qubo + OFFSET

${PRINT_RESULT}`;
  }
  if (s.family === 'amplify') {
    return `# Amplify MINIMISES, so a maximisation is submitted negated.
g = VariableGenerator()
q = g.array("Binary", N)
s = 1 if SENSE == "min" else -1
f = sum(s * c * (q[i] if i == j else q[i] * q[j]) for (i, j), c in Q.items())
model = Model(f)

${amplifyClient([])}

result = solve(model, client)
x = [int(v) for v in q.evaluate(result.best.values)]
y_qubo = sum(c for (i, j), c in Q.items() if x[i] and x[j])
y_original = y_qubo + OFFSET

${PRINT_RESULT}`;
  }
  if (s.family === 'qbpp') {
    return `# QUBO++ (Nakano laboratory, Hiroshima University; https://qubo-plus.github.io/),
# through pyqbpp, tested with pyqbpp 2026.11.20. Linux only: on Windows, run this
# in WSL2. Without a licence key QUBO++ runs unlicensed, up to 100 variables, and
# needs no network; \`qbpp-license\` shows the status and manages keys.
if N > qbpp.max_var_count():
    raise SystemExit(f"{N} variables exceed this QUBO++ licence's limit of "
                     f"{qbpp.max_var_count()}; run qbpp-license to see its status.")

# QUBO++ MINIMISES, so a maximisation is submitted negated. Its default build
# takes integer coefficients only, and every coefficient here is one.
s = 1 if SENSE == "min" else -1
if any(c != int(c) for c in Q.values()):
    raise SystemExit("QUBO++'s default build needs integer coefficients; scale Q first.")
q = qbpp.var("q", shape=N)
f = qbpp.simplify_as_binary(
    sum(int(s * c) * (q[i] if i == j else q[i] * q[j]) for (i, j), c in Q.items())
)

# ABS3 is a heuristic: it returns the best assignment found within time_limit,
# not a proof of optimality. It uses the GPU when it finds one and the CPU
# otherwise; ${s.construct.replace('(f)', '(f, 0)')} forces the CPU. target_energy=<value> would
# stop the search as soon as that energy is reached; it is left out on purpose,
# because handing the solver the expected answer would prove nothing.
solver = ${s.construct}
sol = solver.search(${s.sampleArgs})

# A variable whose every coefficient is zero drops out of f and so is not in the
# solution; any value is then optimal, so it is read as 0.
x = [int(sol(q[i])) if sol.has(q[i]) else 0 for i in range(N)]
y_qubo = sum(c for (i, j), c in Q.items() if x[i] and x[j])
y_original = y_qubo + OFFSET

print("ABS3 ran on", sol.info.get("mode"))  # "GPU" or "CPU"
${PRINT_RESULT}`;
  }
  return `# dimod always MINIMISES, so a maximisation is submitted negated and the
# reported energy is flipped back.
qubo = Q if SENSE == "min" else {k: -v for k, v in Q.items()}
bqm = dimod.BinaryQuadraticModel.from_qubo(qubo)

sampler = ${s.construct}
sampleset = sampler.sample(bqm${s.sampleArgs ? `, ${s.sampleArgs}` : ''})

best = sampleset.first
x = [int(best.sample[i]) for i in range(N)]
y_qubo = best.energy if SENSE == "min" else -best.energy
y_original = y_qubo + OFFSET

${PRINT_RESULT}`;
};

/**
 * Fujitsu's DA4 client, configured. The attribute names are the ones Amplify
 * documents for `FujitsuDA4Client`; `flags` turns on the structure the model
 * actually has.
 */
function amplifyClient(flags: string[]): string {
  return [
    '# Needs a Fujitsu Digital Annealer token (see the install step above).',
    'client = FujitsuDA4Client()',
    'client.token = os.environ.get("FUJITSU_DA_TOKEN", "")',
    'client.parameters.time_limit_sec = timedelta(seconds=10)',
    ...flags.map((f) => `client.${f} = True`),
  ].join('\n');
}

/** The solver function a standalone program carries, if any. */
function solverDefinition(s: SamplerSpec): string[] {
  return s.family === 'standalone' ? ['', '', DA_FUNCTION.trimEnd(), ''] : [];
}

/**
 * The expected output block.
 *
 * Once the reader has edited the input data, `paperSolution` describes a
 * different problem, so quoting it would be actively misleading — the emitted
 * script says so instead of printing numbers that will not appear.
 */
function expectation(e: Expectation | undefined): string {
  if (!e) return '# No expected answer was supplied.';
  if (e.kind === 'none') {
    return e.note
      .split('\n')
      .map((l) => `# ${l}`)
      .join('\n');
  }
  return `# Expected, ${e.label}:
#   x          = [${e.x.join(', ')}]
#   x^T Q x    = ${e.yQubo}
#   original y = ${e.yOriginal}`;
}

/** Tier 1 for a catalogued case. */
export function emitTier1(qcase: CatalogCase, model: QuboModel, samplerId: SamplerId): string {
  return emitTier1For(contextFor(qcase, model), model, samplerId);
}

/** Tier 1 — Q as a literal. */
export function emitTier1For(
  ctx: EmitContext,
  model: QuboModel,
  samplerId: SamplerId,
): string {
  const s = findSampler(samplerId);
  return [
    header(ctx),
    s.imports.join('\n'),
    ...solverDefinition(s),
    '',
    `N = ${model.n}`,
    `SENSE = "${model.sense}"`,
    `OFFSET = ${num(model.constant)}  # additive constant dropped during the recast`,
    '',
    '# Upper-triangular QUBO coefficients: {(i, j): coefficient}',
    `Q = ${quboDictLiteral(model)}`,
    '',
    SOLVE_AND_REPORT(samplerId),
    '',
    expectation(ctx.expectation),
    '',
  ].join('\n');
}

/**
 * Serialise the ORIGINAL constrained model as a Python dict literal.
 *
 * Rendered from the same `toPythonModel()` object the cross-verification script
 * feeds to Python, so the bytes the user copies are the bytes that were checked.
 */
export function emitModelLiteral(model: ConstrainedModel): string {
  return `MODEL = ${pyRepr(toPythonModel(model))}`;
}

/** Tier 2 for a catalogued case. */
export function emitTier2(qcase: CatalogCase, model: QuboModel, samplerId: SamplerId): string {
  return emitTier2For(contextFor(qcase, model), qcase.model, model, samplerId, {
    modelComment:
      qcase.source === 'worked'
        ? `# ── the original constrained model, exactly as ${ownPaper(qcase)} states it ──`
        : '# ── the original constrained model (instance chosen here, not worked in any paper) ──',
    // "The tutorial" is Glover et al.; a case traced to another paper says whose recipe derives Q.
    derivedNote:
      qcase.ref === 'glover2019'
        ? undefined
        : `Q is DERIVED here rather than pasted in, so the same code handles any
model of this shape, using the general recipe of Glover et al. (2019).`,
  });
}

/** Tier 2 — derive Q inside Python from the original constrained model. */
export function emitTier2For(
  ctx: EmitContext,
  constrained: ConstrainedModel,
  model: QuboModel,
  samplerId: SamplerId,
  options: { modelComment?: string; derivedNote?: string } = {},
): string {
  const s = findSampler(samplerId);
  if (s.family === 'amplify') return emitAmplifyNativeFor(ctx, constrained, model, options);
  return [
    header(
      ctx,
      options.derivedNote ??
        'Q is DERIVED here rather than pasted in, so the same code handles any\nmodel of this shape — which is what the tutorial is really teaching.',
    ),
    s.imports.join('\n'),
    ...solverDefinition(s),
    '',
    '',
    FUNCTION_MODULE.trimEnd(),
    '',
    '',
    options.modelComment ?? '# ── the original constrained model, before any QUBO recasting ──',
    emitModelLiteral(constrained),
    '',
    `Q_sym, OFFSET, N = build_qubo(MODEL, P=${num(model.P)})`,
    `SENSE = MODEL["sense"]`,
    'Q = to_qubo_dict(Q_sym)',
    '',
    SOLVE_AND_REPORT(samplerId),
    '',
    expectation(ctx.expectation),
    '',
  ].join('\n');
}

const NATIVE_NOTE = `The constraints are DECLARED to the Digital Annealer instead of being folded
into Q: one-hot groups and linear inequalities go to Fujitsu's native
interfaces (so no slack bits are needed), and P only weights what remains a
penalty. Needs Fixstars Amplify and a Fujitsu Digital Annealer token.`;

/**
 * Tier 2 for Fujitsu through Amplify: the original model's constraints declared
 * natively rather than penalised into one Q.
 *
 * Built from `splitPenalty` and `nativeForm`, so the objective is the same
 * derivation the page shows with P set to 0, slack bits dropped (an inequality
 * declared as such needs none). Auxiliary variables from a higher-order
 * reduction stay, with their Rosenberg penalty weighted by P.
 */
export function emitAmplifyNativeFor(
  ctx: EmitContext,
  constrained: ConstrainedModel,
  model: QuboModel,
  options: { modelComment?: string } = {},
): string {
  const s = findSampler('amplify-da4');
  const split = splitPenalty(constrained);
  const native = nativeForm(constrained);
  const keep = split.varMeta.flatMap((m, i) => (m.kind === 'slack' ? [] : [i]));
  const costUpper = toUpperTriangular(split.cost.Q);
  split.varMeta.forEach((m, i) => {
    if (m.kind !== 'slack') return;
    if (costUpper[i].some((v) => v !== 0) || costUpper.some((row) => row[i] !== 0)) {
      throw new Error('emitAmplifyNativeFor: the objective touches a slack bit');
    }
  });
  const cost = keep.map((i) => keep.map((j) => costUpper[i][j]));
  // Without constraints the derivation has no slack bits, so its variables are
  // exactly `keep`, in order: decision variables, then auxiliaries.
  const auxPenalty = splitPenalty({ ...constrained, constraints: [] }).penalty;
  if (auxPenalty.Q.length !== keep.length) {
    throw new Error('emitAmplifyNativeFor: auxiliary variables do not line up');
  }

  const flags = ['set_penalty_binary_polynomial'];
  if (native.constraints.some((c) => c.kind === 'inequality')) flags.push('set_inequalities');
  if (native.oneHot.kind === 'oneWay') flags.push('set_one_way_one_hot_groups');
  if (native.oneHot.kind === 'twoWay') flags.push('set_two_way_one_hot_groups');

  const rows = native.constraints.map((c) => {
    const k = constrained.constraints[c.index];
    const terms = c.support.map((j) => `(${j}, ${num(k.coeffs[j])})`).join(', ');
    const label = JSON.stringify(k.label ?? `constraint ${c.index + 1}`);
    const kind = c.kind === 'oneHot' ? 'one_hot' : 'linear';
    return `    {"label": ${label}, "kind": "${kind}", "terms": [${terms}], "rel": "${k.rel}", "rhs": ${num(k.rhs)}},`;
  });

  const expected =
    ctx.expectation?.kind === 'answer'
      ? `# Expected, ${ctx.expectation.label}:\n#   original y = ${ctx.expectation.yOriginal}\n#   feasible   = True`
      : expectation(ctx.expectation);

  return [
    header(ctx, NATIVE_NOTE),
    ['import functools', ...s.imports].join('\n'),
    'from amplify import Poly, equal_to, greater_equal, less_equal, one_hot',
    '',
    options.modelComment ?? '# ── the original constrained model, declared rather than penalised ──',
    `N = ${keep.length}  # decision variables${keep.length > constrained.numVars ? ' and auxiliaries' : ''}; no slack bits`,
    `P = ${num(model.P)}  # weight of whatever remains a penalty`,
    `SIGN = ${constrained.sense === 'min' ? 1 : -1}  # COST is minimised; for a max problem it is the negated objective`,
    `COST_CONSTANT = ${num(split.cost.constant)}`,
    '',
    '# The objective to MINIMISE, upper-triangular: {(i, j): coefficient}',
    `COST = ${upperDictLiteral(cost)}`,
    '',
    '# Ties each auxiliary variable to the product it replaces (Rosenberg, §7).',
    `AUX_PENALTY = ${upperDictLiteral(toUpperTriangular(auxPenalty.Q))}`,
    '',
    '# Each constraint of the original model: sum(a * x[j]) rel rhs.',
    rows.length ? `CONSTRAINTS = [\n${rows.join('\n')}\n]` : 'CONSTRAINTS = []',
    '',
    'g = VariableGenerator()',
    'q = g.array("Binary", N)',
    '',
    '',
    'def poly(d):',
    '    # Start from Poly() so a zero objective is still a polynomial, not the int 0.',
    '    return sum((c * (q[i] if i == j else q[i] * q[j]) for (i, j), c in d.items()), Poly())',
    '',
    '',
    'def declare(c):',
    '    lhs = sum(a * q[j] for j, a in c["terms"])',
    '    if c["kind"] == "one_hot":',
    '        con = one_hot(lhs, label=c["label"])',
    '    elif c["rel"] == "=":',
    '        con = equal_to(lhs, c["rhs"], label=c["label"])',
    '    elif c["rel"] == "<=":',
    '        con = less_equal(lhs, c["rhs"], label=c["label"])',
    '    else:',
    '        con = greater_equal(lhs, c["rhs"], label=c["label"])',
    '    con.weight = P  # used only where the constraint ends up as a penalty',
    '    return con',
    '',
    '',
    'def holds(c):',
    '    v = sum(a * x[j] for j, a in c["terms"])',
    '    return v == c["rhs"] if c["rel"] == "=" else v <= c["rhs"] if c["rel"] == "<=" else v >= c["rhs"]',
    '',
    '',
    'objective = poly(COST) + P * poly(AUX_PENALTY)',
    'if CONSTRAINTS:',
    '    model = objective + functools.reduce(lambda a, b: a + b, map(declare, CONSTRAINTS))',
    'else:',
    '    model = Model(objective)',
    '',
    amplifyClient(flags),
    '',
    'result = solve(model, client)',
    'x = [int(v) for v in q.evaluate(result.best.values)]',
    'y_original = SIGN * (COST_CONSTANT + sum(c for (i, j), c in COST.items() if x[i] and x[j]))',
    'feasible = all(holds(c) for c in CONSTRAINTS)',
    '',
    'print("x          =", x)',
    'print("original y =", y_original)',
    'print("feasible   =", feasible)',
    '',
    expected,
    '',
  ].join('\n');
}

/** Heads the install cell of a sampler whose package runs on Linux only. */
const LINUX_ONLY_NOTE = `# pyqbpp runs on Linux only (x86_64 or arm64, glibc 2.28 or later): Google Colab
# is Linux; on Windows, run the notebook inside WSL2. The first import downloads
# QUBO++'s native libraries (about 560 MB) into ~/.cache/pyqbpp.`;

/** Notebook form: install, then the script, split so cells can be re-run. */
export function buildNotebook(
  qcase: CatalogCase,
  model: QuboModel,
  samplerId: SamplerId,
  tier: 1 | 2,
  installPackages: string[],
): NotebookCell[] {
  const s = findSampler(samplerId);
  const ctx = contextFor(qcase, model);
  const cells: NotebookCell[] = [];
  const pkgs = [...new Set(installPackages)];
  // Colab needs the `!` prefix; the shell block above the script does not.
  if (pkgs.length) {
    const install = `!pip install ${pkgs.join(' ')}`;
    cells.push({ source: s.platform === 'linux' ? `${LINUX_ONLY_NOTE}\n${install}` : install });
  }

  if (s.needsToken) {
    cells.push({
      source:
        s.family === 'amplify'
          ? `# This client needs a Fujitsu Digital Annealer token. In Colab, set it as an
# environment variable before running the cells below.
import os
os.environ["FUJITSU_DA_TOKEN"] = "paste your token here"`
          : `# This sampler needs a D-Wave Leap account. In Colab, set the token as an
# environment variable before running the cells below.
import os
os.environ["DWAVE_API_TOKEN"] = "paste your token here"`,
    });
  }

  if (tier === 2 && s.family === 'amplify') {
    cells.push({ source: emitTier2(qcase, model, samplerId) });
    return cells;
  }

  if (tier === 1) {
    cells.push({
      source: [
        header(ctx),
        s.imports.join('\n'),
        ...solverDefinition(s),
        '',
        `N = ${model.n}`,
        `SENSE = "${model.sense}"`,
        `OFFSET = ${num(model.constant)}`,
        '',
        `Q = ${quboDictLiteral(model)}`,
      ].join('\n'),
    });
  } else {
    cells.push({
      source: [s.imports.join('\n'), ...solverDefinition(s), '', FUNCTION_MODULE.trimEnd()].join('\n'),
    });
    cells.push({
      source: [
        emitModelLiteral(qcase.model),
        '',
        `Q_sym, OFFSET, N = build_qubo(MODEL, P=${num(model.P)})`,
        `SENSE = MODEL["sense"]`,
        'Q = to_qubo_dict(Q_sym)',
      ].join('\n'),
    });
  }

  cells.push({ source: [SOLVE_AND_REPORT(samplerId), '', expectation(ctx.expectation)].join('\n') });
  return cells;
}

/** Serialise cells into a minimal but valid `.ipynb`. */
export function buildIpynb(cells: NotebookCell[]): string {
  return JSON.stringify(
    {
      cells: cells.map((c) => ({
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        // Jupyter stores sources as a line array with trailing newlines.
        source: c.source.split('\n').map((l, i, a) => (i === a.length - 1 ? l : `${l}\n`)),
      })),
      metadata: {
        kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
        language_info: { name: 'python', version: '3' },
      },
      nbformat: 4,
      nbformat_minor: 5,
    },
    null,
    1,
  );
}
