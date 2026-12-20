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
    .slice(0, tier === 'standard' ? 1 : tier === 'plus' ? 10 : 0)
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
    'Cloud AI · included OpenAI key',
  ],
  standard: [
    'Everything in Free',
    'Cloud AI · GPT via OpenAI',
    'Code Pro · Review, optimize & document',
    'Trading · FX & topic tracking',
    '25 prompts · 1 profile',
    'Sync tools & export chats',
  ],
  plus: [
    'Everything in Standard',
    'Longer cloud replies · 4× daily messages',
    'Trading Plus · 90-day charts',
    'FX comparison & CSV exports',
    '100 prompts · 10 profiles',
    'Project folders and exports',
    'Branch from any reply',
    'Export all chats at once',
  ],
};
const labels = {
  free: 'For everyday questions.',
  standard: 'For coding and research.',
  plus: 'For deeper market analysis.',
};
const icons = { free: Layers3, standard: Sparkles, plus: Star };
type State = ReturnType<typeof usePlans>;
function Ridge({ tier }: { tier: Tier }) {
  const peak = tier === 'plus' ? 83 : tier === 'standard' ? 65 : 44;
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
        {['Direct', 'Polished', 'Playful'].slice(0, tier === 'plus' ? 3 : 1).map((v, i) => (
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
        {tier === 'plus'
          ? 'Plus adds ten profiles, project folders, chat branches and project exports.'
          : 'Standard lets you save one custom voice and 25 reusable prompts.'}{' '}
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
      standard: (a.prices.standard / 100).toFixed(2),
      plus: (a.prices.plus / 100).toFixed(2),
    });
  const [loading, setLoading] = useState(''),
    [error, setError] = useState('');
  useEffect(() => {
    if (!edit)
      update({
        standard: (a.prices.standard / 100).toFixed(2),
        plus: (a.prices.plus / 100).toFixed(2),
      });
  }, [a.prices.standard, a.prices.plus, edit]);
  async function act(what: Paid | 'portal' | 'pricing', target?: Tier) {
    if (loading) return;
    setLoading(what);
    setError('');
    try {
      const action =
        what === 'pricing'
          ? {
              action: what,
              standard: Math.round(+prices.standard * 100),
              plus: Math.round(+prices.plus * 100),
            }
          : what === 'portal'
            ? {
                action: what,
                target,
                amount: target && target !== 'free' ? a.prices[target] : undefined,
              }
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
  const [checks, count] = useState(0);
  useEffect(() => {
    if (result !== 'success' || a.tier !== 'free' || checks >= 5) return;
    let live = true;
    const timer = setTimeout(async () => {
      await refresh(true);
      if (live) count((v) => v + 1);
    }, 3000);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [result, a.tier, checks]);
  if (result === 'success' && !a.issue && !problem)
    return (
      <Modal title="Membership" close={close}>
        <div className="verify" role="status">
          {a.tier === 'free' ? (
            <>
              {checks < 5 && <LoaderCircle className="verifySpin" />}
              <h2>{checks < 5 ? 'Confirming with Stripe…' : 'Payment still pending'}</h2>
              <p>Access starts after payment verification. You can close this window.</p>
              <button className="soft" onClick={() => refresh(true)}>
                Check status
              </button>
            </>
          ) : (
            <>
              <Check />
              <h2>{names[a.tier]} is active</h2>
              <p>Code Pro and Trading are ready. Connect your own AI keys in Settings → Connect.</p>
              <button className="solid" onClick={close}>
                Open workspace
              </button>
            </>
          )}
        </div>
      </Modal>
    );
  if (demo)
    return (
      <Modal title={brand + ' plans'} close={close}>
        <Sample tier={demo} back={() => setDemo(null)} />
      </Modal>
    );
  if (setup && (!a.stripeSetup || !a.canConnect || problem))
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
          ) : !a.stripeSetup ? (
            <>
              <p>You’re signed in, but this login doesn’t have billing administrator access.</p>
              {a.accountRef && (
                <div className="info">
                  <strong>Account reference</strong>
                  <p>
                    <code
                      style={{
                        userSelect: 'all',
                        overflowWrap: 'anywhere',
                        letterSpacing: '.03em',
                      }}
                    >
                      {a.accountRef}
                    </code>
                  </p>
                  <p className="small">
                    This identifies your login for the site owner. It doesn’t grant access. Never
                    share your Stripe key in a message.
                  </p>
                </div>
              )}
            </>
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
  if (setup && a.stripeSetup && a.canConnect)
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
    if (a.included)
      return (
        <button className="tier-action selected" onClick={close}>
          {t === 'plus' ? 'Owner · Plus included' : 'Included with Plus'}
        </button>
      );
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
        onClick={() => (manage ? act('portal', t) : act(t))}
      >
        {loading === (manage ? 'portal' : t) && <LoaderCircle size={16} className="spin" />}
        {manage ? (t === 'free' ? 'Cancel to Free' : 'Switch to ' + names[t]) : 'Get ' + names[t]}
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
            {(['standard', 'plus'] as const).map((t) => (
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
                  : 'Checkout is off. Complete Stripe activation and save a restricted key as STRIPE_SECRET_KEY in hosting secrets, then redeploy.'}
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
          {!a.admin && a.stripeSetup && a.canConnect && !a.available && (
            <div className="billingAdmin plan-owner">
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
            </div>
          )}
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
                  <button onClick={() => previewPlan('standard')}>Preview Standard</button>
                  <button onClick={() => previewPlan('plus')}>Preview Plus</button>
                </>
              )}
            </div>
          )}
          <div className="plan-intro">
            <h3>Find your fit</h3>
            <p>Choose your workspace. Switch or cancel anytime.</p>
          </div>
          {(a.issue || problem) && (
            <div className="billing-note">
              {problem || 'Unable to verify the latest payment status.'}{' '}
              <button onClick={() => refresh(true)}>Refresh</button>
            </div>
          )}
          {result === 'cancel' && (
            <div className="billing-note">You left checkout. Your plan hasn’t changed.</div>
          )}
          {a.test && (
            <div className="billing-note">Stripe test mode · Only the owner can test checkout.</div>
          )}
          {a.included && a.managed && (
            <p>
              Complimentary Plus is active. Manage any separate paid subscription below to stop
              renewals.
            </p>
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
                    {t === 'standard' && <span>Recommended</span>}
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
          <details className="planGuide">
            <summary>Compare tools &amp; understand plan changes</summary>
            <p>
              <b>Standard</b> · Cloud AI with GPT via OpenAI, plus Code Pro: review a pasted file
              for edge cases, plan a refactor, optimize a slow function, generate tests or write
              reference docs for it. Save reusable prompts and a coding profile. Follow a research
              topic and chart 30 days of daily currency rates.
            </p>
            <p>
              <b>Plus</b> · Everything in Standard with longer cloud replies, more daily messages,
              project folders, chat branches, project exports and 90-day currency charts with CSV
              downloads.
            </p>
            <p>
              Stripe shows any prorated amount before you confirm a paid switch. Cancel to Free at
              the end of your billing period. Export paid work first. Provider usage is separate
              from Veyra membership.
            </p>
          </details>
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
              href="/legal.html"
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
                ? 'Paid plans renew monthly in USD. Standard or Plus can be switched in Stripe.'
                : 'Preview paid features for free while checkout is paused.'}{' '}
              ¹ Cloud AI uses the site’s OpenAI key. Other providers use your own keys.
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
