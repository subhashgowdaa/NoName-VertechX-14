import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const isWindows = process.platform === 'win32';
const venvDir = path.resolve(process.cwd(), '.venv');
const venvPython = isWindows
  ? path.join(venvDir, 'Scripts', 'python.exe')
  : path.join(venvDir, 'bin', 'python');

function findPythonCommand() {
  const candidates = isWindows
    ? [
        { cmd: 'py', baseArgs: ['-3'] },
        { cmd: 'python', baseArgs: [] },
        { cmd: 'python3', baseArgs: [] },
      ]
    : [
        { cmd: 'python3', baseArgs: [] },
        { cmd: 'python', baseArgs: [] },
      ];

  for (const candidate of candidates) {
    try {
      execFileSync(candidate.cmd, [...candidate.baseArgs, '--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

const py = findPythonCommand();
if (!py) {
  console.error('Python 3 was not found on PATH. Install Python 3.10+ and re-run this script.');
  process.exit(1);
}

if (!fs.existsSync(venvPython)) {
  console.log('Creating Python virtual environment in .venv ...');
  execFileSync(py.cmd, [...py.baseArgs, '-m', 'venv', '.venv'], { stdio: 'inherit' });
} else {
  console.log('Using existing Python virtual environment in .venv');
}

const reqFile = path.resolve(process.cwd(), 'requirements.txt');
if (fs.existsSync(reqFile)) {
  console.log('Syncing packages from requirements.txt ...');
  execFileSync(venvPython, ['-m', 'pip', 'install', '-r', 'requirements.txt'], {
    stdio: 'inherit',
  });
}

console.log('\nPython environment ready.');
console.log(
  isWindows
    ? 'Activate in PowerShell: .\\.venv\\Scripts\\Activate.ps1'
    : 'Activate in shell:      source .venv/bin/activate'
);
