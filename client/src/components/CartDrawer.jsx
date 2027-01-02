import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Crown, Gift, Loader2, Minus, Plus, ShoppingBag, Tag, Trash2, Truck, X } from 'lucide-react';
import { api } from '../api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { Img, toast } from './ui';
import OrderConfirmation from './OrderConfirmation';
import { buildSlotOptions, useClock } from './useClock';
import { hhmm, imgSrc, inr, newKey, planDuration, trackEvent } from '../utils';

export default function CartDrawer({ config, products, onRefresh }) {
  const cart = useCart();
  const { items, open, setOpen, totals, setQty, plan, setPlan, planInfo, memberPricing, deliveryFee, freeMin } = cart;
  const auth = useAuth();
  const clock = useClock(config);
  const slots = useMemo(() => {
    const all = buildSlotOptions(config, clock);
    // "Next Slot only" mode: customers can only pick the very next slot
    if (config?.store_status === 'NextSlot' && config.next_slot) return all.filter((s) => s.date === config.next_slot.date && s.slot.id === config.next_slot.slot_id);
    return all;
  }, [config, clock.time]); // eslint-disable-line
  const [form, setForm] = useState({ name: '', phone: auth.phone || '', pincode: '', address: '', landmark: '', payment: 'COD' });
  const [slotKey, setSlotKey] = useState('');
  const [code, setCode] = useState(''); const [coupon, setCoupon] = useState(null); const [cBusy, setCBusy] = useState(false);
  const [busy, setBusy] = useState(false); const [done, setDone] = useState(null);
  const lock = useRef(false);            // blocks a second click before React re-renders
  const idemKey = useRef(newKey());      // same checkout attempt => same key => server never creates a second order
  const checkoutTracked = useRef(false); // ensures InitiateCheckout fires once per drawer open
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [open]);

  // signed-in customers: prefill the saved details
  useEffect(() => {
    const u = auth.user; if (!u) return;
    setForm((f) => ({ ...f, name: f.name || u.name || '', phone: f.phone || u.phone || '', address: f.address || u.address || '', landmark: f.landmark || u.landmark || '', pincode: f.pincode || u.pincode || '' }));
  }, [auth.user]); // eslint-disable-line
  // verify VIP status when a full phone number is typed
  useEffect(() => { if (form.phone.length === 10) auth.verify(form.phone).catch(() => {}); }, [form.phone]); // eslint-disable-line

  // keep chosen slot valid as time passes
  useEffect(() => { if (slotKey && !slots.find((s) => s.key === slotKey && !s.full)) setSlotKey(''); }, [slots]); // eslint-disable-line
  useEffect(() => { if (!slotKey) { const f = slots.find((s) => !s.full); if (f) setSlotKey(f.key); } }, [slots, slotKey]);

  // coupon discount follows subtotal changes
  const discount = useMemo(() => {
    if (!coupon) return 0;
    if (totals.sub < coupon.min) return 0;
    const d = coupon.type === 'PERCENT' ? (totals.sub * coupon.value) / 100 : coupon.value;
    return Math.min(Math.round(d * 100) / 100, totals.sub);
  }, [coupon, totals.sub]);

  const applyCoupon = async () => {
    if (!code.trim()) return;
    setCBusy(true);
    try {
      const r = await api.coupon(code, totals.sub);
      setCoupon({ code: r.code, type: r.discount_type, value: Number(r.discount_value), min: Number(r.min_order_amount) || 0 });
      toast(`Coupon ${r.code} applied`);
    } catch (e) { toast(e.message, 'err'); setCoupon(null); } finally { setCBusy(false); }
  };

  const pinOk = /^\d{6}$/.test(form.pincode) && (config?.serviceable_pincodes || []).includes(form.pincode);
  const pinBad = form.pincode.length === 6 && !pinOk;
  const planFee = planInfo?.price || 0;
  const total = totals.sub - discount + deliveryFee + planFee;
  const chosen = slots.find((s) => s.key === slotKey);

  // Meta Pixel: fire InitiateCheckout once when drawer opens with items
  useEffect(() => {
    if (!open) {
      checkoutTracked.current = false;
      return;
    }
    if (items.length > 0 && !done && !checkoutTracked.current) {
      checkoutTracked.current = true;
      trackEvent('InitiateCheckout', {
        content_ids: items.map((i) => String(i.product.id)),
        num_items: totals.count,
        value: Number(total || 0),
        currency: 'INR',
      });
    }
  }, [open, items.length, done]); // eslint-disable-line

  const upsell = useMemo(() => {
    const cats = new Set(items.map((i) => i.product.category)); const inCart = new Set(items.map((i) => i.product.id));
    return (products || []).filter((p) => p.stock_qty > 0 && !inCart.has(p.id) && cats.has(p.category)).slice(0, 8);
  }, [items, products]);

  const closed = config?.store_status === 'Closed';
  const minOrder = Number(config?.min_order_value || 0);
  const belowMin = minOrder > 0 && totals.sub > 0 && totals.sub < minOrder;
  const canOrder = items.length > 0 && !closed && !belowMin && form.name.trim().length >= 2 && form.phone.length === 10 && pinOk && form.address.trim().length >= 8 && chosen && !busy;

  const place = async () => {
    if (lock.current || busy) return;       // duplicate-click guard
    lock.current = true; setBusy(true);
    try {
      const o = await api.placeOrder({
        name: form.name, phone: form.phone, pincode: form.pincode, address: form.address, landmark: form.landmark, payment_mode: form.payment,
        delivery_date: chosen.date, slot_id: chosen.slot.id, coupon_code: coupon && discount > 0 ? coupon.code : undefined, plan_id: plan || undefined,
        idempotency_key: idemKey.current,
        items: items.map((i) => ({ product_id: i.product.id, qty: i.qty })),
      });
      // Meta Pixel: Purchase event on confirmed order
      if (!o?.duplicate) trackEvent('Purchase', {   // a retried double-click returns the same order: count it once
        content_ids: items.map((i) => String(i.product.id)),
        content_type: 'product',
        num_items: totals.count,
        value: Number(o?.total_payable ?? total ?? 0),
        currency: 'INR',
      }, o?.order_number);
      auth.rememberPhone(form.phone); auth.verify(form.phone).catch(() => {});
      idemKey.current = newKey();            // next checkout gets a fresh key
      cart.clear(); setCoupon(null); setCode(''); setDone(o); onRefresh();
    } catch (e) { toast(e.message, 'err'); onRefresh(); } finally { lock.current = false; setBusy(false); }
  };

  if (!open) return null;
  const close = () => { setOpen(false); setDone(null); };
  const progress = Math.min(100, (totals.sub / freeMin) * 100);

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px] anim-fade" onClick={close} />
      <aside className="anim-drawer absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-slate-50 shadow-2xl">
        <div className="flex items-center justify-between bg-white px-5 py-4 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold"><ShoppingBag size={18} className="text-brand" />{done ? 'Order placed' : `Your cart (${totals.count})`}</h2>
          <button onClick={close} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Close cart"><X size={18} /></button>
        </div>

        {done ? <OrderConfirmation order={done} config={config} onClose={close} /> : items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="mb-3 rounded-full bg-brand-50 p-5 text-brand"><ShoppingBag size={32} /></div>
            <p className="font-bold">Your cart is empty</p><p className="mt-1 text-sm text-slate-500">Add skincare, baby care or healthcare essentials to get started.</p>
            <button onClick={close} className="btn-primary mt-5">Start shopping</button>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {closed && <div className="flex gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><div><b>The store is temporarily closed.</b><div className="text-xs">{config?.status_message || 'Please check back soon. You can keep your cart and order later.'}</div></div></div>}
              {config?.store_status === 'NextSlot' && <div className="flex gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><div><b>Accepting orders for the next slot only.</b><div className="text-xs">{config?.status_message || 'Today\'s remaining slots are fully booked or paused.'}</div></div></div>}
              {belowMin && !closed && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Minimum order is <b>{inr(minOrder)}</b>. Add <b>{inr(minOrder - totals.sub)}</b> more to place your order.</div>}
              {/* free delivery progress */}
              <div className="card p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700"><Truck size={15} className="text-brand" />
                  {deliveryFee === 0 ? <span className="text-emerald-700">You've unlocked FREE delivery!</span> : <span>Add <b>{inr(freeMin - totals.sub)}</b> more for FREE delivery</span>}</div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-brand to-emerald-500 transition-all" style={{ width: `${progress}%` }} /></div>
              </div>

              {/* items */}
              <div className="card divide-y divide-slate-100">
                {items.map(({ product: p, qty }) => (
                  <div key={p.id} className="flex gap-3 p-3">
                    <Img src={imgSrc(p)} alt="" className="h-16 w-16 rounded-xl object-cover" />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-[13px] font-semibold leading-snug">{p.name}</div>
                      <div className="mt-0.5 flex items-baseline gap-1.5"><span className="text-sm font-bold">{inr(memberPricing ? p.member_price : p.selling_price)}</span><span className="text-xs text-slate-400 line-through">{inr(p.mrp)}</span>{memberPricing && <span className="chip bg-amber-100 text-amber-800">VIP</span>}</div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="flex items-center rounded-lg bg-slate-100">
                          <button onClick={() => setQty(p.id, qty - 1)} className="p-1.5" aria-label="Decrease"><Minus size={14} /></button><span className="w-6 text-center text-sm font-bold">{qty}</span>
                          <button onClick={() => setQty(p.id, qty + 1)} disabled={qty >= Math.min(10, p.stock_qty)} className="p-1.5 disabled:opacity-40" aria-label="Increase"><Plus size={14} /></button></div>
                        <button onClick={() => setQty(p.id, 0)} className="p-1.5 text-slate-400 hover:text-rose-600" aria-label="Remove"><Trash2 size={15} /></button>
                      </div>
                    </div>
                    <div className="text-sm font-bold">{inr((memberPricing ? p.member_price : p.selling_price) * qty)}</div>
                  </div>
                ))}
              </div>

              {/* VIP toggle */}
              {!auth.member && (config?.plans || []).length > 0 && (
                <div className={`rounded-2xl border-2 p-3 transition ${plan ? 'border-amber-400 bg-amber-50' : 'border-dashed border-amber-300 bg-white'}`}>
                  <div className="flex items-start gap-3">
                    <div className="rounded-xl bg-amber-100 p-2 text-amber-700"><Crown size={18} /></div>
                    <div className="flex-1">
                      <div className="text-sm font-bold text-slate-900">{planInfo ? `${planInfo.name} added` : `Add a VIP Pass from ${inr(Math.min(...config.plans.map((p) => p.price)))} to save ${inr(Math.max(0, totals.vipSaving - Math.min(...config.plans.map((p) => p.price))))}`}</div>
                      <p className="text-xs text-slate-600">{totals.vipSaving > 0 ? `VIP prices save ${inr(totals.vipSaving)} on this order.` : 'Unlock member prices on every order.'} {planInfo && 'VIP prices are applied now. The pass activates after delivery and payment.'}</p>
                      <div className="mt-2 grid gap-1.5">
                        {config.plans.map((p) => (
                          <button key={p.id} onClick={() => setPlan(plan === p.id ? null : p.id)} className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs font-bold ring-1 transition ${plan === p.id ? 'bg-amber-500 text-white ring-amber-500' : 'bg-white text-slate-700 ring-slate-200 hover:ring-amber-400'}`}>
                            <span>{p.name} <span className="font-medium opacity-80">· {planDuration(p.duration_days)}</span>{p.badge && <span className={`ml-1.5 rounded px-1 text-[10px] ${plan === p.id ? 'bg-white/25' : 'bg-amber-100 text-amber-800'}`}>{p.badge}</span>}</span>
                            <span>{inr(p.price)}</span>
                          </button>))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* upsell */}
              {upsell.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700"><Gift size={14} className="text-brand" />Add a related item</div>
                  <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                    {upsell.map((p) => (
                      <div key={p.id} className="card flex w-40 shrink-0 items-center gap-2 p-2">
                        <Img src={imgSrc(p)} alt="" className="h-11 w-11 rounded-lg object-cover" />
                        <div className="min-w-0 flex-1"><div className="line-clamp-2 text-[11px] font-semibold leading-tight">{p.name}</div><div className="text-[11px] font-bold text-brand-dark">{inr(memberPricing ? p.member_price : p.selling_price)}</div></div>
                        <button onClick={() => cart.add(p)} className="rounded-lg bg-brand p-1.5 text-white" aria-label="Add"><Plus size={14} /></button>
                      </div>))}
                  </div>
                </div>
              )}

              {/* promo */}
              <div className="card p-3">
                <label className="label flex items-center gap-1"><Tag size={12} />Promo code</label>
                {coupon && discount > 0 ? (
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700"><span><Check size={14} className="mr-1 inline" />{coupon.code} saves {inr(discount)}</span>
                    <button onClick={() => { setCoupon(null); setCode(''); }} className="text-xs underline">Remove</button></div>
                ) : (
                  <div className="flex gap-2"><input className="input uppercase" placeholder="e.g. WELCOME50" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                    <button onClick={applyCoupon} disabled={cBusy || !code} className="btn-outline">{cBusy ? <Loader2 size={15} className="animate-spin" /> : 'Apply'}</button></div>
                )}
              </div>

              {/* delivery slot */}
              <div className="card p-3">
                <div className="mb-2 text-sm font-bold">Delivery date & time slot</div>
                {slots.length === 0 ? <p className="text-sm text-slate-500">No delivery slots are available right now.</p> : (
                  <div className="grid gap-2">
                    {slots.map((s) => (
                      <button key={s.key} disabled={s.full} onClick={() => setSlotKey(s.key)} className={`flex items-center justify-between rounded-xl border-2 px-3 py-2.5 text-left text-sm transition disabled:opacity-50 ${slotKey === s.key ? 'border-brand bg-brand-50' : 'border-slate-100 hover:border-slate-300'}`}>
                        <span><b>{s.day}</b> · {s.slot.slot_label}<span className="block text-[11px] text-slate-500">{s.day === 'Today' ? `Order before ${hhmm(s.slot.cutoff_time)}` : `Order cutoff was ${hhmm(s.slot.cutoff_time)} on the day`}</span></span>
                        {s.full ? <span className="chip bg-slate-200 text-slate-600">Full</span> : s.left <= 5 ? <span className="chip bg-amber-100 text-amber-700">{s.left} left</span> : slotKey === s.key && <Check size={18} className="text-brand" />}
                      </button>))}
                  </div>
                )}
              </div>

              {/* checkout form */}
              <div className="card space-y-3 p-3">
                <div className="text-sm font-bold">Delivery details</div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label">Mobile number</label><input className="input" inputMode="numeric" maxLength={10} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} placeholder="10-digit" /></div>
                  <div><label className="label">Full name</label><input className="input" value={form.name} onChange={set('name')} placeholder="Your name" autoComplete="name" /></div>
                </div>
                <div><label className="label">Pincode</label><input className={`input ${pinBad ? '!border-rose-400' : ''}`} inputMode="numeric" maxLength={6} value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '') })} placeholder="6-digit pincode" />
                  {pinBad && <p className="mt-1 text-xs font-medium text-rose-600">Sorry, we don't deliver to {form.pincode} yet. We deliver to: {(config?.serviceable_pincodes || []).join(', ')}</p>}
                  {pinOk && <p className="mt-1 text-xs font-medium text-emerald-600">✓ We deliver here</p>}</div>
                <div><label className="label">Full address</label><textarea className="input" rows={2} value={form.address} onChange={set('address')} placeholder="House no., street, area" /></div>
                <div><label className="label">Landmark (helps our rider)</label><input className="input" value={form.landmark} onChange={set('landmark')} placeholder="Near metro pillar, temple…" /></div>
                <div><label className="label">Payment on delivery</label>
                  <div className="grid grid-cols-2 gap-2">{['COD', 'UPI on Delivery'].map((m) => <button type="button" key={m} onClick={() => setForm({ ...form, payment: m })} className={`rounded-xl border-2 px-3 py-2 text-sm font-semibold ${form.payment === m ? 'border-brand bg-brand-50 text-brand-dark' : 'border-slate-100'}`}>{m === 'COD' ? 'Cash on Delivery' : 'UPI on Delivery'}</button>)}</div></div>
              </div>

              {/* summary */}
              <div className="card space-y-1.5 p-3 text-sm">
                <Line l="MRP total" v={inr(totals.mrp)} muted />
                <Line l="Items total" v={inr(totals.sub)} />
                {totals.mrp - totals.sub > 0 && <Line l="You save on MRP" v={`- ${inr(totals.mrp - totals.sub)}`} green />}
                {discount > 0 && <Line l="Coupon" v={`- ${inr(discount)}`} green />}
                <Line l="Delivery" v={deliveryFee ? inr(deliveryFee) : 'FREE'} green={!deliveryFee} />
                {planInfo && <Line l={planInfo.name} v={inr(planFee)} />}
              </div>
            </div>

            <div className="border-t border-slate-200 bg-white p-4">
              {closed && <p className="mb-2 text-center text-xs font-semibold text-rose-600">The store is temporarily closed. Please order later.</p>}
              <button onClick={place} disabled={!canOrder} className="btn-primary w-full !py-3.5 text-base">
                {busy ? <><Loader2 size={18} className="animate-spin" />Placing Order...</> : <>Place order · {inr(total)}</>}
              </button>
              <p className="mt-1.5 text-center text-[11px] text-slate-500">Pay {form.payment === 'COD' ? 'cash' : 'via UPI'} when your order arrives</p>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
const Line = ({ l, v, muted, green }) => <div className={`flex justify-between ${muted ? 'text-slate-400' : 'text-slate-700'}`}><span>{l}</span><span className={green ? 'font-semibold text-emerald-600' : 'font-semibold'}>{v}</span></div>;