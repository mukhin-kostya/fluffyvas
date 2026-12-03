import type { RoomRuntimeClient } from '../protocol/runtime-client.js';
import type { Position } from '../protocol/model.js';
import { position as validatePosition } from '../../shared/runtime-schemas.js';
import { object } from '../../shared/primitives.js';
import { bootstrapShell } from './bootstrap.js';
import { placement, dragPosition } from './placement.js';
import styles from './shell.css' with { type: 'text' };
interface Drag {
    pointerId: number;
    handle: HTMLElement;
    start: Position;
    point: Position;
}
export async function mountShell(onDispose: () => void = () => { }): Promise<() => void> {
    const root = document.createElement('div');
    root.popover = 'manual';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Canvas controls');
    root.setAttribute('aria-busy', 'false');
    root.style.cssText = 'all:initial;position:fixed;inset:auto;margin:0;padding:0;border:0;border-radius:0;background:#fffaf4;box-shadow:0 6px 30px #2223;overflow:hidden;';
    const shadow = root.attachShadow({ mode: 'closed' }), frame = document.createElement('iframe'), sheet = document.createElement('style');
    sheet.textContent = styles;
    shadow.append(sheet, frame);
    frame.src = chrome.runtime.getURL('overlay/index.html');
    frame.title = 'Shared pixel canvas';
    frame.referrerPolicy = 'no-referrer';
    const announcement = document.createElement('span');
    announcement.className = 'announcement';
    announcement.setAttribute('role', 'status');
    shadow.append(announcement);
    let position: Position = { x: 1, y: 1 }, disposed = false, client: RoomRuntimeClient | null = null, drag: Drag | null = null, writing = false;
    const viewport = () => ({ width: innerWidth, height: innerHeight });
    const place = () => {
        const value = placement(position, viewport());
        root.style.left = `${value.x}px`;
        root.style.top = `${value.y}px`;
        root.style.width = `${value.width}px`;
        root.style.height = `${value.height}px`;
    };
    const end = (cancel: boolean) => {
        const previous = drag;
        drag = null;
        if (!previous)
            return;
        frame.style.pointerEvents = '';
        try {
            previous.handle.releasePointerCapture(previous.pointerId);
        }
        catch { /* Detached/cancelled capture is already released. */ }
        if (cancel) {
            position = previous.start;
            place();
        }
        else
            void save(position, previous.start);
    };
    const resize = () => { end(true); place(); };
    const blur = () => end(true);
    const dispose = () => {
        if (disposed)
            return;
        disposed = true;
        end(true);
        root.remove();
        window.removeEventListener('resize', resize);
        window.visualViewport?.removeEventListener('resize', resize);
        window.removeEventListener('blur', blur);
        client?.close();
        onDispose();
    };
    async function save(next: Position, previous: Position): Promise<void> {
        if (!client || disposed || writing)
            return;
        writing = true;
        root.setAttribute('aria-busy', 'true');
        try {
            const result = await client.request('preferences.commit', { target: 'position', position: next });
            if (!result.outcome.ok)
                throw new Error('Position unavailable');
            const saved = object({ position: validatePosition })(result.outcome.result);
            if (!disposed) {
                position = saved.position;
                place();
                announcement.textContent = 'Canvas position saved';
            }
        }
        catch {
            if (!disposed) {
                position = previous;
                place();
                announcement.textContent = 'Canvas position could not be saved';
            }
        }
        finally {
            writing = false;
            if (!disposed)
                root.setAttribute('aria-busy', 'false');
        }
    }
    for (const edge of ['top', 'right', 'bottom', 'left']) {
        const handle = document.createElement('button');
        handle.type = 'button';
        handle.className = `edge ${edge}`;
        handle.setAttribute('aria-label', `Move canvas from ${edge} edge; use arrow keys`);
        handle.addEventListener('pointerdown', event => {
            if (!event.isTrusted || event.button !== 0 || !event.isPrimary || drag || writing || disposed)
                return;
            event.preventDefault();
            event.stopPropagation();
            // Keep the first pending capture move in this local shell rather than the
            // cross-origin drawing frame. Restore only this retained frame on drag end.
            frame.style.pointerEvents = 'none';
            drag = { pointerId: event.pointerId, handle, start: { ...position }, point: { x: event.clientX, y: event.clientY } };
            try {
                handle.setPointerCapture(event.pointerId);
            }
            catch {
                end(true);
            }
        });
        handle.addEventListener('pointermove', event => {
            if (!event.isTrusted || drag?.pointerId !== event.pointerId)
                return;
            event.preventDefault();
            event.stopPropagation();
            position = dragPosition(drag.start, { x: event.clientX - drag.point.x, y: event.clientY - drag.point.y }, viewport());
            place();
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
            handle.addEventListener(type, event => {
                if (drag?.pointerId !== event.pointerId)
                    return;
                event.preventDefault();
                event.stopPropagation();
                end(type !== 'pointerup');
            });
        handle.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); });
        handle.addEventListener('keydown', event => {
            const delta = { ArrowLeft: { x: -16, y: 0 }, ArrowRight: { x: 16, y: 0 }, ArrowUp: { x: 0, y: -16 }, ArrowDown: { x: 0, y: 16 } }[event.key];
            if (!event.isTrusted || !delta || writing || disposed)
                return;
            event.preventDefault();
            event.stopPropagation();
            const previous = position;
            position = dragPosition(position, delta, viewport());
            place();
            void save(position, previous);
        });
        shadow.append(handle);
    }
    const border = document.createElement('div');
    border.className = 'frame';
    border.setAttribute('aria-hidden', 'true');
    shadow.append(border);
    try {
        const result = await bootstrapShell(message => {
            if (message.type === 'view.place') {
                end(true);
                position = message.payload.position;
                place();
            }
            if (message.type === 'view.revoke')
                dispose();
        }, dispose);
        client = result.client;
        if (disposed) {
            client.close();
            return dispose;
        }
        position = result.position;
        place();
        frame.addEventListener('load', () => {
            if (!disposed)
                frame.contentWindow?.postMessage({ v: 2, type: 'view.bootstrap', messageNo: 1, mountCapability: result.mountCapability }, chrome.runtime.getURL('').replace(/\/$/, ''));
        }, { once: true });
        document.documentElement.append(root);
        root.showPopover();
        window.addEventListener('resize', resize);
        window.visualViewport?.addEventListener('resize', resize);
        window.addEventListener('blur', blur);
    }
    catch {
        dispose();
    }
    return dispose;
}
