import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Storefront from './pages/Storefront';
import BillPage from './pages/BillPage';

const Admin = lazy(() => import('./pages/admin/AdminApp'));

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Storefront />} />
      <Route path="/bill/:orderNumber/:token" element={<BillPage />} />
      <Route path="/admin/*" element={<Suspense fallback={<div className="p-10 text-center text-slate-500">Loading…</div>}><Admin /></Suspense>} />
      <Route path="*" element={<Storefront />} />
    </Routes>
  );
}
