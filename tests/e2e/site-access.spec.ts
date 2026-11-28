import { test, expect } from '../fixtures/extension.js';
import { pairedUi } from '../fixtures/paired-ui.js';
import { grantFixtureSite } from '../fixtures/website.js';
test('revocation and an ungranted destination retire only the view and regrant creates a fresh bound canvas', async () => {
  const pair = await pairedUi();
  try {
    await pair.first.context.serviceWorkers()[0]!.evaluate(() => chrome.permissions.remove({ origins: ['http://127.0.0.1/*'] }));
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(0);
    await expect(pair.ownerPopup.getByTestId('site-status')).toHaveText('Site access required');
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
    await pair.ownerHost.route('http://ungranted-fixture.test/**', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><main>Ungrant fixture</main>' }));
    await pair.ownerHost.goto('http://ungranted-fixture.test/');
    expect(pair.ownerHost.frames().length).toBe(1);
    await expect(pair.ownerPopup.getByRole('status')).toHaveText('Connected');
    await grantFixtureSite(pair.first.context, pair.first.extensionId, pair.ownerHost, 'http://ungranted-fixture.test/*');
    await expect.poll(() => pair.ownerHost.frames().filter(frame => frame.url().endsWith('/overlay/index.html')).length).toBe(1);
    const restored = pair.ownerHost.frames().find(frame => frame.url().endsWith('/overlay/index.html'))!;
    await expect(restored.getByLabel('Shared pixel canvas', { exact: true })).toBeVisible();
    await expect(pair.guestPopup.getByRole('status')).toHaveText('Connected');
  } finally { await pair.close(); }
});
