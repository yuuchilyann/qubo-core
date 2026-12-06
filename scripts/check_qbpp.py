"""Run every emitted abs3 program on the REAL QUBO++ ABS3 (pyqbpp).

Called by `npm run check:qbpp`, which writes the programs and an index.json
into the directory given as the first argument. With --cpu, each program's
`qbpp.ABS3Solver(f)` becomes `qbpp.ABS3Solver(f, 0)`, the CPU-only form its
own comment names; nothing else is changed.

Each program runs unchanged otherwise, in its own process, as a reader would
run it. It passes when it prints its reference answer: the paper's (or the
constrained search's) x^T Q x and original y.

Also reported, for docs/PYTHON_EXPORT.md: the pyqbpp version, the licence
status as `qbpp-license` prints it (anything shaped like a key is masked),
max_var_count(), and the device each run used.
"""
import collections, importlib.metadata, json, os, re, subprocess, sys, time

DIR = sys.argv[1]
CPU = '--cpu' in sys.argv[2:]
index = json.load(open(os.path.join(DIR, 'index.json')))
env = {**os.environ, 'PYTHONIOENCODING': 'utf-8'}


def masked(text):
    # A licence key is never printed: mask anything shaped like one.
    return re.sub(r'\b[A-Za-z0-9]{4,}(?:-[A-Za-z0-9]{4,}){2,}\b', '<masked>', text)


licence_cli = os.path.join(os.path.dirname(sys.executable), 'qbpp-license')
try:
    licence = subprocess.run([licence_cli], capture_output=True, text=True, timeout=60, env=env)
    licence = masked((licence.stdout + licence.stderr).strip())
except Exception as e:  # noqa: BLE001
    licence = f'(could not run qbpp-license: {e})'

import pyqbpp as qbpp  # noqa: E402

print(f'pyqbpp {importlib.metadata.version("pyqbpp")}, Python {sys.version.split()[0]}')
print(f'max_var_count() = {qbpp.max_var_count()}')
print('qbpp-license:\n  ' + licence.replace('\n', '\n  '))
print(f'solver: ABS3Solver(f{", 0" if CPU else ""}), {"CPU forced" if CPU else "device auto-detected"}\n')


def value(out, label):
    m = re.search(rf'^{re.escape(label)}\s*=\s*(\S+)\s*$', out, re.M)
    return float(m.group(1)) if m else None


ok = fail = 0
modes = collections.Counter()
times = []
t_all = time.time()
for item in index:
    path = os.path.join(DIR, item['file'])
    if CPU:
        src = open(path, encoding='utf-8').read()
        assert src.count('qbpp.ABS3Solver(f)\n') == 1, 'expected one ABS3Solver(f) call'
        path = path[:-3] + '-cpu.py'
        open(path, 'w', encoding='utf-8').write(src.replace('qbpp.ABS3Solver(f)\n', 'qbpp.ABS3Solver(f, 0)\n'))
    t0 = time.time()
    problems = []
    mode = None
    try:
        r = subprocess.run([sys.executable, path], capture_output=True, text=True, timeout=300, cwd=DIR, env=env)
        out = r.stdout
        if r.returncode != 0:
            problems.append('exit %d: %s' % (r.returncode, (r.stderr.strip().splitlines() or ['?'])[-1]))
        m = re.search(r'^ABS3 ran on (\S+)', out, re.M)
        mode = m.group(1) if m else None
        y_qubo, y_original = value(out, 'x^T Q x'), value(out, 'original y')
        if y_qubo != item['yQubo']:
            problems.append(f"x^T Q x {y_qubo} != {item['yQubo']}")
        if y_original != item['yOriginal']:
            problems.append(f"original y {y_original} != {item['yOriginal']}")
    except subprocess.TimeoutExpired:
        problems.append('timed out')
    dt = time.time() - t0
    times.append(dt)
    modes[mode] += 1
    status = 'ok' if not problems else 'FAIL ' + '; '.join(problems)
    print(f"{'✓' if not problems else '✗'} {item['file']:44} n={item['n']:<3} {str(mode):4} "
          f"x^TQx={item['yQubo']:<8g} y={item['yOriginal']:<8g} {dt:5.1f}s  {status}", flush=True)
    if problems:
        fail += 1
    else:
        ok += 1

print(f'\n{ok} ok, {fail} failed; devices {dict(modes)}; '
      f'{min(times):.1f}–{max(times):.1f}s per program (median {sorted(times)[len(times) // 2]:.1f}s), '
      f'{time.time() - t_all:.0f}s in all')
sys.exit(1 if fail else 0)
