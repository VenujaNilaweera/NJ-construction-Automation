// Optional Electron preload bridge (contextBridge.exposeInMainWorld('njDesktop', …)). Absent in the browser.
export {};
declare global { interface Window { njDesktop?: { minimize(): void; toggleMaximize(): void; close(): void } } }
