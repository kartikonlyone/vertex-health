import { useEffect, useState } from 'react';
import { ChevronDown, Crown, FileText, LogOut, RotateCcw, Search, Star } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Modal, Pager, StarPicker, StatusChip, toast, usePaged } from './ui';
import BillModal from './BillModal';
import { fmtDate, inr } from '../utils';

export default function AccountModal({ onClose, products, config }) {
  const auth = useAuth(); const cart = useCart();
  const [phone, setPhone] = useState(auth.phone || '');
  const [data, setData] = useState(null); const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); const [bill, setBill] = useState(null); const [rate, setRate] = useState(null);

  const load = async (p = phone) => {
    setBusy(true);
    try { const r = await api.customer(p); setData(r); auth.rememberPhone(p); } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  useEffect(() => { if (auth.phone) load(auth.phone); }, []); // eslint-disable-line

  const reorder = (o) => {
    let added = 0, skipped = 0;
    o.items.forEach((i) => { const p = products.find((x) => x.id === i.product_id && x.stock_qty > 0); if (p) { cart.add(p, i.qty); added++; } else skipped++; });
    toast(added ? `${added} item(s) added to cart${skipped ? `, ${skipped} unavailable` : ''}` : 'These items are currently unavailable', added ? 'ok' : 'err');
    if (added) { onClose(); cart.setOpen(true); }
  };

  const prof = data?.profile;
  const pgo = usePaged(data?.orders || [], 5, data?.orders?.length);
  return (
    <Modal title="My Account & Bills" onClose={onClose} wide>
      {!data ? (
        <form onSubmit={(e) => { e.preventDefault(); load(); }} className="mx-auto max-w-sm space-y-3 py-4">
          <p className="text-sm text-slate-600">Enter your mobile number to see your VIP status, order history and bills.</p>
          <input className="input" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="10-digit mobile number" autoFocus />
          <button disabled={phone.length !== 10 || busy} className="btn-primary w-full"><Search size={16} />Find my orders</button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-brand to-emerald-600 p-4 text-white">
            <div><div className="text-xs text-teal-100">+91 {phone}</div><div className="text-lg font-bold">{prof?.name || 'Welcome!'}</div>
              {prof?.is_member ? <div className="mt-1 flex items-center gap-1 text-sm"><Crown size={14} />VIP {prof.membership_plan} · valid till {fmtDate(prof.membership_expiry)}</div> : <div className="mt-1 text-sm text-teal-50">Not a VIP member yet</div>}</div>
            <button onClick={() => { auth.forgetPhone(); setData(null); setPhone(''); }} className="btn !bg-white/15 !px-3 text-white hover:!bg-white/25"><LogOut size={15} />Switch</button>
          </div>

          {data.orders.length === 0 ? <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">No orders yet.</p> : pgo.items.map((o) => (
            <div key={o.id} className="rounded-2xl border border-slate-100">
              <button onClick={() => setOpen(open === o.id ? null : o.id)} className="flex w-full items-center justify-between gap-3 p-3 text-left">
                <div><div className="text-sm font-bold">#{o.order_number}</div><div className="text-xs text-slate-500">{fmtDate(o.created_at)} · {o.items.length} item(s)</div></div>
                <div className="flex items-center gap-3"><StatusChip s={o.order_status} /><b className="text-sm">{inr(o.total_payable)}</b><ChevronDown size={16} className={`transition ${open === o.id ? 'rotate-180' : ''}`} /></div>
              </button>
              {open === o.id && (
                <div className="border-t border-slate-100 p-3">
                  <ul className="space-y-1 text-sm">{o.items.map((i, n) => <li key={n} className="flex justify-between"><span>{i.product_name} × {i.qty}</span><span className="font-semibold">{inr(i.unit_sold_price * i.qty)}</span></li>)}</ul>
                  <p className="mt-2 text-xs text-slate-500">Delivery: {fmtDate(o.delivery_date)}, {o.delivery_slot}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => setBill(o)} className="btn-outline !py-2"><FileText size={15} />View / Download Bill (PDF)</button>
                    <button onClick={() => reorder(o)} className="btn-outline !py-2"><RotateCcw size={15} />Reorder</button>
                    {o.order_status === 'Delivered' && <button onClick={() => setRate(o)} className="btn !bg-amber-50 !py-2 text-amber-700 hover:!bg-amber-100"><Star size={15} />Rate Product</button>}
                  </div>
                </div>)}
            </div>))}
          <Pager {...pgo.pager} />
        </div>
      )}
      {bill && <BillModal order={bill} store={config} onClose={() => setBill(null)} />}
      {rate && <RateModal order={rate} phone={phone} onClose={() => setRate(null)} />}
    </Modal>
  );
}

function RateModal({ order, phone, onClose }) {
  const [pid, setPid] = useState(order.items[0]?.product_id); const [rating, setRating] = useState(5); const [comment, setComment] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { const r = await api.review({ product_id: pid, phone, rating, comment, name: order.customer_name }); toast(r.message); onClose(); }
    catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title="Rate your product" onClose={onClose}>
      <div className="space-y-4">
        <div><label className="label">Product</label><select className="input" value={pid} onChange={(e) => setPid(Number(e.target.value))}>{order.items.map((i) => <option key={i.product_id} value={i.product_id}>{i.product_name}</option>)}</select></div>
        <div><label className="label">Your rating</label><StarPicker value={rating} onChange={setRating} /></div>
        <div><label className="label">Review (optional)</label><textarea className="input" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="How was the product?" /></div>
        <button onClick={submit} disabled={busy} className="btn-primary w-full">Submit review</button>
      </div>
    </Modal>
  );
}
