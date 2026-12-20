import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, MessageCircle, Pencil, Plus, Search, Star, Trash2 } from 'lucide-react';
import { Img, Modal, Pager, Spinner, StarPicker, Stars, toast, usePaged } from '../../components/ui';
import { CATEGORIES, customerWa, daysUntil, fmtDate, imgSrc, inr, normalizeImageUrl } from '../../utils';

const EMPTY = { name: '', brand: '', category: 'Skincare', image_url: '', highlights: '', mrp: '', cost_price: '', selling_price: '', member_price: '', stock_qty: '', batch_no: '', expiry_date: '', is_active: true };
const today = () => new Date().toISOString().slice(0, 10);

export default function Inventory({ A }) {
  const [rows, setRows] = useState(null); const [alerts, setAlerts] = useState([]); const [q, setQ] = useState(''); const [edit, setEdit] = useState(null); const [revFor, setRevFor] = useState(null);
  const load = () => { A.get('/products').then(setRows); A.get('/stock-alerts').then(setAlerts); };
  useEffect(load, []); // eslint-disable-line

  const filtered = useMemo(() => (rows || []).filter((p) => `${p.name} ${p.brand} ${p.batch_no || ''}`.toLowerCase().includes(q.toLowerCase())), [rows, q]);
  const pg = usePaged(filtered, 12, q);
  const toggle = async (p) => { try { await A.patch(`/products/${p.id}`, { is_active: !p.is_active }); load(); } catch (e) { toast(e.message, 'err'); } };
  const remove = async (p) => { if (!confirm(`Delete "${p.name}"?`)) return; try { const r = await A.del(`/products/${p.id}`); toast(r.message || 'Deleted'); load(); } catch (e) { toast(e.message, 'err'); } };
  const notified = async (a) => { await A.patch(`/stock-alerts/${a.id}`, { is_notified: true }); load(); };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-extrabold">Inventory & Restock Alerts</h1>
        <button onClick={() => setEdit({ ...EMPTY })} className="btn-primary"><Plus size={16} />Add product</button></div>
      <div className="relative max-w-md"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input !pl-10" placeholder="Search name, brand, batch…" value={q} onChange={(e) => setQ(e.target.value)} /></div>

      {!rows ? <div className="py-16"><Spinner /></div> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-[11px] uppercase text-slate-500"><tr><th className="p-3">Product</th><th className="p-3">Category</th><th className="p-3 text-right">MRP</th><th className="p-3 text-right">Cost</th><th className="p-3 text-right">Sell</th><th className="p-3 text-right">VIP</th><th className="p-3 text-right">Margin</th><th className="p-3 text-right">Stock</th><th className="p-3">Expiry</th><th className="p-3">Rating</th><th className="p-3">Active</th><th className="p-3" /></tr></thead>
            <tbody>{pg.items.map((p) => {
              const dl = p.expiry_date ? daysUntil(p.expiry_date, today()) : null;
              return (
                <tr key={p.id} className="border-b border-slate-50 hover:bg-slate-50/60">
                  <td className="p-3"><div className="flex items-center gap-2.5"><Img src={imgSrc(p)} className="h-10 w-10 rounded-lg object-cover" alt="" /><div><div className="line-clamp-1 max-w-[220px] font-semibold">{p.name}</div><div className="text-xs text-slate-500">{p.brand} · {p.batch_no || 'no batch'}</div></div></div></td>
                  <td className="p-3 text-xs">{p.category}</td><td className="p-3 text-right">{inr(p.mrp)}</td><td className="p-3 text-right text-slate-500">{inr(p.cost_price)}</td><td className="p-3 text-right">{inr(p.selling_price)}</td><td className="p-3 text-right">{inr(p.member_price)}</td>
                  <td className="p-3 text-right text-xs"><span className={p.selling_price - p.cost_price > 0 ? 'text-emerald-600' : 'text-rose-600'}>{inr(p.selling_price - p.cost_price)}</span><br /><span className="text-slate-400">VIP {inr(p.member_price - p.cost_price)}</span></td>
                  <td className="p-3 text-right"><span className="font-bold">{p.stock_qty}</span>{p.stock_qty === 0 ? <span className="chip ml-1 bg-rose-100 text-rose-700">Out</span> : p.stock_qty < 5 ? <span className="chip ml-1 bg-amber-100 text-amber-700">Low</span> : null}</td>
                  <td className="p-3 text-xs">{p.expiry_date ? fmtDate(p.expiry_date) : '-'}{dl !== null && dl <= 60 && <span className={`chip ml-1 ${dl < 0 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>{dl < 0 ? 'Expired' : `${dl}d`}</span>}</td>
                  <td className="p-3"><button onClick={() => setRevFor(p)} className="flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700 hover:bg-amber-100"><Star size={13} className="fill-amber-400 text-amber-400" />{p.review_count ? `${Number(p.avg_rating).toFixed(1)} (${p.review_count})` : 'Rate'}</button></td>
                  <td className="p-3"><button onClick={() => toggle(p)} role="switch" aria-checked={!!p.is_active} className={`relative h-6 w-11 rounded-full transition ${p.is_active ? 'bg-brand' : 'bg-slate-300'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${p.is_active ? 'left-[22px]' : 'left-0.5'}`} /></button></td>
                  <td className="p-3"><div className="flex gap-1"><button onClick={() => setEdit({ ...p, highlights: (p.highlights || []).join('\n'), expiry_date: p.expiry_date || '' })} className="btn-ghost !p-2" aria-label="Edit"><Pencil size={15} /></button><button onClick={() => remove(p)} className="btn-ghost !p-2 text-rose-600" aria-label="Delete"><Trash2 size={15} /></button></div></td>
                </tr>);
            })}</tbody>
          </table>
          <div className="px-3 pb-3"><Pager {...pg.pager} /></div>
        </div>)}

      <div className="card p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold"><AlertTriangle size={16} className="text-amber-500" />Customer restock requests <span className="chip bg-amber-100 text-amber-700">{alerts.filter((a) => !a.is_notified).length} waiting</span></h2>
        {alerts.length === 0 ? <p className="text-sm text-slate-500">No requests yet. When a customer taps "Notify Me" on an out-of-stock item, it shows up here.</p> : (
          <div className="grid gap-2 md:grid-cols-2">{alerts.map((a) => (
            <div key={a.id} className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${a.is_notified ? 'border-slate-100 opacity-60' : 'border-amber-200 bg-amber-50/50'}`}>
              <div className="min-w-0"><div className="line-clamp-1 text-sm font-semibold">{a.product_name}</div><div className="text-xs text-slate-500">{a.customer_phone} · {a.stock_qty > 0 ? <b className="text-emerald-600">In stock ({a.stock_qty})</b> : 'Still out of stock'}</div></div>
              <div className="flex shrink-0 gap-1.5"><a href={customerWa(a.customer_phone, `Hi! Good news from Vertex Health: "${a.product_name}" is back in stock. Order now: ${location.origin}`)} target="_blank" rel="noreferrer" onClick={() => notified(a)} className="btn !bg-[#25D366] !px-2.5 !py-1.5 text-xs text-white"><MessageCircle size={14} />Notify</a>
                {!a.is_notified && <button onClick={() => notified(a)} className="btn-ghost !px-2 !py-1.5 text-xs">Done</button>}</div>
            </div>))}</div>)}
      </div>
      {revFor && <ReviewsModal A={A} product={revFor} onClose={() => { setRevFor(null); load(); }} />}
      {edit && <ProductForm A={A} initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function toForm(p) {
  const f = new FormData();
  ['name', 'brand', 'category', 'image_url', 'mrp', 'cost_price', 'selling_price', 'member_price', 'stock_qty', 'batch_no'].forEach((k) => f.append(k, p[k] ?? ''));
  f.append('expiry_date', p.expiry_date || ''); f.append('is_active', p.is_active ? '1' : '0');
  f.append('highlights', Array.isArray(p.highlights) ? JSON.stringify(p.highlights) : JSON.stringify(String(p.highlights || '').split('\n')));
  if (p.file) f.append('image', p.file);
  return f;
}

function ProductForm({ A, initial, onClose, onSaved }) {
  const [p, setP] = useState({ ...initial }); const [busy, setBusy] = useState(false); const [fk, setFk] = useState(0);
  const [storage, setStorage] = useState(null);
  useEffect(() => { A.get('/storage').then(setStorage).catch(() => {}); }, []); // eslint-disable-line
  const set = (k) => (e) => setP({ ...p, [k]: e.target.value });
  const margin = Number(p.selling_price) - Number(p.cost_price), vipMargin = Number(p.member_price) - Number(p.cost_price);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const body = toForm({ ...p, image_url: normalizeImageUrl(p.image_url) }); if (p.id) await A.putForm(`/products/${p.id}`, body); else await A.postForm('/products', body); toast('Product saved'); onSaved(); }
    catch (err) { toast(err.message, 'err'); } finally { setBusy(false); }
  };
  // plain function (NOT a component): a component defined inside render remounts on every keystroke and steals focus
  const num = (k, l) => <div key={k}><label className="label">{l}</label><input className="input" type="number" inputMode="decimal" min="0" step="0.01" required value={p[k]} onChange={set(k)} /></div>;
  return (
    <Modal title={p.id ? 'Edit product' : 'Add product'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Name</label><input className="input" required value={p.name} onChange={set('name')} /></div><div><label className="label">Brand</label><input className="input" required value={p.brand} onChange={set('brand')} /></div></div>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Category</label><select className="input" value={p.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className="label">Upload image</label><input type="file" accept="image/png,image/jpeg,image/webp" className="input !p-1.5 text-xs" key={fk} onChange={(e) => setP({ ...p, file: e.target.files[0] })} /></div></div>
        <div><label className="label">Image link (optional)</label>
          <div className="flex items-center gap-3">
            <Img src={imgSrc({ image_url: p.file ? '' : p.image_url })} className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 object-cover" alt="Preview" />
            <div className="flex-1"><input className="input" value={p.image_url || ''} onChange={set('image_url')} placeholder="https://… direct image link" />
              {(p.image_url || p.file) && <button type="button" onClick={() => { setP({ ...p, image_url: '', file: null }); setFk(fk + 1); }} className="mt-1 text-xs font-semibold text-rose-600 hover:underline">Remove image</button>}</div>
          </div>
          {storage && !storage.permanent && <p className="mt-1 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">Uploaded photos are saved on this server's disk, which free hosting (Render) erases on every restart or deploy. Use an image link instead, or set the CLOUDINARY_* variables on the server for permanent storage.</p>}
          {storage?.permanent && <p className="mt-1 text-[11px] text-emerald-700">Uploads are stored permanently on {storage.provider}.</p>}
          <p className="mt-1 text-[11px] text-slate-500">Use a direct image link (ends with .jpg/.png/.webp). Google Drive, Imgur and Dropbox share links are converted automatically. Leave empty for the default picture.</p></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{num('mrp', 'MRP ₹')}{num('cost_price', 'Cost price ₹ (hidden)')}{num('selling_price', 'Selling price ₹')}{num('member_price', 'VIP member price ₹')}</div>
        {p.selling_price !== '' && p.cost_price !== '' && <p className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${margin > 0 && vipMargin > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>Margin: {inr(margin)} regular · {inr(vipMargin)} at VIP price{vipMargin <= 0 ? ' — you lose money on VIP orders!' : ''}</p>}
        <div className="grid grid-cols-3 gap-3">{num('stock_qty', 'Stock qty')}<div><label className="label">Batch no.</label><input className="input" value={p.batch_no || ''} onChange={set('batch_no')} /></div><div><label className="label">Expiry date</label><input type="date" className="input" value={p.expiry_date || ''} onChange={set('expiry_date')} /></div></div>
        <div><label className="label">Highlights (one per line)</label><textarea className="input" rows={3} value={p.highlights} onChange={set('highlights')} /></div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-teal-600" checked={!!p.is_active} onChange={(e) => setP({ ...p, is_active: e.target.checked })} />Visible on store</label>
        <button disabled={busy} className="btn-primary w-full">{busy ? 'Saving…' : 'Save product'}</button>
      </form>
    </Modal>
  );
}

function ReviewsModal({ A, product, onClose }) {
  const [rows, setRows] = useState(null); const [reply, setReply] = useState({}); const [n, setN] = useState({ rating: 5, comment: '' });
  const load = () => A.get(`/reviews?product_id=${product.id}`).then(setRows);
  useEffect(() => { load(); }, []); // eslint-disable-line
  const pg = usePaged(rows || [], 6, rows?.length);
  const addRating = async () => { try { await A.post('/reviews', { product_id: product.id, ...n }); setN({ rating: 5, comment: '' }); toast('Team rating added'); load(); } catch (e) { toast(e.message, 'err'); } };
  const saveReply = async (r) => { try { await A.patch(`/reviews/${r.id}`, { admin_reply: reply[r.id] ?? r.admin_reply ?? '' }); toast('Reply saved'); setReply((x) => { const c = { ...x }; delete c[r.id]; return c; }); load(); } catch (e) { toast(e.message, 'err'); } };
  const del = async (r) => { if (confirm('Delete this review permanently?')) { await A.del(`/reviews/${r.id}`); load(); } };
  return (
    <Modal title={`Reviews: ${product.name}`} onClose={onClose} wide>
      <div className="mb-4 rounded-2xl border border-brand/30 bg-brand-50/40 p-3">
        <div className="mb-2 text-sm font-bold">Add rating as "Vertex Health Team"</div>
        <StarPicker value={n.rating} onChange={(v) => setN({ ...n, rating: v })} />
        <textarea className="input mt-2" rows={2} placeholder="Comment (optional)" value={n.comment} onChange={(e) => setN({ ...n, comment: e.target.value })} />
        <button onClick={addRating} className="btn-primary mt-2">Add rating</button>
        <p className="mt-1 text-[11px] text-slate-500">Shown publicly with a "Vertex Health Team" label, not as a customer review.</p>
      </div>
      {!rows ? <Spinner /> : rows.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">No reviews yet.</p> : (
        <div className="space-y-3">{pg.items.map((r) => (
          <div key={r.id} className="rounded-xl border border-slate-100 p-3">
            <div className="flex items-start justify-between gap-2"><div><div className="flex items-center gap-2 text-sm font-semibold">{r.user_name}{r.is_admin ? <span className="chip bg-brand-50 text-brand-dark">Team</span> : <span className="chip bg-emerald-50 text-emerald-700">Verified</span>}{!r.is_admin && <span className="text-xs font-normal text-slate-400">{r.customer_phone}</span>}</div><Stars value={r.rating} size={13} /></div>
              <button onClick={() => del(r)} className="btn-ghost !p-2 text-rose-600" aria-label="Delete review"><Trash2 size={15} /></button></div>
            {r.comment && <p className="mt-1 text-sm text-slate-600">{r.comment}</p>}
            <div className="mt-2 flex gap-2"><input className="input" placeholder={r.is_admin ? 'Replies are for customer reviews' : 'Write a public reply…'} disabled={!!r.is_admin} value={reply[r.id] ?? r.admin_reply ?? ''} onChange={(e) => setReply({ ...reply, [r.id]: e.target.value })} />
              {!r.is_admin && <button onClick={() => saveReply(r)} className="btn-outline">{r.admin_reply ? 'Update' : 'Reply'}</button>}</div>
          </div>))}</div>)}
      <Pager {...pg.pager} />
    </Modal>
  );
}
