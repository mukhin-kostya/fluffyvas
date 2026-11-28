import { test as base, chromium, expect, type BrowserContext } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export async function launchExtension(testBuild = false): Promise<{
  context: BrowserContext; extensionId: string; restart: () => Promise<void>; close: () => Promise<void>;
}> {
  const profile = await mkdtemp(path.join(os.tmpdir(), 'fluffyvas-'));
  const extension = path.resolve(testBuild ? '.test-build/extension' : 'dist/extension');
  let context: BrowserContext;
  const launch = () => chromium.launchPersistentContext(profile, {
      channel: 'chromium', headless: true,
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
        '--window-size=1000,900',
        ...(testBuild ? ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] : [])],
      viewport: null,
  });
  try {
    context = await launch();
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const extensionId = new URL(worker.url()).host;
    return { get context() { return context; }, extensionId, restart: async () => {
      await context.close(); context = await launch();
      const restored = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
      if (new URL(restored.url()).host !== extensionId) throw new Error('Native installation identity changed');
    }, close: async () => {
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
