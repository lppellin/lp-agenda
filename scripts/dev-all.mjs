import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

const children = [];
let shuttingDown = false;

function stopAll(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    if (!child.killed && child.exitCode === null) {
      try {
        if (process.platform === 'win32' && child.pid) {
          spawn(`taskkill /pid ${child.pid} /T /F`, { shell: true, stdio: 'ignore' });
        } else {
          child.kill('SIGTERM');
        }
      } catch {
        // ignore
      }
    }
  }

  setTimeout(() => process.exit(exitCode), 150);
}

function start(name, command) {
  const child = spawn(command, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: true
  });

  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.log(`\n[${name}] encerrado (código ${code ?? 0}).`);
      stopAll(code ?? 0);
    }
  });

  children.push(child);
  return child;
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

start('worker', 'npx wrangler dev --local');
start('vite', 'npx vite');
