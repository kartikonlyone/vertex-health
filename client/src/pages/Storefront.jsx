import { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheck, Clock, MessageCircle, PackageSearch, ShoppingBag, Truck } from 'lucide-react';
import { api } from '../api';
import { CartProvider, useCart } from '../context/CartContext';
import AnnouncementBar from '../components/AnnouncementBar';
import Navbar from '../components/Navbar';
import VipBanner from '../components/VipBanner';
import ProductCard from '../components/ProductCard';
import ProductModal from '../components/ProductModal';
import NotifyModal from '../components/NotifyModal';
import CartDrawer from '../components/CartDrawer';
import MemberCheckModal from '../components/MemberCheckModal';
import AccountModal from '../components/AccountModal';
import PolicyModal from '../components/Policies';
import Footer from '../components/Footer';
import { Pager, Toaster } from '../components/ui';
import { CATEGORIES, inr, waLink } from '../utils';

export default function Storefront() {
  const [config, setConfig] = useState(null);
  const refreshConfig = useCallback(() => api.config().then(setConfig).catch(() => {}), []);
  useEffect(() => { refreshConfig(); const t = setInterval(refreshConfig, 60000); return () => clearInterval(t); }, [refreshConfig]);
  return <CartProvider config={config}><Shop config={config} refreshConfig={refreshConfig} /></CartProvider>;
}

function Shop({ config, refreshConfig }) {
  const cart = useCart();
  const [products, setProducts] = useState(null); const [error, setError] = useState('');
  const [search, setSearch] = useState(''); const [cat, setCat] = useState('All');
  const [page, setPage] = useState(1); const [meta, setMeta] = useState({ total: 0, pages: 1 });
  const reqId = useRef(0); const gridRef = useRef(null); const PAGE = 12;
  const [modal, setModal] = useState(null); // {type, ...}
  const [slow, setSlow] = useState(false);
  useEffect(() => { if (products !== null) { setSlow(false); return; } const t = setTimeout(() => setSlow(true), 5000); return () => clearTimeout(t); }, [products]);

  const load = useCallback(() => {
    const id = ++reqId.current; // ignore out-of-date responses (fast typing)
    api.products({ search, category: cat, page, limit: PAGE })
      .then((r) => {
        if (id !== reqId.current) return;
        if (Array.isArray(r)) { // older backend without paging: paginate here
          const pages = Math.max(1, Math.ceil(r.length / PAGE)); const cur = Math.min(page, pages);
          setProducts(r.slice((cur - 1) * PAGE, cur * PAGE)); setMeta({ total: r.length, pages }); if (cur !== page) setPage(cur);
        } else { setProducts(r.items); setMeta({ total: r.total, pages: r.pages, partial: !!r.partial }); if (r.page !== page) setPage(r.page); }
        setError('');
      })
      .catch((e) => { if (id === reqId.current) setError(e.message); });
  }, [search, cat, page]);
  const onSearch = useCallback((v) => { setSearch(v); setPage(1); if (v) setCat('All'); }, []); // searching looks in ALL categories
  useEffect(load, [load]);

  // all products (unfiltered) for upsell / reorder
  const [all, setAll] = useState([]);
  useEffect(() => { api.products().then(setAll).catch(() => {}); }, [config]);

  const refresh = () => { load(); refreshConfig(); api.products().then(setAll).catch(() => {}); };
  const close = () => setModal(null);

  return (
    <div className="min-h-screen pb-24 md:pb-0">
      <AnnouncementBar config={config} />
      <Navbar onSearch={onSearch} onMember={() => setModal({ type: 'member' })} onAccount={() => setModal({ type: 'account' })} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-5">
        <VipBanner config={config} onCheck={() => setModal({ type: 'member' })} />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[[BadgeCheck, 'Genuine products', 'Batch & expiry checked'], [Clock, 'Scheduled slots', 'Morning & evening'], [Truck, `Free over ${inr(config?.free_delivery_min ?? 399)}`, 'Doorstep delivery'], [ShoppingBag, 'Pay on delivery', 'COD or UPI']].map(([I, t, s]) => (
            <div key={t} className="card flex items-center gap-3 p-3"><div className="rounded-xl bg-brand-50 p-2 text-brand"><I size={18} /></div><div><div className="text-[13px] font-bold leading-tight">{t}</div><div className="text-[11px] text-slate-500">{s}</div></div></div>))}
        </div>

        <div className="no-scrollbar sticky top-[108px] z-30 -mx-4 flex gap-2 overflow-x-auto bg-slate-50/95 px-4 py-2 backdrop-blur md:top-[62px]">
          {['All', ...CATEGORIES].map((c) => (
            <button key={c} onClick={() => { setCat(c); setPage(1); }} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${cat === c ? 'bg-brand text-white shadow' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-brand'}`}>{c}</button>))}
        </div>

        <div ref={gridRef} className="scroll-mt-32" />
        {search && products && (meta.partial
          ? <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">No exact match for “{search}”. Showing similar products.</p>
          : <p className="text-sm text-slate-600">{meta.total} result{meta.total === 1 ? '' : 's'} for “{search}”</p>)}
        {error ? <div className="card p-10 text-center text-sm text-rose-600">{error} <button onClick={load} className="ml-2 underline">Retry</button></div>
          : products === null ? <Skeletons slow={slow} />
          : products.length === 0 ? (
            <div className="card flex flex-col items-center p-12 text-center"><PackageSearch size={40} className="text-slate-300" /><p className="mt-3 font-bold">No products found</p><p className="text-sm text-slate-500">Try fewer words (for example just the brand name) or pick another category.</p></div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
              {products.map((p) => <ProductCard key={p.id} p={p} onOpen={(x) => setModal({ type: 'product', id: x.id })} onNotify={(x) => setModal({ type: 'notify', product: x })} />)}
            </div>)}

        {products && products.length > 0 && (meta.pages > 1
          ? <Pager page={page} pages={meta.pages} total={meta.total} size={PAGE} onChange={(n) => { setPage(n); gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
          : <p className="text-center text-xs text-slate-500">Showing all {meta.total} product{meta.total === 1 ? '' : 's'}</p>)}
      </main>

      <Footer config={config} onPolicy={(id) => setModal({ type: 'policy', id })} />

      {/* sticky mobile cart bar */}
      {cart.totals.count > 0 && !cart.open && (
        <button onClick={() => cart.setOpen(true)} className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-between rounded-2xl bg-brand px-5 py-3.5 text-white shadow-xl md:hidden">
          <span className="font-semibold">{cart.totals.count} item{cart.totals.count > 1 ? 's' : ''} · {inr(cart.totals.sub)}</span><span className="font-bold">View cart →</span>
        </button>)}

      {config && <a href={waLink(config.whatsapp_number, 'Hi Vertex Health, I need help with my order.')} target="_blank" rel="noreferrer" aria-label="WhatsApp support" className={`no-print fixed right-4 z-30 rounded-full bg-[#25D366] p-3.5 text-white shadow-xl transition hover:scale-105 ${cart.totals.count > 0 ? 'bottom-24 md:bottom-5' : 'bottom-5'}`}><MessageCircle size={24} /></a>}

      <CartDrawer config={config} products={all} onRefresh={refresh} />
      {modal?.type === 'product' && <ProductModal id={modal.id} onClose={close} onOpen={(id) => setModal({ type: 'product', id })} onNotify={(p) => setModal({ type: 'notify', product: p })} onSignIn={() => setModal({ type: 'account' })} />}
      {modal?.type === 'notify' && <NotifyModal product={modal.product} onClose={close} />}
      {modal?.type === 'member' && <MemberCheckModal onClose={close} onJoin={() => { close(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
      {modal?.type === 'account' && <AccountModal onClose={close} products={all} config={config} />}
      {modal?.type === 'policy' && <PolicyModal id={modal.id} onClose={close} />}
      <Toaster />
    </div>
  );
}

// Skeleton grid shown while products load (also covers a sleeping free-tier server)
function Skeletons({ slow }) {
  return (
    <div>
      {slow && <div className="mb-4 rounded-2xl bg-amber-50 p-3 text-center text-sm font-medium text-amber-800">Waking up our store server, this can take up to a minute the first time. Thanks for your patience!</div>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5" aria-busy="true">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="card animate-pulse overflow-hidden"><div className="aspect-square bg-slate-200" /><div className="space-y-2 p-3"><div className="h-3 w-16 rounded bg-slate-200" /><div className="h-4 w-full rounded bg-slate-200" /><div className="h-4 w-2/3 rounded bg-slate-200" /><div className="h-6 w-24 rounded bg-slate-200" /><div className="h-9 rounded-xl bg-slate-200" /></div></div>))}
      </div>
    </div>
  );
}
