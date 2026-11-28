// Type declaration only; executable instrumentation is private overlay-probe.txt.
declare global {
  var __fluffyvasTestOverlay: (() => { retainedCanvas: boolean; retainedStateCanvas: boolean; pendingCells: number; renderedCanvases: number }) & {
    revision(): number;
    draw(cells: { index: number; color: number }[]): Promise<{ accepted: boolean; code: string; admittedAt: number }>;
  };
}
export {};
