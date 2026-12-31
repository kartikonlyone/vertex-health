import { useEffect, useState } from 'react';
import { ChevronDown, Crown, FileText, LogIn, LogOut, RotateCcw, Star, UserPlus } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Modal, Pager, Spinner, StarPicker, StatusChip, toast, usePaged } from './ui';
import BillModal from './BillModal';
import { effQty, fmtDate, inr } from '../utils';

export default function AccountModal({ onClose, products, config }) {
  const auth = useAuth(); const cart = useCart();
  const [data, setData] = useState(null); const [busy, setBusy] = useState(false);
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

  if (!auth.loggedIn) return <Modal title="My Account & Bills" onClose={onClose}><AuthForms /></Modal>;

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
          <button onClick={() => { auth.logout(); onClose(); }} className="btn !bg-white/15 !px-3 text-white hover:!bg-white/25"><LogOut size={15} />Sign out</button>
        </div>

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

function AuthForms() {
  const auth = useAuth();
  const [tab, setTab] = useState('login');
  const [f, setF] = useState({ name: '', phone: auth.phone || '', password: '', order_number: '' });
  const [needOrder, setNeedOrder] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: k === 'phone' ? e.target.value.replace(/\D/g, '') : e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (tab === 'login') await auth.login(f.phone, f.password); else await auth.register(f);
      toast(tab === 'login' ? 'Signed in' : 'Account created');
    } catch (er) { setErr(er.message); if (er.data?.need_order_number) setNeedOrder(true); } finally { setBusy(false); }
  };
  const ok = f.phone.length === 10 && f.password.length >= (tab === 'login' ? 1 : 6) && (tab === 'login' || f.name.trim().length >= 2);
  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-3 py-2">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {[['login', 'Sign in', LogIn], ['register', 'Create account', UserPlus]].map(([k, l, I]) => <button type="button" key={k} onClick={() => { setTab(k); setErr(''); }} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 ${tab === k ? 'bg-white shadow' : 'text-slate-500'}`}><I size={14} />{l}</button>)}
      </div>
      <p className="text-sm text-slate-600">{tab === 'login' ? 'Sign in with your mobile number and password to see your orders, bills and VIP status.' : 'Create a password for your mobile number. Your order history stays private to you.'}</p>
      {tab === 'register' && <div><label className="label">Full name</label><input className="input" value={f.name} onChange={set('name')} autoComplete="name" /></div>}
      <div><label className="label">Mobile number</label><input className="input" inputMode="numeric" maxLength={10} value={f.phone} onChange={set('phone')} placeholder="10-digit mobile number" autoComplete="tel" /></div>
      <div><label className="label">{tab === 'register' ? 'Create password (min 6 characters)' : 'Password'}</label><input type="password" className="input" value={f.password} onChange={set('password')} autoComplete={tab === 'login' ? 'current-password' : 'new-password'} /></div>
      {tab === 'register' && needOrder && <div><label className="label">A previous order number</label><input className="input uppercase" value={f.order_number} onChange={set('order_number')} placeholder="e.g. VH261219AB12" /><p className="mt-1 text-[11px] text-slate-500">You have ordered before with this number. For your security, enter any old order number from your bill or WhatsApp message.</p></div>}
      {err && <p className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
      <button disabled={!ok || busy} className="btn-primary w-full">{busy ? 'Please wait…' : tab === 'login' ? 'Sign in' : 'Create account'}</button>
      {tab === 'login' && <p className="text-center text-[11px] text-slate-500">Forgot your password? Message us on WhatsApp and we will reset it for you.</p>}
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
