import { AsyncLocalStorage } from 'node:async_hooks';
export const current = new AsyncLocalStorage<string>();
// Display-only identity from a validated server session, never a browser-supplied alias.
export const currentUsername = new AsyncLocalStorage<string>();
export const getUser = async () => (current.getStore() ? { userId: current.getStore()! } : null);
export const signInPath = () => '';
