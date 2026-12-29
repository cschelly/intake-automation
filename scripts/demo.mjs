import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
const next = resolve('node_modules/next/dist/bin/next');
if (!existsSync(next)) { console.error('Install the app dependencies first: npm install'); process.exit(1); }
console.log('Starting the simulated portfolio demo. OpenAI and Google Sheets calls are disabled.');
const child = spawn(process.execPath, [next, 'dev', '--hostname', '127.0.0.1', ...process.argv.slice(2)], { env: { ...process.env, DEMO_MODE: 'true' }, stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('error', error => { console.error(error.message); process.exit(1); });
child.on('exit', code => process.exit(code ?? 1));
