/**
 * Reconciliation harness — the project's truth source.
 *
 * "The paper" below is always a case's own source, the one its `ref` names.
 * For every worked case — Glover et al.'s eleven and any in
 * `OTHER_WORKED_CASES` — it asserts that the GENERAL derivation engine
 * reproduces what that paper printed:
 *
 *   0. where the paper prints Q in another layout than the symmetric one
 *      (`paperQLayout`), the stored `paperQ` has that layout's shape
 *   1. `derive(case).Q`, rewritten in the paper's layout, equals `case.paperQ`
 *      cell for cell
 *   2. the additive constant equals `case.paperConstant` (printed by the
 *      paper, or evaluated from its formula: `paperConstantSource`)
 *   3. exhaustive search finds `case.paperSolution.yQubo`
 *   4. the paper's own reported assignment attains that value
 *   5. `yOriginal = yQubo + constant` holds
 *   6. the paper's assignment satisfies every ORIGINAL constraint
 *   7. exhaustive search of the ORIGINAL model, without any QUBO, finds the
 *      paper's original objective value
 *   8. where the paper lists every optimum (`paperOptima`), the QUBO optima and
 *      the constrained optima are each exactly that set
 *
 * A match proves the recipe, not the transcription: the same `derive()` runs for
 * every worked case, so it cannot be right for that many different reasons.
 *
 * A mentioned case (`ExtendedCase`) has no published Q, so checks 1–6 have
 * nothing to compare against. It is held to check 7 instead, strengthened: the
 * QUBO optimum must reproduce the constrained optimum, every QUBO optimum must
 * be feasible, and the two must agree on how many optima there are. See
 * `verifyExtended`.
 */

import { ALL_CASES, CATALOG, EXTENDED_CASES, OTHER_WORKED_CASES } from '../cases';
import { solveConstrained } from '../constrained';
import { derive, checkFeasibility } from '../derive';
import { diffMatrices, evaluate } from '../qubo';
import { layoutViolations, paperLayoutOf, toPaperLayout } from '../paperLayout';
import { bruteForce } from '../samplers/bruteForce';
import { REFERENCES } from '../references';
import { tabuSearch } from '../samplers/tabu';
import type { CatalogCase, ExtendedCase, QuboCase, RefId } from '../types';

export type CheckResult = {
  name: string;
  ok: boolean;
  detail?: string;
};

export type CaseReport = {
  id: string;
  /** The paper `section` points into, and that a worked case is diffed against. */
  ref: RefId;
  section: string;
  source: CatalogCase['source'];
  /** For an extended case: listed by its paper, or only cited through other work. */
  mention?: 'listed' | 'cited';
  n: number;
  checks: CheckResult[];
  ok: boolean;
};

export function verifyCase(qcase: QuboCase): CaseReport {
  const checks: CheckResult[] = [];
  const { model } = derive(qcase);
  const layout = paperLayoutOf(qcase);

  // 0 — the stored matrix has the shape its declared layout implies, so it
  // cannot have been retyped into another layout without saying so.
  if (layout !== 'symmetric') {
    const bad = layoutViolations(qcase.paperQ, layout);
    checks.push({
      name: `paper Q is stored ${layout}, as printed`,
      ok: bad.length === 0,
      detail: bad.length
        ? bad.slice(0, 6).map((c) => `paperQ[${c.i}][${c.j}]=${c.value}`).join('; ')
        : `${qcase.paperQ.length}×${qcase.paperQ.length}, nothing below the diagonal`,
    });
  }

  // 1 — Q matrix, the derived one rewritten in the paper's layout
  const dim = diffMatrices(toPaperLayout(model.Q, layout), qcase.paperQ);
  checks.push({
    name: layout === 'symmetric' ? 'derived Q == paper Q' : `derived Q (as ${layout}) == paper Q`,
    ok: dim.equal,
    detail: dim.equal
      ? `${model.n}×${model.n}`
      : dim.cells
          .slice(0, 6)
          .map((c) => `Q[${c.i}][${c.j}] derived=${c.a} paper=${c.b}`)
          .join('; ') + (dim.cells.length > 6 ? ` …(+${dim.cells.length - 6})` : ''),
  });

  // 2 — additive constant
  const formulaConstant = qcase.paperConstantSource === 'formula';
  checks.push({
    name: formulaConstant
      ? "constant == the paper's formula (not printed)"
      : 'constant == paper constant',
    ok: model.constant === qcase.paperConstant,
    detail: `derived=${model.constant} paper=${qcase.paperConstant}`,
  });

  // 3 — the paper's assignment attains the reported QUBO value
  const paperX = qcase.paperSolution.x;
  const atPaperX = evaluate(model.Q, paperX);
  checks.push({
    name: "paper's x attains paper's y",
    ok: atPaperX === qcase.paperSolution.yQubo,
    detail: `xᵀQx=${atPaperX} paper=${qcase.paperSolution.yQubo}`,
  });

  // 4 — the constant reconciles the two reported objective values
  checks.push({
    name: 'yOriginal == yQubo + constant',
    ok:
      qcase.paperSolution.yQubo + qcase.paperConstant === qcase.paperSolution.yOriginal,
    detail: `${qcase.paperSolution.yQubo} + ${qcase.paperConstant} = ${
      qcase.paperSolution.yQubo + qcase.paperConstant
    } (paper says ${qcase.paperSolution.yOriginal})`,
  });

  // 5 — exhaustive search agrees the paper's answer is optimal
  const listed = qcase.paperOptima;
  const result = bruteForce(model.Q, {
    sense: model.sense,
    keep: Math.max(8, (listed?.length ?? 0) + 1),
  });
  const found = result.best[0].energy;
  checks.push({
    name: 'exhaustive optimum == paper y',
    ok: found === qcase.paperSolution.yQubo,
    detail: `found=${found} paper=${qcase.paperSolution.yQubo} (degeneracy ${result.degeneracy}, ${result.evaluated} evaluated in ${result.elapsedMs}ms)`,
  });

  // 6 — feasibility of the paper's assignment against the ORIGINAL model
  if (model.constant !== 0 || qcase.model.constraints.length > 0) {
    const feas = checkFeasibility(qcase.model, paperX);
    checks.push({
      name: "paper's x is feasible in the original model",
      ok: feas.feasible,
      detail: feas.feasible
        ? `${feas.rows.length} constraint(s) satisfied`
        : feas.rows
            .filter((r) => !r.ok)
            .map((r) => `row ${r.index + 1}: lhs=${r.lhs}`)
            .join('; '),
    });
  }

  // 7 — the original model, searched directly, agrees with the paper. Shares
  // nothing with `derive()`, so it would catch a recipe that is wrong in the
  // same way everywhere. Holds for §3.1 only because its instance has a perfect
  // split: the balance row is encoded as a hard equality.
  const direct = solveConstrained(qcase.model);
  checks.push({
    name: 'constrained search == paper original y',
    ok: direct.best === qcase.paperSolution.yOriginal,
    detail: `constrained=${direct.best} paper=${qcase.paperSolution.yOriginal} (${direct.feasibleCount}/${direct.evaluated} feasible)`,
  });

  // 8 — where the paper lists every optimum (or says it is unique): that list,
  // the QUBO's optima and the constrained model's optima are the same set.
  if (listed) {
    const key = (x: ArrayLike<number>) => Array.from(x).join('');
    const paperSet = new Set(listed.map(key));
    const sameSet = (found: ArrayLike<number>[]) => {
      const s = new Set(found.map(key));
      return s.size === paperSet.size && [...s].every((k) => paperSet.has(k));
    };
    const quboOptima = result.best.filter((b) => b.energy === found).map((b) => b.x);
    checks.push({
      name: "QUBO optima == the paper's list of optima",
      ok:
        paperSet.size === listed.length &&
        result.degeneracy === listed.length &&
        sameSet(quboOptima) &&
        paperSet.has(key(paperX)),
      detail: `qubo degeneracy=${result.degeneracy}, paper lists ${listed.length}${
        paperSet.has(key(paperX)) ? '' : "; paper's x is not in its own list"
      }`,
    });
    checks.push({
      name: "constrained optima == the paper's list of optima",
      ok: direct.argmins.length === listed.length && sameSet(direct.argmins),
      detail: `constrained=${direct.argmins.length}, paper lists ${listed.length}`,
    });
  }

  return {
    id: qcase.id,
    ref: qcase.ref,
    section: qcase.section,
    source: qcase.source,
    n: model.n,
    checks,
    ok: checks.every((c) => c.ok),
  };
}

/**
 * Verification for a case its paper names but never works.
 *
 * The reference is `solveConstrained`, which enumerates the original model with
 * no penalties and no slack, so agreement is not `derive()` agreeing with itself.
 */
export function verifyExtended(qcase: ExtendedCase): CaseReport {
  const checks: CheckResult[] = [];
  const { model } = derive(qcase);
  const direct = solveConstrained(qcase.model);

  // A — the instance has an answer at all
  checks.push({
    name: 'original model is feasible',
    ok: direct.best !== null,
    detail: `${direct.feasibleCount}/${direct.evaluated} assignments feasible`,
  });

  // B — the QUBO optimum, with its constant restored, is the constrained optimum
  const keep = Math.max(8, direct.argmins.length);
  const result = bruteForce(model.Q, { sense: model.sense, keep });
  const found = result.best[0].energy;
  checks.push({
    name: 'QUBO optimum + constant == constrained optimum',
    ok: direct.best !== null && found + model.constant === direct.best,
    detail: `${found} + ${model.constant} = ${found + model.constant}, constrained=${direct.best}`,
  });

  // C — the penalty is large enough: no infeasible assignment ties the optimum
  const infeasible = result.best.filter((b) => !checkFeasibility(qcase.model, b.x).feasible);
  checks.push({
    name: 'every QUBO optimum is feasible',
    ok: result.degeneracy <= keep && infeasible.length === 0,
    detail:
      result.degeneracy > keep
        ? `degeneracy ${result.degeneracy} exceeds the ${keep} retained`
        : `${result.best.length} optimum/optima, ${infeasible.length} infeasible`,
  });

  // C′ — the higher-order reduction is exact at the optimum: every auxiliary
  // variable equals the product it stands for (§7 point 4).
  const auxVars = model.varMeta
    .map((m, i) => ({ i, of: m.auxOf }))
    .filter((v): v is { i: number; of: [number, number] } => v.of !== undefined);
  if (auxVars.length) {
    const wrong = result.best.filter((b) =>
      auxVars.some(({ i, of: [a, c] }) => b.x[i] !== b.x[a] * b.x[c]),
    );
    checks.push({
      name: 'every auxiliary variable equals its product at the optimum',
      ok: result.degeneracy <= keep && wrong.length === 0,
      detail: `${auxVars.length} aux, ${wrong.length} of ${result.best.length} optima inconsistent`,
    });
  }

  // D — same number of optima. Only meaningful without slack, where QUBO
  // assignments and original assignments correspond one to one; aux variables
  // keep that correspondence, since C′ pins each one to its product.
  if (!model.varMeta.some((m) => m.kind === 'slack')) {
    checks.push({
      name: 'QUBO degeneracy == constrained degeneracy',
      ok: result.degeneracy === direct.argmins.length,
      detail: `qubo=${result.degeneracy} constrained=${direct.argmins.length}`,
    });
  }

  // E — a value the paper implies, where there is one
  if (qcase.anchor) {
    checks.push({
      name: 'constrained optimum == value the paper implies',
      ok: direct.best === qcase.anchor.yOriginal,
      detail: `constrained=${direct.best} implied=${qcase.anchor.yOriginal}: ${qcase.anchor.via}`,
    });
  }

  return {
    id: qcase.id,
    ref: qcase.ref,
    section: qcase.section,
    source: qcase.source,
    mention: qcase.mention ?? 'listed',
    n: model.n,
    checks,
    ok: checks.every((c) => c.ok),
  };
}

/**
 * Checks on the catalogue as a whole, before any case is solved: every paper a
 * case names is in `REFERENCES`, the lists keep their contracts, and the
 * reference table itself is well formed.
 */
export function verifyCatalogue(): CheckResult[] {
  const checks: CheckResult[] = [];
  const known = new Set<string>(REFERENCES.map((r) => r.id));

  const ids = REFERENCES.map((r) => r.id);
  const labels = REFERENCES.map((r) => r.label);
  const dupIds = ids.filter((id, i) => ids.indexOf(id) !== i);
  const dupLabels = labels.filter((l, i) => labels.indexOf(l) !== i);
  checks.push({
    name: 'reference ids and labels are unique',
    ok: dupIds.length === 0 && dupLabels.length === 0,
    detail: `${REFERENCES.length} references${dupIds.length + dupLabels.length ? `; duplicates: ${[...dupIds, ...dupLabels].join(', ')}` : ''}`,
  });

  const caseIds = CATALOG.map((c) => c.id);
  const dupCases = caseIds.filter((id, i) => caseIds.indexOf(id) !== i);
  checks.push({
    name: 'case ids are unique across the catalogue',
    ok: dupCases.length === 0,
    detail: dupCases.length ? `duplicates: ${dupCases.join(', ')}` : `${CATALOG.length} cases`,
  });

  const dangling = CATALOG.flatMap((c) =>
    [c.ref, c.formulation?.ref, ...(c.citedWorks ?? [])]
      .filter((r): r is RefId => r !== undefined && !known.has(r))
      .map((r) => `${c.id} → ${r}`),
  );
  checks.push({
    name: 'every paper a case names is in REFERENCES',
    ok: dangling.length === 0,
    detail: dangling.length ? dangling.join('; ') : 'ref, formulation.ref and citedWorks all resolve',
  });

  const selfFormulation = CATALOG.filter((c) => c.formulation?.ref === c.ref).map((c) => c.id);
  checks.push({
    name: "no case records its own paper as a separate formulation source",
    ok: selfFormulation.length === 0,
    detail: selfFormulation.length ? selfFormulation.join(', ') : 'formulation always names another paper',
  });

  const notGlover = ALL_CASES.filter((c) => c.ref !== 'glover2019').map((c) => c.id);
  checks.push({
    name: "ALL_CASES is Glover et al.'s eleven worked examples",
    ok: ALL_CASES.length === 11 && notGlover.length === 0 && ALL_CASES.every((c) => c.source === 'worked'),
    detail: `${ALL_CASES.length} cases${notGlover.length ? `; not glover2019: ${notGlover.join(', ')}` : ''}`,
  });

  const gloverElsewhere = OTHER_WORKED_CASES.filter((c) => c.ref === 'glover2019').map((c) => c.id);
  checks.push({
    name: 'OTHER_WORKED_CASES holds only worked examples from other papers',
    ok: gloverElsewhere.length === 0 && OTHER_WORKED_CASES.every((c) => c.source === 'worked'),
    detail: gloverElsewhere.length
      ? `glover2019 cases belong in ALL_CASES: ${gloverElsewhere.join(', ')}`
      : `${OTHER_WORKED_CASES.length} case(s)`,
  });

  const workedAsExtended = EXTENDED_CASES.filter((c) => c.source !== 'mentioned').map((c) => c.id);
  checks.push({
    name: 'EXTENDED_CASES holds only mentioned cases',
    ok: workedAsExtended.length === 0,
    detail: workedAsExtended.length ? workedAsExtended.join(', ') : `${EXTENDED_CASES.length} case(s)`,
  });

  return checks;
}

export function verifyAll(): CaseReport[] {
  return CATALOG.map((c) => (c.source === 'worked' ? verifyCase(c) : verifyExtended(c)));
}

/**
 * Sanity-check the heuristic against the exhaustive optimum on every case. Not a
 * correctness requirement — tabu search is allowed to miss — but a regression
 * guard on the incremental gain-vector bookkeeping.
 */
export function verifyTabuAgreement(): CheckResult[] {
  return CATALOG.map((qcase) => {
    const { model } = derive(qcase);
    const exact = bruteForce(model.Q, { sense: model.sense }).best[0].energy;
    const heur = tabuSearch(model.Q, { sense: model.sense, iterations: 4000 }).best[0]
      .energy;
    const match = exact === heur;
    return {
      name: `${qcase.id} tabu reaches optimum`,
      ok: match,
      detail: `exact=${exact} tabu=${heur}`,
    };
  });
}
