import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Boxes, LogOut, Settings, Truck, Users } from 'lucide-react';
import { api } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { Logo } from '../../components/Navbar';
import { Toaster, toast } from '../../components/ui';
import Analytics from './Analytics';
import Orders from './Orders';
import Inventory from './Inventory';
import Members from './Members';
import SettingsTab from './SettingsTab';

const TABS = [
  ['analytics', 'Analytics & P&L', BarChart3], ['orders', 'Dispatch & Orders', Truck], ['inventory', 'Inventory & Alerts', Boxes],
  ['members', 'Members & CRM', Users], ['settings', 'Slots, Marketing & Store', Settings],
];

export default function AdminApp() {
  // AuthProvider already wraps the app in main.jsx; admin state lives there.
  const auth = useAuth();
  if (!auth.adminToken) return <Login />;
  return <Dashboard />;
}

function Login() {
  const auth = useAuth();
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await auth.adminLogin(u, p); } catch (err) { toast(err.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-800 via-brand to-emerald-600 p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-7">
        <Logo />
        <div><h1 className="text-xl font-extrabold">Admin sign in</h1><p className="text-sm text-slate-500">Manage orders, stock and profit.</p></div>
        <div><label className="label">Username</label><input className="input" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" autoFocus /></div>
        <div><label className="label">Password</label><input type="password" className="input" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" /></div>
        <button disabled={busy || !u || !p} className="btn-primary w-full">{busy ? 'Signing in…' : 'Sign in'}</button>
        <a href="/" className="block text-center text-xs text-slate-500 hover:text-brand">← Back to store</a>
      </form>
      <Toaster />
    </div>
  );
}

function Dashboard() {
  const auth = useAuth();
  const [tab, setTab] = useState(() => location.hash.slice(1) || 'analytics');
  const A = useMemo(() => api.admin(auth.adminToken), [auth.adminToken]);
  // wrap calls so an expired token logs out
  const API = useMemo(() => {
    const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { if (e.status === 401) { toast('Session expired. Please sign in again.', 'err'); auth.adminLogout(); } throw e; } };
    return Object.fromEntries(Object.entries(A).map(([k, f]) => [k, wrap(f)]));
  }, [A]); // eslint-disable-line
  useEffect(() => { location.hash = tab; }, [tab]);

  const View = { analytics: Analytics, orders: Orders, inventory: Inventory, members: Members, settings: SettingsTab }[tab] || Analytics;
  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <aside className="no-print hidden w-64 shrink-0 flex-col bg-slate-900 p-4 md:flex">
        <div className="mb-6 px-2"><Logo light /></div>
        <nav className="flex-1 space-y-1">{TABS.map(([k, l, I]) => (
          <button key={k} onClick={() => setTab(k)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${tab === k ? 'bg-brand text-white' : 'text-slate-300 hover:bg-slate-800'}`}><I size={17} />{l}</button>))}</nav>
        <a href="/" className="mb-1 rounded-xl px-3 py-2 text-sm text-slate-400 hover:bg-slate-800">View storefront</a>
        <button onClick={auth.adminLogout} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-400 hover:bg-slate-800"><LogOut size={16} />Sign out</button>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden"><Logo /><button onClick={auth.adminLogout} className="btn-ghost !px-2.5"><LogOut size={17} /></button></header>
        <div className="no-print no-scrollbar sticky top-[57px] z-20 flex gap-1 overflow-x-auto bg-white px-2 py-2 shadow-sm md:hidden">
          {TABS.map(([k, l, I]) => <button key={k} onClick={() => setTab(k)} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${tab === k ? 'bg-brand text-white' : 'bg-slate-100 text-slate-600'}`}><I size={14} />{l.split(' ')[0]}</button>)}
        </div>
        <main className="mx-auto max-w-7xl p-4 md:p-6"><View A={API} /></main>
      </div>
      <Toaster />
    </div>
  );
}
