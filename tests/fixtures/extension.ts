import { test as base, chromium, expect, type BrowserContext } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export async function launchExtension(testBuild = false): Promise<{
  context: BrowserContext; extensionId: string; close: () => Promise<void>;
}> {
  const profile = await mkdtemp(path.join(os.tmpdir(), 'fluffyvas-'));
  const extension = path.resolve(testBuild ? '.test-build/extension' : 'dist/extension');
  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(profile, {
      channel: 'chromium', headless: true,
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
        '--window-size=1000,900',
        ...(testBuild ? ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] : [])],
      viewport: null,
    });
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const extensionId = new URL(worker.url()).host;
    return { context, extensionId, close: async () => {
      await context.close(); await rm(profile, { recursive: true, force: true });
    } };
  } catch (error) {
    await rm(profile, { recursive: true, force: true });
    throw error;
  }
}
export const test = base.extend<{ extensionId: string }>({
  context: async ({}, use, info) => {
    const extension = await launchExtension(info.project.name === 'contract');
    try { await use(extension.context); } finally { await extension.close(); }
  },
  extensionId: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    await use(new URL(worker.url()).host);
  },
});
export { expect };
export { ManualClock, FaultSwitch, ControlledWire } from './faults.js';
