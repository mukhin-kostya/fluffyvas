import { expect } from '@playwright/test';
import { launchExtension } from './extension.js';
import { website, grantFixtureSite } from './website.js';
import type { Locator, Page } from '@playwright/test';
export async function clickOverlay(host: Page, target: Locator, offset?: { x: number; y: number }): Promise<void> {
  // Read the retained iframe's native parent rectangle across the closed host shadow,
  // then send actual pointer input at its frame-local control coordinates.
  await host.bringToFront();
  const frame = host.frames().find(frame => frame.url().endsWith('/overlay/index.html'));
  if (!frame) throw new Error('Fixture overlay absent');
  const shell = await (await frame.frameElement()).evaluate(element => { const rect = (element as HTMLIFrameElement).getBoundingClientRect(); return { x: rect.x, y: rect.y }; });
  const rect = await target.evaluate(element => { const box = element.getBoundingClientRect(); return { x: box.x, y: box.y, width: box.width, height: box.height }; });
  const x = shell.x + rect.x + (offset?.x ?? rect.width / 2), y = shell.y + rect.y + (offset?.y ?? rect.height / 2);
  await host.mouse.move(x, y, { steps: 4 });
  await host.mouse.down(); await host.mouse.up();
}
export async function pairedUi() {
  const first = await launchExtension(true), second = await launchExtension(true), fixture = await website();
  try {
    const ownerPopup = await first.context.newPage(), guestPopup = await second.context.newPage();
    await ownerPopup.goto(`chrome-extension://${first.extensionId}/popup/index.html`);
    await guestPopup.goto(`chrome-extension://${second.extensionId}/popup/index.html`);
    await ownerPopup.getByLabel('I understand how sharing works').check(); await guestPopup.getByLabel('I understand how sharing works').check();
    await expect(ownerPopup.getByRole('button', { name: 'Create offer', exact: true })).toBeEnabled();
    await ownerPopup.getByRole('button', { name: 'Create offer', exact: true }).click();
    await expect.poll(() => ownerPopup.getByLabel('Your connection message', { exact: true }).inputValue().then(value => value.startsWith('FV1:'))).toBe(true);
    const offer = await ownerPopup.getByLabel('Your connection message', { exact: true }).inputValue();
    await guestPopup.getByLabel('Connection message from your partner').fill(offer); await guestPopup.getByRole('button', { name: 'Accept offer', exact: true }).click();
    await expect.poll(() => guestPopup.getByLabel('Your connection message', { exact: true }).inputValue().then(value => value.startsWith('FV1:'))).toBe(true);
    const reply = await guestPopup.getByLabel('Your connection message', { exact: true }).inputValue();
    await ownerPopup.getByLabel('Connection message from your partner').fill(reply); await ownerPopup.getByRole('button', { name: 'Import reply', exact: true }).click();
    await expect(ownerPopup.getByRole('status')).toHaveText('Connected'); await expect(guestPopup.getByRole('status')).toHaveText('Connected');
    const ownerHost = await first.context.newPage(), guestHost = await second.context.newPage();
    await ownerHost.goto(fixture.origin); await guestHost.goto(fixture.origin);
    await ownerHost.bringToFront(); await grantFixtureSite(first.context, first.extensionId, ownerHost);
    await guestHost.bringToFront(); await grantFixtureSite(second.context, second.extensionId, guestHost);
    for (const host of [ownerHost, guestHost]) await expect.poll(() => host.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    const owner = ownerHost.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!, guest = guestHost.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
    await expect(owner.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
    await expect(guest.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
    return { first, second, owner, guest, ownerHost, guestHost, ownerPopup, guestPopup,
      close: async () => { await first.close(); await second.close(); await fixture.close(); } };
  } catch (error) { await first.close(); await second.close(); await fixture.close(); throw error; }
}
