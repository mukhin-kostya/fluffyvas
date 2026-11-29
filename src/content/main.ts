import { mountShell } from './shell.js';
declare global {
    var __fluffyvasShell: boolean | undefined;
}
if (!globalThis.__fluffyvasShell) {
    globalThis.__fluffyvasShell = true;
    void mountShell(() => { globalThis.__fluffyvasShell = false; }).catch(() => { globalThis.__fluffyvasShell = false; });
}
