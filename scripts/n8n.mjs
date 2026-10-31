import { spawnSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const token = process.env.WORKFLOW_TOKEN;
if (!token) throw new Error('Set WORKFLOW_TOKEN in .env.local first.');
const executable = resolve('.local/n8n/node_modules/n8n/bin/n8n');
if (!existsSync(executable)) throw new Error('Install n8n first: npm run n8n:install');
const env = {
  ...process.env,
  N8N_USER_FOLDER: resolve('.local/n8n-state'),
  N8N_LISTEN_ADDRESS: '127.0.0.1',
  N8N_HOST: '127.0.0.1',
  N8N_PORT: process.env.N8N_PORT || '5678',
  N8N_PROTOCOL: 'http',
  N8N_SECURE_COOKIE: 'false',
  N8N_DIAGNOSTICS_ENABLED: 'false',
  N8N_VERSION_NOTIFICATIONS_ENABLED: 'false',
  N8N_BLOCK_ENV_ACCESS_IN_NODE: 'false',
  INTAKE_BASE_URL: process.env.INTAKE_BASE_URL || 'http://127.0.0.1:3000'
};
const run = args => {
  const result = spawnSync(process.execPath, [executable, ...args], { env, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`n8n command failed: ${args[0]}`);
};
if (process.argv[2] === 'setup') {
  mkdirSync('.local', { recursive: true });
  const path = resolve('.local/webhook-credential.json');
  writeFileSync(path, JSON.stringify([{ id: 'intakeWebhookAuth', name: 'Intake webhook auth', type: 'httpHeaderAuth', data: { name: 'X-Workflow-Token', value: token } }]), { mode: 0o600 });
  try { run(['import:credentials', `--input=${path}`]); } finally { unlinkSync(path); }
  run(['import:workflow', '--input=workflows/intake.json']);
  run(['publish:workflow', '--id=tidyHomeIntake']);
} else if (process.argv[2] === 'start') {
  const child = spawn(process.execPath, [executable, 'start'], { env, stdio: 'inherit' });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  child.on('exit', code => process.exit(code || 0));
} else throw new Error('Use setup or start.');
