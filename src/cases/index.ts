/**
 * The case catalogue: Glover, Kochenberger & Du (2019)'s worked examples in the
 * order that paper builds its argument, then worked examples from other papers,
 * then the problems a paper only names. Each case's `ref` says which paper it
 * comes from; see `references.ts`.
 */

import type { CaseGroup, CatalogCase, ExtendedCase, QuboCase } from '../types';
import {
  capitalBudgeting,
  cliquePartitioning,
  communityDetection,
  constraintSatisfaction,
  discreteTomography,
  graphPartitioning,
  linearOrdering,
  maxClique,
  maxDiversity,
  maxIndependentSet,
  maxMatching,
  max3Sat,
  multipleKnapsack,
  pMedian,
  portfolio,
  shortestPath,
  taskAllocation,
  trafficFlow,
  travellingSalesman,
  warehouseLocation,
} from './extended';
import {
  densestKSubgraph,
  densestKSubgraphFixedSubset,
  graphIsomorphismC4,
  graphIsomorphismP3,
} from './calude';
import { helloWorld, maxCut, numberPartitioning } from './natural';
import { max2Sat, minVertexCover, setPacking } from './knownPenalty';
import {
  general01,
  graphColoring,
  qap,
  quadraticKnapsack,
  setPartitioning,
} from './general';

export { TUTORIAL_GRAPH, NUMBERS } from './natural';
export { COLORING_GRAPH } from './general';
export { DKS_EDGES } from './calude';
export {
  BUDGET_ROWS,
  CLUSTER_WEIGHTS,
  COMMUNITY_GRAPH,
  COMMUNITY_WEIGHTS,
  FACILITY_CUSTOMERS,
  FACILITY_OPEN_COST,
  FACILITY_SITES,
  KNAPSACK_CAPS,
  KNAPSACK_WEIGHTS,
  MATCHING_WEIGHTS,
  NAE_TRIPLES,
  ORDERING_VOTES,
  PATH_ARCS,
  PATH_NODES,
  PORTFOLIO_COV,
  PORTFOLIO_RETURNS,
  PROJECT_VALUES,
  SAT3_CLAUSES,
  TASK_COMM,
  TASK_EXEC,
  TOMOGRAPHY_SUMS,
  TRAFFIC_ROUTES,
  TSP_DIST,
} from './extended';
export { helloWorld };

/**
 * The eleven worked examples of Glover, Kochenberger & Du (2019) — every
 * element carries a `paperQ` and `ref: 'glover2019'`.
 *
 * `helloWorld` is listed here too so the verification harness covers all eleven
 * cases, but the app gives it its own onboarding tab rather than filing it under
 * a group.
 *
 * Kept to worked examples only: consumers iterate this list and read `paperQ`
 * off every element, so a case without one does not belong here.
 */
export const ALL_CASES: QuboCase[] = [
  helloWorld,
  numberPartitioning,
  maxCut,
  minVertexCover,
  setPacking,
  max2Sat,
  setPartitioning,
  graphColoring,
  general01,
  qap,
  quadraticKnapsack,
];

/**
 * Worked examples from papers OTHER than Glover et al. (2019): the paper prints
 * the instance, its Q and the answer, so the case carries a `paperQ` and is
 * diffed exactly like `ALL_CASES` (`verifyCase`). A paper may print Q in
 * another layout than Glover et al.'s; `paperQLayout` says which, and
 * `toPaperLayout` (`paperLayout.ts`) converts a derived Q to match.
 *
 * Kept out of `ALL_CASES`, whose contract is "Glover's eleven", so a consumer
 * that walks that list is not handed a case from a paper it does not expect.
 */
export const OTHER_WORKED_CASES: QuboCase[] = [
  graphIsomorphismP3,
  graphIsomorphismC4,
  densestKSubgraph,
  densestKSubgraphFixedSubset,
];

/** Every worked example, from any paper: everything with a `paperQ`. */
export const WORKED_CASES: QuboCase[] = [...ALL_CASES, ...OTHER_WORKED_CASES];

/** Problems a paper names without working them; see `cases/extended.ts`. */
export const EXTENDED_CASES: ExtendedCase[] = [
  maxIndependentSet,
  maxClique,
  maxDiversity,
  discreteTomography,
  taskAllocation,
  capitalBudgeting,
  multipleKnapsack,
  pMedian,
  warehouseLocation,
  linearOrdering,
  cliquePartitioning,
  max3Sat,
  constraintSatisfaction,
  graphPartitioning,
  portfolio,
  maxMatching,
  communityDetection,
  shortestPath,
  travellingSalesman,
  trafficFlow,
];

/** Everything the site can show: the worked examples (Glover's, then other papers'), then the extensions. */
export const CATALOG: CatalogCase[] = [...WORKED_CASES, ...EXTENDED_CASES];

/** Cases shown under the three group tabs (everything except the Hello World). */
export const GROUPED_CASES: CatalogCase[] = CATALOG.filter((c) => c.id !== 'hello-world');

export const GROUP_ORDER: CaseGroup[] = ['natural', 'knownPenalty', 'general'];

export function casesInGroup(group: CaseGroup): CatalogCase[] {
  return GROUPED_CASES.filter((c) => c.group === group);
}

export function findCase(id: string): CatalogCase | undefined {
  return CATALOG.find((c) => c.id === id);
}

/**
 * Linear walk order for the presenter's prev/next controls: each group's
 * intro page, then its cases, so a straight run through the site follows the
 * same arc as reading Glover et al. (2019) front to back.
 */
export const WALK_ORDER: string[] = [
  'overview',
  'hello-world',
  ...GROUP_ORDER.flatMap((g) => [`group:${g}`, ...casesInGroup(g).map((c) => c.id)]),
  'appendix',
];
