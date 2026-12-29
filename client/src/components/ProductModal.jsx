import { useEffect, useState } from 'react';
import { Bell, CalendarClock, CheckCircle2, Crown, Minus, Plus, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { Img, Modal, Spinner, Stars, StarPicker, toast } from './ui';
import { fmtDate, imgSrc, inr, pctOff, trackEvent } from '../utils';

export default function ProductModal({ id, onClose, onOpen, onNotify, onSignIn }) {
  const [p, setP] = useState(null);
  const [err, setErr] = useState('');
  const { qtyOf, add, setQty, memberPricing } = useCart();
  const auth = useAuth();
  const [rv, setRv] = useState({ open: false, rating: 5, comment: '', busy: false });
  const load = () => api.product(id).then(setP).catch((e) => setErr(e.message));
  useEffect(() => { setP(null); load(); }, [id]); // eslint-disable-line
  useEffect(() => {
    if (!p) return;
    trackEvent('ViewContent', {
      content_name: p.name,
      content_ids: [String(p.id)],
      content_type: 'product',
      value: Number(memberPricing ? p.member_price : p.selling_price) || 0,
      currency: 'INR',
    });
  }, [p?.id]); // eslint-disable-line
  const sendReview = async () => {
    setRv((x) => ({ ...x, busy: true }));
    try { const r = await api.review({ product_id: id, rating: rv.rating, comment: rv.comment }, auth.ctoken); toast(r.message); setRv((x) => ({ ...x, open: false, comment: '', busy: false })); load(); }
    catch (e) { toast(e.message, 'err'); setRv((x) => ({ ...x, busy: false })); }
  };

  return (
    <Modal title="Product details" onClose={onClose} wide>
      {err && <p className="py-10 text-center text-sm text-rose-600">{err}</p>}
      {!p && !err && <div className="py-16"><Spinner /></div>}
      {p && (() => {
        const qty = qtyOf(p.id), out = p.stock_qty === 0;
        return (
          <div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="overflow-hidden rounded-2xl bg-slate-50"><Img src={imgSrc(p)} alt={p.name} className="aspect-square w-full object-cover" /></div>
              <div>
                <span className="chip bg-brand-50 text-brand-dark">{p.brand}</span>
                <h3 className="mt-2 text-lg font-bold leading-snug text-slate-900">{p.name}</h3>
                <div className="mt-1"><Stars value={p.avg_rating} count={p.review_count} size={15} /></div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-slate-900">{inr(p.selling_price)}</span>
                  <span className="text-sm text-slate-400 line-through">{inr(p.mrp)}</span>
                  <span className="chip bg-emerald-100 text-emerald-700">{pctOff(p.mrp, p.selling_price)}% OFF</span>
                </div>
                <div className="mt-2 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-800"><Crown size={16} />{inr(p.member_price)} <span className="font-medium">VIP member price · save {inr(p.selling_price - p.member_price)} more</span></div>
                {memberPricing && <p className="mt-1 text-xs font-semibold text-emerald-700">VIP price is applied in your cart.</p>}
                {p.highlights?.length > 0 && (
                  <ul className="mt-4 space-y-1.5">{p.highlights.map((h, i) => <li key={i} className="flex gap-2 text-sm text-slate-600"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand" />{h}</li>)}</ul>
                )}
                <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500">
                  {p.expiry_date && <span className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1"><CalendarClock size={13} />Expiry: {fmtDate(p.expiry_date)}</span>}
                  {p.batch_no && <span className="rounded-lg bg-slate-100 px-2 py-1">Batch: {p.batch_no}</span>}
                  <span className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1"><ShieldCheck size={13} />100% genuine</span>
                </div>
                <div className="mt-5">
                  {out ? <button onClick={() => onNotify(p)} className="btn-outline w-full"><Bell size={16} />Notify Me when back in stock</button>
                    : qty === 0 ? <button onClick={() => add(p)} className="btn-primary w-full"><Plus size={16} />Add to cart</button>
                    : <div className="flex items-center justify-between rounded-xl bg-brand-50 p-1.5">
                        <button onClick={() => setQty(p.id, qty - 1)} className="rounded-lg bg-white p-2.5 text-brand shadow-sm"><Minus size={16} /></button>
                        <span className="font-bold text-brand-dark">{qty} in cart</span>
                        <button onClick={() => setQty(p.id, qty + 1)} disabled={qty >= Math.min(10, p.stock_qty)} className="rounded-lg bg-white p-2.5 text-brand shadow-sm disabled:opacity-40"><Plus size={16} /></button>
                      </div>}
                </div>
              </div>
            </div>

            {p.related?.length > 0 && (
              <section className="mt-7">
                <h4 className="mb-2 text-sm font-bold text-slate-900">You may also need</h4>
                <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
                  {p.related.map((r) => (
                    <button key={r.id} onClick={() => onOpen(r.id)} className="w-36 shrink-0 rounded-xl border border-slate-100 p-2 text-left transition hover:border-brand">
                      <Img src={imgSrc(r)} alt="" className="aspect-square w-full rounded-lg object-cover" />
                      <div className="mt-1.5 line-clamp-2 text-xs font-semibold">{r.name}</div>
                      <div className="text-xs font-bold text-brand-dark">{inr(r.selling_price)}</div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="mt-6">
              <div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-bold text-slate-900">Ratings & reviews</h4>
                <button onClick={() => setRv((x) => ({ ...x, open: !x.open }))} className="btn-outline !px-3 !py-1.5 text-xs">Write a review</button></div>
              {rv.open && (auth.loggedIn ? (
                <div className="mb-3 space-y-3 rounded-xl border border-brand/30 bg-brand-50/40 p-3">
                  <p className="text-xs text-slate-600">Only customers whose order of this product was delivered can review it.</p>
                  <StarPicker value={rv.rating} onChange={(n) => setRv({ ...rv, rating: n })} />
                  <textarea className="input" rows={2} placeholder="Share your experience (optional)" value={rv.comment} onChange={(e) => setRv({ ...rv, comment: e.target.value })} />
                  <button onClick={sendReview} disabled={rv.busy} className="btn-primary w-full">Submit review</button>
                </div>
              ) : (
                <div className="mb-3 rounded-xl border border-brand/30 bg-brand-50/40 p-3 text-sm"><p className="text-slate-600">Please sign in to write a review. Only customers with a delivered order can review a product.</p><button onClick={onSignIn} className="btn-primary mt-2 w-full">Sign in / Create account</button></div>
              ))}
              {p.reviews.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No reviews yet. Be the first to review after your order is delivered.</p> : (
                <div className="space-y-3">{p.reviews.map((r) => (
                  <div key={r.id} className="rounded-xl border border-slate-100 p-3">
                    <div className="flex items-center justify-between"><span className="text-sm font-semibold">{r.user_name}</span>
                      {r.is_admin ? <span className="chip bg-brand-50 text-brand-dark">Vertex Health Team</span> : r.is_verified ? <span className="chip bg-emerald-50 text-emerald-700"><CheckCircle2 size={11} className="mr-1" />Verified Buyer</span> : null}</div>
                    <Stars value={r.rating} size={13} />{r.comment && <p className="mt-1 text-sm text-slate-600">{r.comment}</p>}
                    {r.admin_reply && <div className="mt-2 rounded-lg bg-slate-50 p-2.5 text-sm"><div className="text-[11px] font-bold text-brand-dark">Reply from Vertex Health</div><p className="text-slate-600">{r.admin_reply}</p></div>}
                  </div>))}</div>
              )}
            </section>
          </div>
        );
      })()}
    </Modal>
  );
}