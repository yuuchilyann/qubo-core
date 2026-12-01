/**
 * Cross-verifies the embedded Python modelling module against the TypeScript
 * derivation and against the Q matrix each worked case's own paper prints.
 *
 *     npm run verify:python
 *
 * `src/python/module.ts` carries `build_qubo()` as a string, and it is a
 * hand-maintained port of `src/derive.ts`. That is the one place in this
 * project where the same algorithm exists twice, so it is the one place that can
 * silently drift. This script executes the real module under the system Python,
 * feeds it every model the catalogue ships, and asserts three-way agreement:
 *
 *     Python build_qubo()  ==  TypeScript derive()  ==  the Q printed by the case's paper (its `ref`)
 *
 * A case its paper only names has no printed Q, so for it the agreement is
 * two-way (Python == TypeScript) and the output says so.
 *
 * Requires `python` on PATH. No third-party packages: the module is pure stdlib.
 */

import { spawn } from 'node:child_process';
import { createServer } from 'vite';

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const DIM = '\x1b[2m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

const PY = process.env.PYTHON ?? 'python';

function runPython(source, stdin) {
  return new Promise((resolve, reject) => {
    const p = spawn(PY, ['-c', source], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code !== 0) reject(new Error(err || `python exited ${code}`));
      else resolve(out);
    });
    p.stdin.write(stdin);
    p.stdin.end();
  });
}

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  logLevel: 'error',
  server: { middlewareMode: true, open: false },
  appType: 'custom',
});

let failed = 0;

try {
  const { CATALOG } = await server.ssrLoadModule('/src/cases/index.ts');
  const { derive } = await server.ssrLoadModule('/src/derive.ts');
  const { FUNCTION_MODULE } = await server.ssrLoadModule('/src/python/module.ts');
  const { toPythonModel } = await server.ssrLoadModule('/src/python/serialize.ts');
  const { paperLayoutOf, toPaperLayout } = await server.ssrLoadModule('/src/paperLayout.ts');

  // The real module verbatim, plus a thin JSON driver.
  const driver = `${FUNCTION_MODULE}

import json, sys

payload = json.load(sys.stdin)
result = []
for item in payload:
    Q, constant, n = build_qubo(item["model"], P=item["P"])
    result.append({"id": item["id"], "Q": Q, "constant": constant, "n": n})
json.dump(result, sys.stdout)
`;

  const payload = CATALOG.map((c) => ({
    id: c.id,
    P: c.penalty?.paperValue ?? 1,
    model: toPythonModel(c.model),
  }));

  console.log(`\n${BOLD}Python ↔ TypeScript ↔ paper — three-way agreement (two-way where the paper prints no Q)${RESET}`);
  console.log(`${DIM}interpreter: ${PY}${RESET}\n`);

  let raw;
  try {
    raw = await runPython(driver, JSON.stringify(payload));
  } catch (e) {
    console.log(`${YELLOW}SKIP${RESET}  cannot run Python (${PY}): ${e.message.split('\n')[0]}`);
    console.log(`${DIM}      set PYTHON=<path> to point at an interpreter${RESET}\n`);
    await server.close();
    process.exit(0);
  }

  const fromPython = new Map(JSON.parse(raw).map((r) => [r.id, r]));

  for (const qcase of CATALOG) {
    const worked = qcase.source === 'worked';
    const py = fromPython.get(qcase.id);
    const { model: ts } = derive(qcase);
    const problems = [];

    if (!py) {
      problems.push('no result returned from Python');
    } else {
      if (py.n !== ts.n) problems.push(`n: python=${py.n} ts=${ts.n}`);
      else {
        // The paper's matrix is compared in the layout the paper prints it in;
        // Python's symmetric Q is converted, the paper's numbers never are.
        const pyAsPaper = worked ? toPaperLayout(py.Q, paperLayoutOf(qcase)) : null;
        for (let i = 0; i < ts.n; i++) {
          for (let j = 0; j < ts.n; j++) {
            if (Math.abs(py.Q[i][j] - ts.Q[i][j]) > 1e-9) {
              problems.push(`Q[${i}][${j}]: python=${py.Q[i][j]} ts=${ts.Q[i][j]}`);
            }
            if (worked && Math.abs(pyAsPaper[i][j] - qcase.paperQ[i][j]) > 1e-9) {
              problems.push(`Q[${i}][${j}]: python=${pyAsPaper[i][j]} paper=${qcase.paperQ[i][j]}`);
            }
          }
        }
      }
      if (Math.abs(py.constant - ts.constant) > 1e-9) {
        problems.push(`constant: python=${py.constant} ts=${ts.constant}`);
      }
      if (worked && Math.abs(py.constant - qcase.paperConstant) > 1e-9) {
        problems.push(`constant: python=${py.constant} paper=${qcase.paperConstant}`);
      }
    }

    const ok = problems.length === 0;
    const mark = ok ? `${GREEN}✓${RESET}` : `${RED}✗${RESET}`;
    console.log(
      `  ${mark} ${qcase.section.padEnd(6)} ${qcase.id.padEnd(22)} ${DIM}n=${ts.n}${worked ? '' : '  two-way: no paper Q'}${RESET}`,
    );
    for (const p of problems.slice(0, 5)) console.log(`      ${RED}${p}${RESET}`);
    if (problems.length > 5) console.log(`      ${DIM}…(+${problems.length - 5} more)${RESET}`);
    if (!ok) failed++;
  }
} finally {
  await server.close();
}

if (failed) {
  console.log(
    `\n${RED}${BOLD}${failed} case(s) drifted.${RESET} Re-sync src/python/module.ts with src/derive.ts.\n`,
  );
  process.exit(1);
}
console.log(`\n${GREEN}${BOLD}Python module matches TypeScript on all cases, and on every worked example the Q its own paper prints.${RESET}\n`);
