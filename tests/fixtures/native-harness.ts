// This entry is bundled only into .test-build, never the installed extension.
Object.defineProperty(globalThis, '__fluffyvasTest', {
  value: Object.freeze({ ready: true }), writable: false, configurable: false,
});
export {};
