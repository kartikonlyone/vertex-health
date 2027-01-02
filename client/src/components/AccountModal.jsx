import { useEffect, useState } from 'react';
import { ChevronDown, Crown, FileText, KeyRound, LogIn, LogOut, Mail, RotateCcw, Star, UserPlus } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Modal, Pager, Spinner, StarPicker, StatusChip, toast, usePaged } from './ui';
import BillModal from './BillModal';
import { effQty, fmtDate, inr } from '../utils';

export default function AccountModal({ onClose, products, config }) {
  const auth = useAuth(); const cart = useCart();
  const [data, setData] = useState(null); const [busy, setBusy] = useState(false); const [showPw, setShowPw] = useState(false);
  const [open, setOpen] = useState(null); const [bill, setBill] = useState(null); const [rate, setRate] = useState(null);

  const load = async () => {
    setBusy(true);
    try { setData(await api.customerOrders(auth.user.phone, auth.ctoken)); }
    catch (e) { if (e.status === 401) { auth.logout(); toast('Your session expired. Please sign in again.', 'err'); } else toast(e.message, 'err'); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (auth.loggedIn) load(); }, [auth.loggedIn]); // eslint-disable-line
  const pgo = usePaged(data?.orders || [], 5, data?.orders?.length);

  const reorder = (o) => {
    let added = 0, skipped = 0;
    o.items.forEach((i) => { const p = products.find((x) => x.id === i.product_id && x.stock_qty > 0); if (p) { cart.add(p, i.qty); added++; } else skipped++; });
    toast(added ? `${added} item(s) added to cart${skipped ? `, ${skipped} unavailable` : ''}` : 'These items are currently unavailable', added ? 'ok' : 'err');
    if (added) { onClose(); cart.setOpen(true); }
  };

  if (!auth.loggedIn) return <Modal title="My Account & Bills" onClose={onClose}><AuthForms config={config} /></Modal>;

  const prof = data?.profile;
  return (
    <Modal title="My Account & Bills" onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-brand to-emerald-600 p-4 text-white">
          <div>
            <div className="text-xs text-teal-100">+91 {auth.user.phone}</div><div className="text-lg font-bold">{auth.user.name}</div>
            {prof?.is_member ? <div className="mt-1 flex items-center gap-1 text-sm"><Crown size={14} />VIP {prof.membership_plan} · valid till {fmtDate(prof.membership_expiry)}</div>
              : prof?.pending_plan ? <div className="mt-1 text-sm text-teal-50">VIP pass “{prof.pending_plan.plan_name}” activates after your order is delivered and paid</div>
              : <div className="mt-1 text-sm text-teal-50">Not a VIP member yet</div>}
          </div>
          <div className="flex flex-col gap-1.5"><button onClick={() => { auth.logout(); onClose(); }} className="btn !bg-white/15 !px-3 text-white hover:!bg-white/25"><LogOut size={15} />Sign out</button>
            <button onClick={() => setShowPw((v) => !v)} className="btn !bg-white/15 !px-3 text-white hover:!bg-white/25"><KeyRound size={15} />Change password</button></div>
        </div>
        {showPw && <ChangePasswordForm onDone={() => setShowPw(false)} />}
        {!auth.user.email_masked && !showPw && <RecoveryEmailForm />}

        {!data || busy ? <div className="py-8"><Spinner /></div> : data.orders.length === 0 ? <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">No orders yet.</p> : (
          <>
            {pgo.items.map((o) => (
              <div key={o.id} className="rounded-2xl border border-slate-100">
                <button onClick={() => setOpen(open === o.id ? null : o.id)} className="flex w-full items-center justify-between gap-3 p-3 text-left">
                  <div><div className="text-sm font-bold">#{o.order_number}</div><div className="text-xs text-slate-500">{fmtDate(o.created_at)} · {o.items.length} item(s)</div></div>
                  <div className="flex items-center gap-2"><StatusChip s={o.order_status} /><b className="text-sm">{inr(o.total_payable)}</b><ChevronDown size={16} className={`transition ${open === o.id ? 'rotate-180' : ''}`} /></div>
                </button>
                {open === o.id && (
                  <div className="border-t border-slate-100 p-3">
                    <ul className="space-y-1 text-sm">{o.items.map((i, n) => {
                      const rej = i.item_status === 'Rejected';
                      return <li key={n} className="flex justify-between"><span className={rej ? 'text-slate-400 line-through' : ''}>{i.product_name} × {rej ? i.qty : effQty(i)}{rej && <span className="ml-1 text-[10px] font-bold text-rose-500">NOT DELIVERED</span>}</span><span className="font-semibold">{inr(i.unit_sold_price * effQty(i))}</span></li>;
                    })}</ul>
                    <p className="mt-2 text-xs text-slate-500">Delivery: {fmtDate(o.delivery_date)}, {o.delivery_slot} · Payment: {o.payment_status}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button onClick={() => setBill(o)} className="btn-outline !py-2"><FileText size={15} />View / Download Bill (PDF)</button>
                      <button onClick={() => reorder(o)} className="btn-outline !py-2"><RotateCcw size={15} />Reorder</button>
                      {o.order_status === 'Delivered' && <button onClick={() => setRate(o)} className="btn !bg-amber-50 !py-2 text-amber-700 hover:!bg-amber-100"><Star size={15} />Rate Product</button>}
                    </div>
                  </div>)}
              </div>))}
            <Pager {...pgo.pager} />
          </>
        )}
      </div>
      {bill && <BillModal order={bill} store={config} onClose={() => setBill(null)} />}
      {rate && <RateModal order={rate} onClose={() => setRate(null)} />}
    </Modal>
  );
}

const fail = (er) => (er?.message || 'Something went wrong');

function AuthForms({ config }) {
  const auth = useAuth();
  const [tab, setTab] = useState('login'); const [forgot, setForgot] = useState(false);
  const [f, setF] = useState({ name: '', phone: auth.phone || '', password: '', email: '', order_number: '' });
  const [needOrder, setNeedOrder] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: k === 'phone' ? e.target.value.replace(/\D/g, '') : e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (tab === 'login') await auth.login(f.phone, f.password); else await auth.register(f);
      toast(tab === 'login' ? 'Signed in' : 'Account created');
    } catch (er) { setErr(fail(er)); if (er.data?.need_order_number) setNeedOrder(true); } finally { setBusy(false); }
  };
  const ok = f.phone.length === 10 && f.password.length >= (tab === 'login' ? 1 : 6) && (tab === 'login' || f.name.trim().length >= 2);
  if (forgot) return <ForgotFlow config={config} phone={f.phone} onBack={() => setForgot(false)} />;
  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-3 py-2">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {[['login', 'Sign in', LogIn], ['register', 'Create account', UserPlus]].map(([k, l, I]) => <button type="button" key={k} onClick={() => { setTab(k); setErr(''); }} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 ${tab === k ? 'bg-white shadow' : 'text-slate-500'}`}><I size={14} />{l}</button>)}
      </div>
      <p className="text-sm text-slate-600">{tab === 'login' ? 'Sign in with your mobile number and password to see your orders, bills and VIP status.' : 'Create a password for your mobile number. Your order history stays private to you.'}</p>
      {tab === 'register' && <div><label className="label">Full name</label><input className="input" value={f.name} onChange={set('name')} autoComplete="name" /></div>}
      <div><label className="label">Mobile number</label><input className="input" inputMode="numeric" maxLength={10} value={f.phone} onChange={set('phone')} placeholder="10-digit mobile number" autoComplete="tel" /></div>
      <div><label className="label">{tab === 'register' ? 'Create password (min 6 characters)' : 'Password'}</label><input type="password" className="input" value={f.password} onChange={set('password')} autoComplete={tab === 'login' ? 'current-password' : 'new-password'} /></div>
      {tab === 'register' && <div><label className="label">Email for password recovery (recommended)</label><input type="email" className="input" value={f.email} onChange={set('email')} placeholder="you@example.com" autoComplete="email" /><p className="mt-1 text-[11px] text-slate-500">Only used to send you a code if you ever forget your password.</p></div>}
      {tab === 'register' && needOrder && <div><label className="label">A previous order number</label><input className="input uppercase" value={f.order_number} onChange={set('order_number')} placeholder="e.g. VH261219AB12" /><p className="mt-1 text-[11px] text-slate-500">You have ordered before with this number. For your security, enter any old order number from your bill or WhatsApp message.</p></div>}
      {err && <p className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
      <button disabled={!ok || busy} className="btn-primary w-full">{busy ? 'Please wait…' : tab === 'login' ? 'Sign in' : 'Create account'}</button>
      {tab === 'login' && <button type="button" onClick={() => setForgot(true)} className="block w-full text-center text-xs font-semibold text-brand underline">Forgot password?</button>}
    </form>
  );
}

/* ---------- Forgot password: the customer recovers the account without any help from the store ---------- */
function ForgotFlow({ config, phone: initial, onBack }) {
  const auth = useAuth();
  const emailOk = config?.email_recovery !== false;
  const [method, setMethod] = useState(emailOk ? 'email' : 'order');
  const [step, setStep] = useState(1); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [info, setInfo] = useState('');
  const [f, setF] = useState({ phone: initial || '', code: '', order_number: '', pincode: '', next: '', again: '' });
  const set = (k) => (e) => setF({ ...f, [k]: ['phone', 'code', 'pincode'].includes(k) ? e.target.value.replace(/\D/g, '') : e.target.value });
  const pwOk = f.next.length >= 6 && f.next === f.again;

  const sendCode = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api.customerForgot(f.phone); setInfo(r.message); setStep(2); } catch (er) { setErr(fail(er)); } finally { setBusy(false); }
  };
  const finish = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (method === 'email') await api.customerReset({ phone: f.phone, code: f.code, new_password: f.next });
      else await api.customerRecoverWithOrder({ phone: f.phone, order_number: f.order_number, pincode: f.pincode, new_password: f.next });
      toast('Password updated. Signing you in…');
      await auth.login(f.phone, f.next);   // signed in straight away
    } catch (er) { setErr(fail(er)); } finally { setBusy(false); }
  };
  const pwFields = (
    <>
      <div><label className="label">New password (min 6 characters)</label><input type="password" className="input" value={f.next} onChange={set('next')} autoComplete="new-password" /></div>
      <div><label className="label">Repeat new password</label><input type="password" className="input" value={f.again} onChange={set('again')} autoComplete="new-password" /></div>
      {f.again && f.next !== f.again && <p className="text-xs text-rose-600">The two passwords do not match.</p>}
    </>
  );
  return (
    <div className="mx-auto max-w-sm space-y-3 py-2">
      <h3 className="flex items-center gap-2 text-base font-bold"><KeyRound size={18} className="text-brand" />Reset your password</h3>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold" role="group">
        <button type="button" onClick={() => { setMethod('email'); setStep(1); setErr(''); }} disabled={!emailOk} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 disabled:opacity-40 ${method === 'email' ? 'bg-white shadow' : 'text-slate-500'}`}><Mail size={13} />Email code</button>
        <button type="button" onClick={() => { setMethod('order'); setStep(1); setErr(''); }} className={`rounded-lg py-2 ${method === 'order' ? 'bg-white shadow' : 'text-slate-500'}`}>Order details</button>
      </div>

      {method === 'email' && step === 1 && (
        <form onSubmit={sendCode} className="space-y-3">
          <p className="text-sm text-slate-600">We will email a 6-digit code to the recovery email saved in your account.</p>
          <div><label className="label">Mobile number</label><input className="input" inputMode="numeric" maxLength={10} value={f.phone} onChange={set('phone')} placeholder="10-digit mobile number" /></div>
          {err && <p className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
          <button disabled={f.phone.length !== 10 || busy} className="btn-primary w-full">{busy ? 'Sending…' : 'Send code'}</button>
          <p className="text-center text-[11px] text-slate-500">No recovery email saved? Use the “Order details” tab.</p>
        </form>)}

      {method === 'email' && step === 2 && (
        <form onSubmit={finish} className="space-y-3">
          <p className="rounded-xl bg-emerald-50 p-2.5 text-sm text-emerald-800">{info}</p>
          <div><label className="label">6-digit code</label><input className="input tracking-[0.4em]" inputMode="numeric" maxLength={6} value={f.code} onChange={set('code')} placeholder="······" autoComplete="one-time-code" /></div>
          {pwFields}
          {err && <p className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
          <button disabled={f.code.length !== 6 || !pwOk || busy} className="btn-primary w-full">{busy ? 'Please wait…' : 'Reset password'}</button>
          <button type="button" onClick={() => { setStep(1); setErr(''); }} className="block w-full text-center text-xs font-semibold text-slate-500 underline">Send a new code</button>
        </form>)}

      {method === 'order' && (
        <form onSubmit={finish} className="space-y-3">
          <p className="text-sm text-slate-600">Enter your mobile number and the details of any order you placed before. You will find the order number on your bill or WhatsApp message.</p>
          <div><label className="label">Mobile number</label><input className="input" inputMode="numeric" maxLength={10} value={f.phone} onChange={set('phone')} placeholder="10-digit mobile number" /></div>
          <div><label className="label">Previous order number</label><input className="input uppercase" value={f.order_number} onChange={set('order_number')} placeholder="e.g. VH261219AB12" /></div>
          <div><label className="label">Delivery pincode of that order</label><input className="input" inputMode="numeric" maxLength={6} value={f.pincode} onChange={set('pincode')} placeholder="6-digit pincode" /></div>
          {pwFields}
          {err && <p className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
          <button disabled={f.phone.length !== 10 || !f.order_number.trim() || f.pincode.length !== 6 || !pwOk || busy} className="btn-primary w-full">{busy ? 'Please wait…' : 'Reset password'}</button>
        </form>)}

      <button type="button" onClick={onBack} className="block w-full text-center text-xs font-semibold text-slate-500 underline">Back to sign in</button>
    </div>
  );
}

function ChangePasswordForm({ onDone }) {
  const auth = useAuth();
  const [f, setF] = useState({ current: '', next: '', again: '' }); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = f.current && f.next.length >= 6 && f.next === f.again;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await auth.changePassword(f.current, f.next); toast('Password updated'); onDone(); } catch (er) { setErr(fail(er)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="text-sm font-bold">Change password</div>
      <div><label className="label">Current password</label><input type="password" className="input" value={f.current} onChange={set('current')} autoComplete="current-password" /></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">New password (min 6 characters)</label><input type="password" className="input" value={f.next} onChange={set('next')} autoComplete="new-password" /></div>
        <div><label className="label">Repeat new password</label><input type="password" className="input" value={f.again} onChange={set('again')} autoComplete="new-password" /></div>
      </div>
      {f.again && f.next !== f.again && <p className="text-xs text-rose-600">The two new passwords do not match.</p>}
      {err && <p className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
      <button disabled={!ok || busy} className="btn-primary w-full">{busy ? 'Saving…' : 'Update password'}</button>
    </form>
  );
}

function RecoveryEmailForm() {
  const auth = useAuth();
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await auth.setEmail(email, pw); toast('Recovery email saved'); } catch (er) { setErr(fail(er)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <div className="flex items-center gap-2 text-sm font-bold text-amber-900"><Mail size={16} />Add a recovery email</div>
      <p className="text-xs text-amber-800">If you ever forget your password, we can email you a code to reset it yourself. Takes 10 seconds.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">Email</label><input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></div>
        <div><label className="label">Your password (to confirm)</label><input type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></div>
      </div>
      {err && <p className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
      <button disabled={!email.includes('@') || !pw || busy} className="btn-primary w-full">{busy ? 'Saving…' : 'Save recovery email'}</button>
    </form>
  );
}

function RateModal({ order, onClose }) {
  const auth = useAuth();
  const [pid, setPid] = useState(order.items.find((i) => i.item_status !== 'Rejected')?.product_id); const [rating, setRating] = useState(5); const [comment, setComment] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { const r = await api.review({ product_id: pid, rating, comment }, auth.ctoken); toast(r.message); onClose(); }
    catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title="Rate your product" onClose={onClose}>
      <div className="space-y-4">
        <div><label className="label">Product</label><select className="input" value={pid} onChange={(e) => setPid(Number(e.target.value))}>{order.items.filter((i) => i.item_status !== 'Rejected').map((i) => <option key={i.product_id} value={i.product_id}>{i.product_name}</option>)}</select></div>
        <div><label className="label">Your rating</label><StarPicker value={rating} onChange={setRating} /></div>
        <div><label className="label">Review (optional)</label><textarea className="input" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="How was the product?" /></div>
        <button onClick={submit} disabled={busy} className="btn-primary w-full">Submit review</button>
      </div>
    </Modal>
  );
}
