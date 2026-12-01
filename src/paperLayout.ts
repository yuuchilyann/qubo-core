/**
 * Printed layouts of a Q matrix, for the reconciliation diff only.
 *
 * `derive()` always produces the full symmetric Q. A paper may print another
 * layout (`PaperQLayout` in `types.ts`); its matrix is stored as printed, and
 * the DERIVED Q is converted into that layout before the two are compared. The
 * conversion goes this way round on purpose: the published numbers are the
 * external truth and are never retyped.
 *
 * Nothing here takes part in a derivation, so it has no Python counterpart.
 */

import { toUpperTriangular } from './qubo';
import type { PaperQLayout, QuboCase } from './types';

/** The layout a worked case's `paperQ` is printed in. */
export function paperLayoutOf(qcase: QuboCase): PaperQLayout {
  return qcase.paperQLayout ?? 'symmetric';
}

/** A symmetric Q (as `derive()` returns it) rewritten in a paper's layout. */
export function toPaperLayout(Q: number[][], layout: PaperQLayout): number[][] {
  return layout === 'upperTriangular' ? toUpperTriangular(Q) : Q.map((row) => [...row]);
}

/**
 * Cells of a stored matrix that contradict its declared layout: an asymmetric
 * pair for `symmetric`, a non-zero cell below the diagonal for
 * `upperTriangular`. Empty when the matrix has the shape it claims, which is
 * what stops a matrix being silently stored in a different layout from the
 * one its case declares.
 */
export function layoutViolations(
  M: number[][],
  layout: PaperQLayout,
): { i: number; j: number; value: number }[] {
  const out: { i: number; j: number; value: number }[] = [];
  for (let i = 0; i < M.length; i++) {
    if (M[i].length !== M.length) out.push({ i, j: M[i].length, value: NaN });
    for (let j = 0; j < i; j++) {
      if (layout === 'upperTriangular' ? M[i][j] !== 0 : M[i][j] !== M[j][i]) {
        out.push({ i, j, value: M[i][j] });
      }
    }
  }
  return out;
}
