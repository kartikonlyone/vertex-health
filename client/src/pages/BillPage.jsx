import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { api } from '../api';
import { BillSheet } from '../components/BillModal';
import { Spinner } from '../components/ui';
import { Logo } from '../components/Navbar';

// Public bill page opened from the WhatsApp "Send Updated Bill" link: /bill/<order-number>/<secret-token>
export default function BillPage() {
  const { orderNumber, token } = useParams();
  const [data, setData] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { api.bill(orderNumber, token).then(setData).catch((e) => setErr(e.message)); }, [orderNumber, token]);
  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      <header className="no-print border-b border-slate-100 bg-white px-4 py-3"><div className="mx-auto flex max-w-3xl items-center justify-between"><a href="/"><Logo /></a><button onClick={() => window.print()} className="btn-outline !py-2"><Printer size={15} />Print / Save PDF</button></div></header>
      <main className="mx-auto max-w-3xl px-4 py-5">
        {err ? <div className="card p-10 text-center text-sm text-rose-600">{err}</div> : !data ? <div className="py-20"><Spinner /></div> : <BillSheet order={data.order} store={data.store} mode="bill" />}
        {data && <p className="no-print mt-3 text-center text-xs text-slate-500">Questions about this bill? Message us on WhatsApp: +{data.store.whatsapp_number}</p>}
      </main>
    </div>
  );
}
