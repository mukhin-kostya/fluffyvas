import { openSync, writeSync, fsyncSync, closeSync, constants } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { protectedDirectory } from './operations.js';
import { requireValue } from '../../shared/primitives.js';
try {
    requireValue(process.argv.length === 4 && process.argv[2] === '--file' && path.isAbsolute(process.argv[3]!));
    const file = process.argv[3]!;
    protectedDirectory(path.dirname(file), process.getuid!());
    const key = randomBytes(32), fd = openSync(file, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try {
        requireValue(writeSync(fd, key) === 32);
        fsyncSync(fd);
    }
    finally {
        key.fill(0);
        closeSync(fd);
    }
    const directory = openSync(path.dirname(file), constants.O_RDONLY);
    try {
        fsyncSync(directory);
    }
    finally {
        closeSync(directory);
    }
    process.stdout.write('KEY_CREATED\n');
}
catch {
    process.stderr.write('KEY_CREATION_FAILED\n');
    process.exitCode = 1;
}
