'use client';
import { useState, useEffect } from 'react';
import {
  Check,
  Star,
  Layers3,
  Sparkles,
  Settings2,
  LoaderCircle,
  ShieldCheck,
  Eye,
  ArrowUpRight,
} from 'lucide-react';
import {
  initial,
  type Account,
  type Tier,
  type Item,
  type Paid,
  names,
  tiers,
  dollars,
} from './plans';
import { Modal } from './parts';

export function usePlans() {
  const [account, set] = useState<Account>(initial),
    [items, setItems] = useState<Item[]>([]);
  const [problem, report] = useState(''),
    [libraryError, issue] = useState(''),
    [preview, previewAs] = useState<Tier | null>(null);
  const tier = account.admin && preview ? preview : account.tier;
  const [profileId, choose] = useState('');
  const profile = items
    .filter((v) => v.kind === 'profile')
    .slice(0, tier === 'pro' ? 1 : tier === 'max' ? 10 : 0)
    .find((v) => v.id === profileId);
  async function refresh(sync = false) {
    try {
      const r = await fetch('/api/billing' + (sync ? '?refresh=1' : ''), { cache: 'no-store' });
      if (!r.ok) throw Error();
      const data = (await r.json()) as Account;
      set(data);
      report('');
      return data;
    } catch {
      report('Couldn’t check your plan. Try refreshing.');
      return null;
    }
  }
  useEffect(() => {
    const onFocus = () => {
      void refresh();
    };
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') onFocus();
    }, 180000);
    void refresh(new URLSearchParams(location.search).has('plans'));
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, []);
  useEffect(() => {
    let valid = true;
    setItems([]);
    issue('');
    choose('');
    if (tier !== 'free')
      fetch('/api/library', {
        cache: 'no-store',
        headers: preview ? { 'x-plan-preview': preview } : {},
      })
        .then(async (r) => {
          if (!r.ok) throw Error();
          const data = (await r.json()) as { items: Item[] };
          if (valid) setItems(data.items);
        })
        .catch(() => {
          if (valid) issue('Couldn’t load your saved tools. Try refreshing.');
        });
    return () => {
      valid = false;
    };
  }, [tier, preview]);
  return {
    account,
    items,
    setItems,
    preview,
    previewAs,
    tier,
    profile,
    choose,
    problem,
    libraryError,
    refresh,
  };
}

const features = {
  free: [
    'Unlimited on-device chat',
    '9 built-in prompts',
    'Saved replies and chat history',
    'Text and code attachments',
  ],
  pro: [
    'Everything in Free',
    '25 personal prompts',
    '1 custom assistant profile',
    'Tools synced across devices',
    'Individual chat exports',
  ],
  max: [
    'Everything in Pro',
    '100 personal prompts',
    '10 custom assistant profiles',
    'Project folders and exports',
    'Branch from any reply',
    'Export all chats at once',
  ],
};
const labels = {
  free: 'For everyday questions.',
  pro: 'For your daily workflow.',
  max: 'For multiple projects and voices.',
};
const icons = { free: Layers3, pro: Sparkles, max: Star };
type State = ReturnType<typeof usePlans>;
function Ridge({ tier }: { tier: Tier }) {
  const peak = tier === 'max' ? 83 : tier === 'pro' ? 65 : 44;
  return (
    <svg className="ridge" aria-hidden="true" viewBox="0 0 300 105" preserveAspectRatio="none">
      <circle cx="229" cy={102 - peak} r="16" fill="currentColor" opacity=".38" />
      {Array.from({ length: 22 }, (_, i) => (
        <path
          key={i}
          fill="none"
          stroke="currentColor"
          opacity={0.66 - i * 0.025}
          strokeWidth=".9"
          d={`M-10 ${76 + i * 2} Q44 ${52 + i * 3} 100 ${76 + i} T193 ${100 - peak * 0.56 + i * 2} T315 ${88 + i * 1.4}`}
        />
      ))}
      {Array.from({ length: 16 }, (_, i) => (
        <path
          key={i}
          fill="none"
          stroke="currentColor"
          strokeWidth=".8"
          opacity=".44"
          d={`M-4 ${53 + i * 3} C100 ${120 + i * 2} 177 ${88 + i * 2} 309 ${52 + i * 3}`}
        />
      ))}
    </svg>
  );
}
function Sample({ tier, back }: { tier: Paid; back: () => void }) {
  const [voice, setVoice] = useState(0),
    [topic, setTopic] = useState('our new collection');
  const subject = topic.trim() || 'our new collection';
  const lines = [
    'Just dropped: ' + subject + '. Take a look.',
    'Meet ' + subject + '. Thoughtfully designed for everyday life.',
    'Say hello to ' + subject + ' ✨ Which one is your favorite?',
  ];
  return (
    <div className="form">
      <h3>{names[tier]} · Profile preview</h3>
      <p className="small">
        Try a sample launch caption. These examples stay in this window and won’t start a
        subscription.
      </p>
      <label>
        What are you launching?
        <input maxLength={80} value={topic} onChange={(e) => setTopic(e.target.value)} />
      </label>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {['Direct', 'Polished', 'Playful'].slice(0, tier === 'max' ? 3 : 1).map((v, i) => (
          <button
            key={v}
            className={i === voice ? 'solid' : 'soft'}
            aria-pressed={i === voice}
            onClick={() => setVoice(i)}
          >
            {v}
          </button>
        ))}
      </div>
      <p className="info" aria-live="polite" style={{ overflowWrap: 'anywhere' }}>
        {lines[voice]}
      </p>
      <p className="small">
        {tier === 'max'
          ? 'Max adds ten profiles, project folders, chat branches and project exports.'
          : 'Pro lets you save one custom voice and 25 reusable prompts.'}{' '}
        Checkout is paused.
      </p>
      <button className="soft" onClick={back}>
        Back to plans
      </button>
    </div>
  );
}
export function Plans({
  state,
  brand,
  close,
  result,
  alert,
}: {
  state: State;
  brand: string;
  result: string;
  close: () => void;
  alert: (s: string) => void;
}) {
  const { account: a, preview, previewAs, refresh, problem } = state;
  const [demo, setDemo] = useState<Paid | null>(null);
  const [setup, setSetup] = useState(result === 'stripe');
  const [edit, setEdit] = useState(false),
    [prices, update] = useState({
      pro: (a.prices.pro / 100).toFixed(2),
      max: (a.prices.max / 100).toFixed(2),
    });
  const [loading, setLoading] = useState(''),
    [error, setError] = useState('');
  useEffect(() => {
    if (!edit)
      update({ pro: (a.prices.pro / 100).toFixed(2), max: (a.prices.max / 100).toFixed(2) });
  }, [a.prices.pro, a.prices.max, edit]);
  async function act(what: Paid | 'portal' | 'pricing') {
    if (loading) return;
    setLoading(what);
    setError('');
    try {
      const action =
        what === 'pricing'
          ? { action: what, pro: Math.round(+prices.pro * 100), max: Math.round(+prices.max * 100) }
          : what === 'portal'
            ? { action: what }
            : { action: 'checkout', tier: what, amount: a.prices[what] };
      const r = await fetch('/api/billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action),
      });
      const data = (await r.json()) as { error?: string; url?: string };
      if (!r.ok) throw Error(data.error || 'Please try again.');
      if (what === 'pricing') {
        await refresh();
        setEdit(false);
        alert('Monthly prices saved');
        return;
      }
      if (!data.url || !/^https:\/\/(billing|checkout)\.stripe\.com\//.test(data.url))
        throw Error('Couldn’t open Stripe.');
      location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try again later.');
    } finally {
      setLoading('');
    }
  }
  const previewPlan = (t: Tier | null) => {
    previewAs(t);
    alert(t ? 'Previewing ' + names[t] + ' · No charge' : 'Preview ended');
    close();
  };
  if (demo)
    return (
      <Modal title={brand + ' plans'} close={close}>
        <Sample tier={demo} back={() => setDemo(null)} />
      </Modal>
    );
  if (setup && (!a.admin || !a.canConnect || problem))
    return (
      <Modal title="Stripe setup" close={close}>
        <div className="form">
          {problem ? (
            <>
              <p role="alert">{problem}</p>
              <button className="soft" onClick={() => refresh(true)}>
                Try again
              </button>
            </>
          ) : !a.loggedIn ? (
            <p role="status">Checking your sign-in and owner access…</p>
          ) : !a.admin ? (
            <p>
              Sign in with the admin username for this installation. Close the browser session first
              if it has saved another login.
            </p>
          ) : (
            <p>
              {a.available
                ? 'Stripe is already configured.'
                : !a.webhook
                  ? 'The webhook signing secret is missing.'
                  : 'Check server key and encrypted storage settings in hosting.'}
            </p>
          )}
          <button className="plain" onClick={() => setSetup(false)}>
            View plans
          </button>
        </div>
      </Modal>
    );
  if (setup && a.admin && a.canConnect)
    return (
      <Modal title="Connect Stripe" close={close}>
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (loading) return;
            const form = e.currentTarget;
            const key = new FormData(form).get('stripe');
            form.reset();
            setLoading('connect');
            setError('');
            try {
              const r = await fetch('/api/billing', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'connect', key }),
              });
              if (!r.ok) throw Error(((await r.json()) as { error: string }).error);
              const fresh = await refresh();
              if (!fresh?.available) throw Error('Saved. Reopen Plans to check activation.');
              setSetup(false);
              setEdit(false);
              alert('Live checkout enabled');
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Connection failed.');
            } finally {
              setLoading('');
            }
          }}
        >
          <p>
            Use a{' '}
            <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noreferrer">
              restricted live key
            </a>{' '}
            for this Stripe account. The server encrypts it before storage.
          </p>
          <p className="small">
            Allow reading the account, subscriptions and invoices. Allow managing customers,
            products, prices, Checkout sessions and the billing portal.
          </p>
          <label>
            Restricted key
            <input
              type="password"
              autoComplete="off"
              required
              name="stripe"
              placeholder="rk_live_…"
              pattern="rk_live_[a-zA-Z0-9]+"
            />
          </label>
          <p className="small">
            Connecting opens live subscriptions at the saved monthly prices. This action doesn’t
            charge anyone.
          </p>
          {error && <p className="error">{error}</p>}
          <button className="solid" disabled={!!loading}>
            {loading ? 'Checking Stripe…' : 'Enable live checkout'}
          </button>
          <button
            type="button"
            className="plain"
            onClick={() => {
              setSetup(false);
              setError('');
            }}
          >
            Back
          </button>
        </form>
      </Modal>
    );
  function button(t: Tier) {
    if (t === a.tier)
      return (
        <button type="button" className="tier-action selected" onClick={close}>
          <Check size={16} />
          Current plan
        </button>
      );
    if (!a.available)
      return a.admin ? (
        <button type="button" className="tier-action" onClick={() => previewPlan(t)}>
          <Eye size={16} />
          Preview {names[t]}
        </button>
      ) : (
        <button className="tier-action" onClick={() => (t === 'free' ? close() : setDemo(t))}>
          Preview {names[t]} <ArrowUpRight size={16} />
        </button>
      );
    if (!a.loggedIn)
      return (
        <a className="tier-action" href={a.signin} target="_top">
          Sign in to upgrade
        </a>
      );
    const manage = a.managed || t === 'free';
    return (
      <button
        type="button"
        disabled={!!loading || a.issue}
        className="tier-action"
        onClick={() => act(manage ? 'portal' : t)}
      >
        {loading === (manage ? 'portal' : t) && <LoaderCircle size={16} className="spin" />}
        {manage ? 'Manage in Stripe' : 'Get ' + names[t]}
      </button>
    );
  }
  return (
    <Modal title={edit ? 'Manage plans' : brand + ' plans'} close={close}>
      {edit ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            act('pricing');
          }}
        >
          <h3>Monthly prices in USD</h3>
          <div className="price-inputs">
            {(['pro', 'max'] as const).map((t) => (
              <label key={t}>
                {names[t]}
                <input
                  type="number"
                  min=".50"
                  max="999.99"
                  step=".01"
                  required
                  value={prices[t]}
                  onChange={(e) => update({ ...prices, [t]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <p className="small">
            Changes apply to future checkouts. Existing memberships keep their original price until
            the customer changes plans.
          </p>
          <div className="info">
            <strong>Stripe setup</strong>
            <p>
              {a.webhook ? 'Webhook signing secret saved.' : 'Webhook signing secret required.'}{' '}
              {a.available
                ? a.test
                  ? 'Test checkout is available to the owner.'
                  : 'Checkout enabled.'
                : a.canConnect
                  ? 'Connect a restricted live key to activate checkout.'
                  : 'Checkout is off. Complete Stripe activation and save a restricted key as STRIPE_SECRET_KEY in hosting secrets, then restart.'}
            </p>
            {a.canConnect && (
              <button
                className="soft"
                type="button"
                onClick={() => {
                  setError('');
                  setSetup(true);
                }}
              >
                Connect Stripe
              </button>
            )}
            <p>
              <a href="https://dashboard.stripe.com/" target="_blank" rel="noreferrer">
                Stripe Dashboard
              </a>
            </p>
          </div>
          <div className="row space">
            <button
              className="plain"
              type="button"
              onClick={() => {
                setEdit(false);
                setError('');
              }}
            >
              Back to plans
            </button>
            <button className="solid" disabled={!!loading}>
              Save prices
            </button>
          </div>
          {error && <p className="error">{error}</p>}
        </form>
      ) : (
        <div className="plans-body">
          {a.admin && (
            <div className="plan-owner billingAdmin">
              {a.canConnect && !a.available && (
                <button
                  className="solid"
                  style={{ color: '#17142d' }}
                  onClick={() => {
                    setError('');
                    setSetup(true);
                  }}
                >
                  Connect Stripe
                </button>
              )}
              <button onClick={() => setEdit(true)}>
                <Settings2 size={16} />
                Manage plans
              </button>
              {preview && (
                <button onClick={() => previewPlan(null)}>Exit {names[preview]} preview</button>
              )}
              {a.available && !preview && (
                <>
                  <button onClick={() => previewPlan('pro')}>Preview Pro</button>
                  <button onClick={() => previewPlan('max')}>Preview Max</button>
                </>
              )}
            </div>
          )}
          <div className="plan-intro">
            <h3>Find your fit</h3>
            <p>
              Start with free chat. Add saved prompts, custom voices and exports when you need them.
            </p>
          </div>
          {(a.issue || problem) && (
            <div className="billing-note">
              {problem || 'Unable to verify the latest payment status.'}{' '}
              <button onClick={() => refresh(true)}>Refresh</button>
            </div>
          )}
          {result === 'success' && !a.issue && (
            <div className="billing-note">
              {a.tier !== 'free' ? (
                names[a.tier] + ' is active.'
              ) : (
                <>
                  Waiting for Stripe to confirm payment.{' '}
                  <button onClick={() => refresh(true)}>Check status</button>
                </>
              )}
            </div>
          )}
          {result === 'cancel' && (
            <div className="billing-note">You left checkout. Your plan hasn’t changed.</div>
          )}
          {a.test && (
            <div className="billing-note">Stripe test mode · Only the owner can test checkout.</div>
          )}
          {a.managed && (
            <div className="billing-note row space">
              <span>
                {a.tier === 'free'
                  ? 'Check your payment details.'
                  : (a.cancel ? 'Access ends ' : 'Current period ends ') +
                    new Date(a.end * 1000).toLocaleDateString()}
              </span>
              <button disabled={!!loading} onClick={() => act('portal')}>
                Manage billing
              </button>
            </div>
          )}
          <div className="tiers">
            {tiers.map((t) => {
              const Icon = icons[t];
              return (
                <section key={t} className={'tier ' + t}>
                  <Ridge tier={t} />
                  <div className="tier-title">
                    <Icon size={21} />
                    <h3>{names[t]}</h3>
                    {t === 'pro' && <span>Recommended</span>}
                  </div>
                  <p className="tier-desc">{labels[t]}</p>
                  <div className="price">
                    {t === 'free' ? '$0' : dollars(a.prices[t])}
                    <small>/ month</small>
                  </div>
                  {button(t)}
                  <ul>
                    {features[t].map((f) => (
                      <li key={f}>
                        <Check size={15} />
                        {f}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div style={{ textAlign: 'center', fontSize: 14, marginTop: 14 }}>
            <a
              style={{ textDecoration: 'underline' }}
              target="_blank"
              rel="noreferrer"
              href="https://veyra-ai-studio.viridmap32.chatgpt.site/legal.html"
            >
              Legal &amp; privacy
            </a>{' '}
            ·{' '}
            <a target="_blank" rel="noreferrer" href="/billing.html">
              Cancellation &amp; refunds
            </a>
          </div>
          <div className="plan-hint">
            {a.available ? <ShieldCheck size={17} /> : <Eye size={17} />}
            <span>
              {a.available
                ? 'Paid plans renew monthly in USD. View invoices, switch plans or cancel in Stripe.'
                : 'Preview paid features for free while checkout is paused.'}{' '}
              All plans use the same on-device AI.
            </span>
          </div>
          {!a.loggedIn && !a.available && a.signin && (
            <div className="plan-owner">
              <a href={a.signin} target="_top">
                Sign in
              </a>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
