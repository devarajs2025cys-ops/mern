import { spawn } from 'node:child_process';
import process from 'node:process';

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const api = spawn(npmCmd, ['--prefix', 'backend', 'run', 'dev'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

const web = spawn(npmCmd, ['run', 'dev'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

function shutdown() {
  api.kill('SIGINT');
  web.kill('SIGINT');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
