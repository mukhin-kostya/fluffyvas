import type { Position } from '../protocol/model.js';
export const FRAME_WIDTH = 280, FRAME_HEIGHT = 432, HANDLE_SIZE = 6;
export const SHELL_WIDTH = FRAME_WIDTH + 2 * HANDLE_SIZE, SHELL_HEIGHT = FRAME_HEIGHT + 2 * HANDLE_SIZE;
export interface Viewport {
    width: number;
    height: number;
}
export interface Geometry {
    x: number;
    y: number;
    width: number;
    height: number;
    compact: boolean;
}
const clamp = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
export function placement(position: Position, viewport: Viewport): Geometry {
    const width = Math.max(0, Math.min(SHELL_WIDTH, viewport.width)), height = Math.max(0, Math.min(SHELL_HEIGHT, viewport.height));
    return { x: Math.max(0, viewport.width - width) * clamp(position.x), y: Math.max(0, viewport.height - height) * clamp(position.y),
        width, height, compact: width < SHELL_WIDTH || height < SHELL_HEIGHT };
}
export function fromPixels(point: Position, viewport: Viewport, previous: Position = { x: 1, y: 1 }): Position {
    const rect = placement(previous, viewport), dx = viewport.width - rect.width, dy = viewport.height - rect.height;
    return { x: dx > 0 ? clamp(point.x / dx) : clamp(previous.x), y: dy > 0 ? clamp(point.y / dy) : clamp(previous.y) };
}
export function dragPosition(start: Position, delta: Position, viewport: Viewport): Position {
    const base = placement(start, viewport);
    return fromPixels({ x: base.x + delta.x, y: base.y + delta.y }, viewport, start);
}
