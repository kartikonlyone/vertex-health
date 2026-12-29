import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { trackEvent } from '../utils';

const Ctx = createContext(null);
export const useCart = () => useContext(Ctx);

const load = () => { try { return JSON.parse(localStorage.getItem('vh_cart')) || []; } catch { return []; } };

export function CartProvider({ children, config }) {
  const { member } = useAuth();
  const [items, setItems] = useState(load);       // [{product, qty}]
  const [plan, setPlan] = useState(null);         // selected membership plan id, or null
  const [open, setOpen] = useState(false);

  useEffect(() => { localStorage.setItem('vh_cart', JSON.stringify(items)); }, [items]);

  // Member pricing applies when: verified active member OR a VIP plan is in the cart
  const memberPricing = !!member || !!plan;
  const priceOf = (p) => (memberPricing ? p.member_price : p.selling_price);

  const add = (product, n = 1) => {
    setItems((cur) => {
      const ex = cur.find((i) => i.product.id === product.id);
      const max = Math.min(10, product.stock_qty);
      if (ex) return cur.map((i) => (i.product.id === product.id ? { ...i, product, qty: Math.min(max, i.qty + n) } : i));
      return [...cur, { product, qty: Math.min(max, n) }];
    });

    trackEvent('AddToCart', {
      content_name: product.name,
      content_ids: [String(product.id)],
      content_type: 'product',
      value: Number(memberPricing ? product.member_price : product.selling_price) * n,
      currency: 'INR',
    });
  };
  const setQty = (id, qty) => setItems((cur) => (qty <= 0 ? cur.filter((i) => i.product.id !== id) : cur.map((i) => (i.product.id === id ? { ...i, qty: Math.min(10, Math.min(i.product.stock_qty, qty)) } : i))));
  const qtyOf = (id) => items.find((i) => i.product.id === id)?.qty || 0;
  const clear = () => { setItems([]); setPlan(null); };
  const replaceAll = (list) => setItems(list);

  const totals = useMemo(() => {
    const count = items.reduce((s, i) => s + i.qty, 0);
    const mrp = items.reduce((s, i) => s + i.product.mrp * i.qty, 0);
    const selling = items.reduce((s, i) => s + i.product.selling_price * i.qty, 0);
    const sub = items.reduce((s, i) => s + (memberPricing ? i.product.member_price : i.product.selling_price) * i.qty, 0);
    const vipSaving = selling - items.reduce((s, i) => s + i.product.member_price * i.qty, 0);
    return { count, mrp, selling, sub, vipSaving };
  }, [items, memberPricing]);

  const planInfo = config?.plans?.find((p) => p.id === plan) || null;
  const freeMin = memberPricing ? config?.member_free_delivery_min ?? 299 : config?.free_delivery_min ?? 399;
  const deliveryFee = totals.sub === 0 ? 0 : totals.sub >= freeMin ? 0 : config?.delivery_fee ?? 30;

  const value = { items, add, setQty, qtyOf, clear, replaceAll, plan, setPlan, planInfo, memberPricing, priceOf, totals, deliveryFee, freeMin, open, setOpen };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}