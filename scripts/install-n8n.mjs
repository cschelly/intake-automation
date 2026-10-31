import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

mkdirSync('.local/n8n', { recursive: true });
copyFileSync('runtime/package.json', '.local/n8n/package.json');
if (existsSync('runtime/package-lock.json')) copyFileSync('runtime/package-lock.json', '.local/n8n/package-lock.json');
const env = { ...process.env };
// Older transitive node-gyp requires distutils, absent from Python 3.12+.
if (!env.npm_config_python && process.platform === 'darwin') {
  const probe = spawnSync('/usr/bin/python3', ['-c', 'import distutils'], { stdio: 'ignore' });
  if (probe.status === 0) env.npm_config_python = '/usr/bin/python3';
}
const result = spawnSync('npm', [existsSync('runtime/package-lock.json') ? 'ci' : 'install', '--prefix', '.local/n8n', '--prefer-offline'], { env, stdio: 'inherit' });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
