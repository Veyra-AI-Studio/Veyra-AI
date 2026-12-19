export const tiers = ['free', 'pro', 'max'] as const;
export type Tier = (typeof tiers)[number];
export type Paid = Exclude<Tier, 'free'>;
export const names = { free: 'Free', pro: 'Pro', max: 'Max' };
export const limits = {
  free: { prompt: 0, profile: 0 },
  pro: { prompt: 25, profile: 1 },
  max: { prompt: 100, profile: 10 },
};
export type Prices = { pro: number; max: number };
export const defaultsUSD: Prices = { pro: 999, max: 1999 };
export const dollars = (cents: number) => '$' + (cents / 100).toFixed(cents % 100 ? 2 : 0);
export type Item = { id: string; title: string; content: string; kind: 'prompt' | 'profile' };
export type Account = {
  included?: boolean;
  tier: Tier;
  admin: boolean;
  loggedIn: boolean;
  prices: Prices;
  available: boolean;
  test: boolean;
  hasCustomer: boolean;
  managed: boolean;
  cancel: boolean;
  end: number;
  status: string;
  issue: boolean;
  signin: string;
  stripeSetup?: boolean;
  accountRef?: string;
  webhook?: boolean;
  canConnect?: boolean;
};
export const initial: Account = {
  tier: 'free',
  admin: false,
  loggedIn: false,
  prices: defaultsUSD,
  available: false,
  test: false,
  hasCustomer: false,
  managed: false,
  cancel: false,
  end: 0,
  status: 'none',
  issue: false,
  signin: '',
};
