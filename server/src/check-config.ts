import { inspectConfig } from './operations.js';
try {
    inspectConfig(process.env);
    process.stdout.write('CONFIG_OK\n');
}
catch {
    process.stderr.write('CONFIG_INVALID\n');
    process.exitCode = 1;
}
