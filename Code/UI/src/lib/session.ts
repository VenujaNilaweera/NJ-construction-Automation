'use client';
// The login of this PC. The backend decides what is allowed and when it locks (Settings > Security); this only remembers the
// token, so closing the window (which stops the screen to save resources) does not log the user out.
const KEY = 'nj-session';
export const getToken = () => (typeof window === 'undefined' ? '' : window.localStorage.getItem(KEY) ?? '');
export const setToken = (token: string) => (token ? window.localStorage.setItem(KEY, token) : window.localStorage.removeItem(KEY));

let openDialog: (() => Promise<boolean>) | undefined;
/** LoginDialog registers itself here. */
export const onLoginNeeded = (open: typeof openDialog) => { openDialog = open; };
/** Ask for the PIN. False = cancelled. */
export const askLogin = () => openDialog?.() ?? Promise.resolve(false);
