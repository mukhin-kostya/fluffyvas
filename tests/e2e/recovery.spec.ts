import { test, expect } from '../fixtures/extension.js';
import { pairedUi, clickOverlay } from '../fixtures/paired-ui.js';
test('native peer Leave clears all managed popup material through the state notification', async () => {
  const pair = await pairedUi();
  try {
    // Seed an unsubmitted field in a retained trusted view; no code or clipboard is exported.
    await pair.ownerPopup.evaluate(() => { (document.getElementById('incoming') as HTMLTextAreaElement).value = 'Synthetic retained input'; });
    await pair.guestPopup.getByRole('button', { name: 'Leave session', exact: true }).click();
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Not connected');
    for (const id of ['incoming', 'outgoing']) await expect.poll(() => pair.ownerPopup.locator('#' + id).inputValue().then(value => value.length === 0)).toBe(true);
  } finally { await pair.close(); }
});
test('state alerts clear after recovery from another local view while rejected local input remains readable', async () => {
  const pair = await pairedUi();
  try {
    await pair.guestPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-attack:preferences'));
    await expect(pair.ownerPopup.getByRole('alert')).toContainText('invalid peer message');
    const controls = await pair.first.context.newPage(); await controls.goto(pair.ownerPopup.url());
    await expect(controls.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
    await controls.getByRole('button', { name: 'Retry', exact: true }).click();
    await controls.getByRole('button', { name: 'Create recovery offer', exact: true }).click();
    await expect.poll(() => controls.locator('#outgoing').inputValue().then(value => value.startsWith('FV1:'))).toBe(true);
    const offer = await controls.locator('#outgoing').inputValue();
    await pair.guestPopup.locator('#incoming').fill(offer); await pair.guestPopup.getByRole('button', { name: 'Accept recovery offer', exact: true }).click();
    await expect.poll(() => pair.guestPopup.locator('#outgoing').inputValue().then(value => value.startsWith('FV1:'))).toBe(true);
    const reply = await pair.guestPopup.locator('#outgoing').inputValue(); await controls.locator('#incoming').fill(reply);
    await controls.getByRole('button', { name: 'Import reply', exact: true }).click();
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected'); await expect(pair.ownerPopup.getByRole('alert')).toBeHidden();
    await controls.getByRole('button', { name: 'Leave session', exact: true }).click();
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Not connected'); await expect(pair.ownerPopup.getByRole('alert')).toBeHidden();
    await pair.ownerPopup.locator('#incoming').fill('invalid'); await pair.ownerPopup.getByRole('button', { name: 'Accept offer', exact: true }).click();
    await expect(pair.ownerPopup.getByRole('alert')).toContainText('That connection message is invalid');
    await pair.ownerPopup.evaluate(() => new Promise(resolve => setTimeout(resolve, 1100)));
    await expect(pair.ownerPopup.getByRole('alert')).toContainText('That connection message is invalid');
  } finally { await pair.close(); }
});

test('an overlay Leave retires the popup connection error without requiring a popup action', async () => {
  const pair = await pairedUi();
  try {
    await pair.guestPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-attack:preferences'));
    await expect(pair.ownerPopup.getByRole('alert')).toContainText('invalid peer message');
    await clickOverlay(pair.ownerHost, pair.owner.getByRole('button', { name: 'Leave', exact: true }));
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Not connected'); await expect(pair.ownerPopup.getByRole('alert')).toBeHidden();
    await pair.ownerPopup.evaluate(() => new Promise(resolve => setTimeout(resolve, 1100)));
    await expect(pair.ownerPopup.getByRole('alert')).toBeHidden();
  } finally { await pair.close(); }
});
test('idle surviving native channel restores proof without another handshake or generation', async () => {
  test.setTimeout(45_000); const pair = await pairedUi();
  try {
    const before = await pair.ownerPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-summary')) as Record<string, number>;
    for (let cycle = 0; cycle < 2; cycle++) {
    await pair.ownerPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-hold-pong'));
    await pair.guestPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-hold-pong'));
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connection interrupted — drawing is locked', { timeout: 8_000 });
    await expect(pair.owner.getByLabel('Shared pixel canvas', { exact: true })).toBeHidden();
    await expect(pair.owner.getByRole('button', { name: 'Red', exact: true })).toBeDisabled();
    await pair.ownerPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-release'));
    await pair.guestPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-release'));
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
    await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
    }
    const after = await pair.ownerPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-summary')) as Record<string, number>;
    for (const name of ['hello', 'sync.summary', 'sync.snapshot', 'sync.applied', 'ready']) expect(after[name]).toBe(before[name]);
    const local = pair.owner.getByLabel('Shared pixel canvas', { exact: true });
    await clickOverlay(pair.ownerHost, local, { x: 6, y: 6 });
    await expect(pair.owner.locator('#delivery')).toHaveText('All changes confirmed');
  } finally { await pair.close(); }
});

test('manual recovery is actionable in trusted popup controls and restores the existing canvas', async () => {
  const pair = await pairedUi();
  try {
    await clickOverlay(pair.ownerHost, pair.owner.getByLabel('Shared pixel canvas', { exact: true }), { x: 2, y: 2 });
    await expect(pair.owner.locator('#delivery')).toHaveText('All changes confirmed');
    await pair.ownerPopup.evaluate(() => chrome.runtime.sendMessage('fluffyvas-test-close'));
    await expect(pair.ownerPopup.getByRole('button', { name: 'Create recovery offer', exact: true })).toBeVisible();
    await expect(pair.guestPopup.getByRole('button', { name: 'Accept recovery offer', exact: true })).toBeVisible();
    await pair.ownerPopup.getByRole('button', { name: 'Create recovery offer', exact: true }).click();
    await expect.poll(() => pair.ownerPopup.getByLabel('Your connection message', { exact: true }).inputValue().then(code => code.startsWith('FV1:'))).toBe(true);
    const offer = await pair.ownerPopup.getByLabel('Your connection message', { exact: true }).inputValue();
    await pair.guestPopup.getByLabel('Connection message from your partner').fill(offer);
    await pair.guestPopup.getByRole('button', { name: 'Accept recovery offer', exact: true }).click();
    await expect.poll(() => pair.guestPopup.getByLabel('Your connection message', { exact: true }).inputValue().then(code => code.startsWith('FV1:'))).toBe(true);
    const answer = await pair.guestPopup.getByLabel('Your connection message', { exact: true }).inputValue();
    await pair.ownerPopup.getByLabel('Connection message from your partner').fill(answer);
    await pair.ownerPopup.getByRole('button', { name: 'Import reply', exact: true }).click();
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
    await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
    await expect.poll(() => pair.owner.getByLabel('Shared pixel canvas', { exact: true }).evaluate(canvas => Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 1, 1).data))).toEqual([0, 0, 0, 255]);
    await expect(pair.guest.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
  } finally { await pair.close(); }
});
