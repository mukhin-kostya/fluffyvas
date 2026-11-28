import type { RuntimeClient } from '../protocol/runtime-client.js';
import type { Position } from '../protocol/model.js';
import { bootstrapShell } from './bootstrap.js';
export async function mountShell(onDispose: () => void = () => {}): Promise<() => void> {
  const root = document.createElement('div'); root.popover = 'manual';
  root.style.cssText = 'all:initial;position:fixed;inset:auto;margin:0;padding:0;border:0;border-radius:14px;background:#fffaf4;box-shadow:0 6px 30px #2223;width:280px;height:432px;overflow:hidden;';
  const shadow = root.attachShadow({ mode: 'closed' }), frame = document.createElement('iframe');
  frame.src = chrome.runtime.getURL('overlay/index.html'); frame.title = 'FluffyVas shared canvas'; frame.referrerPolicy = 'no-referrer';
  frame.style.cssText = 'display:block;width:100%;height:100%;border:0;'; shadow.append(frame);
  const place = (position: Position) => {
    root.style.left = `${Math.max(0, innerWidth - 280) * position.x}px`;
    root.style.top = `${Math.max(0, innerHeight - 432) * position.y}px`;
  };
  let position: Position = { x: 1, y: 1 }, disposed = false, client: RuntimeClient | null = null;
  const resize = () => place(position);
  const dispose = () => { if (disposed) return; disposed = true; root.remove(); window.removeEventListener('resize', resize); client?.close(); onDispose(); };
  try {
    const result = await bootstrapShell(message => {
      if (message.type === 'view.place') { position = message.payload.position; place(position); }
      if (message.type === 'view.revoke') dispose();
    }, dispose);
    client = result.client; if (disposed) { client.close(); return dispose; }
    position = result.position; place(position);
    frame.addEventListener('load', () => {
      if (!disposed) frame.contentWindow?.postMessage({ v: 1, type: 'view.bootstrap', messageNo: 1, mountCapability: result.mountCapability }, chrome.runtime.getURL('').replace(/\/$/, ''));
    }, { once: true });
    document.documentElement.append(root); root.showPopover(); window.addEventListener('resize', resize);
  } catch { dispose(); }
  return dispose;
}
