import { useRef, useState } from 'react';
import { ArrowUpRight, CreditCard } from 'lucide-react';

// Opens only the existing customer's hosted account portal. No checkout or change is submitted.
export function AccountBilling() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function open() {
    if (lock.current) return;
    lock.current = true;
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/billing', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'portal' }),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      const url = new URL(data.url);
      if (url.origin !== 'https://billing.stripe.com' || url.username || url.password) throw Error();
      location.assign(url.href);
    } catch {
      setError('Couldn’t open your billing portal. Try again or see Billing & refunds.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="vp-links">
      <button className="soft" type="button" disabled={busy} onClick={open}>
        <CreditCard /> {busy ? 'Opening billing…' : 'Manage billing'} <ArrowUpRight />
      </button>
      <small>View invoices or manage an existing subscription on Stripe.</small>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
