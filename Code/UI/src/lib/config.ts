/** Backend address. The backend runs on the same PC as the UI. Override at build time with NEXT_PUBLIC_API_BASE. */
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://127.0.0.1:8000';

/** How often the screens ask the backend for fresh values (ms). */
export const POLL_MS = 1000;
