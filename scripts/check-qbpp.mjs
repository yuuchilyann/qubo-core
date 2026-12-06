/**
 * Runs every `abs3` program against the REAL QUBO++ ABS3, through pyqbpp.
 *
 *     npm run check:qbpp                    # Linux, pyqbpp in `python`
 *     PYTHON=<interpreter> npm run check:qbpp
 *     npm run check:qbpp -- --cpu           # also force the CPU: ABS3Solver(f, 0)
 *
 * pyqbpp runs on Linux only. On Windows, name a WSL distribution and the
 * interpreter inside it, from PowerShell (Git Bash rewrites `/root/...` paths
 * in environment variables):
 *
 *     $env:WSL_DISTRO = "Ubuntu-20.04"; $env:PYTHON = "/root/envs/qbpp/bin/python"
 *     npm run check:qbpp
 *
 * `verify:emit` runs these programs against a stub, which encodes our reading
 * of pyqbpp's API. This runs them unchanged, each in its own process exactly as
 * a reader would, on the real library and the real solver: every one must print
 * its reference answer. ABS3 is a heuristic, so a pass is a measurement of
 * these instances at the emitted time limit, not a guarantee.
 *
 * Deliberately not part of `verify:all`: it needs pyqbpp on Linux.
 * docs/PYTHON_EXPORT.md records the version and machine it last passed on.
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const PY = process.env.PYTHON ?? 'python';
const DISTRO = process.env.WSL_DISTRO;
const extra = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), 'qubo-core-qbpp-'));

/** A Windows path as WSL sees it: `C:\a\b` → `/mnt/c/a/b`. */
function wslPath(p) {
  return p.replace(/^([A-Za-z]):[\\/]/, (_, d) => `/mnt/${d.toLowerCase()}/`).replace(/\\/g, '/');
}
const here = (p) => (DISTRO ? wslPath(p) : p);

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  logLevel: 'error',
  server: { middlewareMode: true, open: false },
  appType: 'custom',
});

let code = 1;
try {
  const { CATALOG } = await server.ssrLoadModule('/src/cases/index.ts');
  const { derive } = await server.ssrLoadModule('/src/derive.ts');
  const { solveConstrained } = await server.ssrLoadModule('/src/constrained.ts');
  const { emitTier1, emitTier2 } = await server.ssrLoadModule('/src/python/emit.ts');

  const index = [];
  for (const qcase of CATALOG) {
    const { model } = derive(qcase);
    const expect =
      qcase.source === 'worked'
        ? qcase.paperSolution
        : (() => {
            const best = solveConstrained(qcase.model).best;
            return { yQubo: best - model.constant, yOriginal: best };
          })();
    for (const tier of [1, 2]) {
      const file = `${qcase.id}-t${tier}.py`;
      const body = tier === 1 ? emitTier1(qcase, model, 'abs3') : emitTier2(qcase, model, 'abs3');
      writeFileSync(join(dir, file), body);
      index.push({ file, id: qcase.id, tier, n: model.n, yQubo: expect.yQubo, yOriginal: expect.yOriginal });
    }
  }
  writeFileSync(join(dir, 'index.json'), JSON.stringify(index));

  const args = [here(join(process.cwd(), 'scripts', 'check_qbpp.py')), here(dir), ...extra];
  const [cmd, argv] = DISTRO ? ['wsl.exe', ['-d', DISTRO, '--', PY, ...args]] : [PY, args];
  code = await new Promise((resolve) => {
    const p = spawn(cmd, argv, { stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    p.on('error', (e) => {
      console.log(`cannot run ${cmd}: ${e.message}`);
      resolve(1);
    });
    p.on('close', resolve);
  });
} finally {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
}
process.exit(code);
