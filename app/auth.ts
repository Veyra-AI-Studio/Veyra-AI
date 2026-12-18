import { AsyncLocalStorage } from 'node:async_hooks';
export const current = new AsyncLocalStorage<string>();
export const getUser = async () => (current.getStore() ? { userId: current.getStore()! } : null);
export const signInPath = () => '';
