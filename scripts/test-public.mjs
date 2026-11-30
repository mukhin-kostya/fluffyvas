import { spawn } from 'node:child_process';
import { serviceEndpoint } from './service-origin.mjs';

// Opt-in only: the owner supplies an existing authorized service and exact IDs.
// Never build/contact a substitute endpoint to make this acceptance gate green.
let configured = false;
try {
  serviceEndpoint(process.env.SERVICE_ORIGIN);
  const ids = (process.env.FV_PUBLIC_EXTENSION_IDS ?? '').split(',');
  configured = process.env.FV_PUBLIC_WSS === '1' && ids.length > 0 && ids.length <= 16 && ids.every(id => /^[a-p]{32}$/.test(id));
} catch {}
if (!configured) {
  process.stdout.write('PUBLIC_WSS_UNPERFORMED_MISSING_AUTHORIZED_INPUTS\n');
  process.exit(2);
}
const env = { ...process.env, FV_AUDIT_DIRECTORY: 'dist/extension' };
for (const [command, args] of [
  [process.execPath, ['scripts/build.mjs']],
  [process.execPath, ['scripts/check-build.mjs']],
  [process.execPath, ['scripts/audit-extension.mjs']],
  [process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--project=public']],
]) {
  const child = spawn(command, args, {env, stdio: 'inherit'});
  child.once('error', () => process.stderr.write('PUBLIC_WSS_RUNNER_FAILED\n'));
  const code = await new Promise(resolve => child.once('close', code => resolve(code ?? 1)));
  if (code !== 0) process.exit(code);
}
