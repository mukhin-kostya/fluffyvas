import { buildExtension,root } from './build.mjs';
import path from 'node:path';
import { rm } from 'node:fs/promises';
// Packaging syntax only. This origin is never contacted, deployed or loaded in Chrome.
// The disposable artifact is not the owner's production configuration.
process.env.SERVICE_ORIGIN='https://www.cloudflare.com';
const outdir=path.join(root,'.test-build/package-policy');
process.env.FV_AUDIT_DIRECTORY=outdir;
try {await buildExtension(outdir);await import('./audit-extension.mjs');}
finally {await rm(outdir,{recursive:true,force:true});}
