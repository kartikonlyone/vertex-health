import { useEffect, useMemo, useState } from 'react';
import { Ban, CheckCircle2, Clock, Copy, Pause, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { Spinner, toast } from '../../components/ui';
import { hhmm } from '../../utils';

const LABEL_RE = /^(.*?)\s*\((\d{1,2}):(\d{2})\s*([AP]M)\s*-\s*(\d{1,2}):(\d{2})\s*([AP]M)\)\s*$/i;
const to24 = (h, m, ap) => `${String((Number(h) % 12) + (/pm/i.test(ap) ? 12 : 0)).padStart(2, '0')}:${m}`;
// "Evening (6:00 PM - 9:00 PM)" -> {name:'Evening', from:'18:00', to:'21:00'}
const parseLabel = (label) => { const m = LABEL_RE.exec(label || ''); return m ? { name: m[1], from: to24(m[2], m[3], m[4]), to: to24(m[5], m[6], m[7]) } : { name: label || '', from: '', to: '' }; };
const buildLabel = ({ name, from, to }) => (from && to ? `${name.trim()} (${hhmm(from)} - ${hhmm(to)})` : name.trim());
const nowIST = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
const PRESETS = [{ name: 'Morning', from: '10:00', to: '12:00', cutoff: '09:30' }, { name: 'Afternoon', from: '14:00', to: '16:00', cutoff: '13:30' }, { name: 'Evening', from: '18:00', to: '21:00', cutoff: '17:30' }];
const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const tomorrowIST = () => new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const minus30 = (t) => { const [h, m] = t.split(':').map(Number); const x = Math.max(0, h * 60 + m - 30); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
const EMPTY = { id: null, name: '', from: '', to: '', cutoff: '', max: '30', is_active: true, repeat: 'daily', date: '' };

function problems(f) {
  const out = [];
  if (!f.name.trim()) out.push('Give the slot a name, for example Morning.');
  if (f.from && f.to && f.to <= f.from) out.push('The end time must be after the start time.');
  if (f.cutoff && f.from && f.cutoff > f.from) out.push('The order cutoff should be before the slot starts.');
  if (!f.cutoff) out.push('Choose the order cutoff time.');
  if (!(Number(f.max) >= 1 && Number(f.max) <= 500)) out.push('Max orders per day must be between 1 and 500.');
  if (f.repeat === 'once' && !f.date) out.push('Choose the date for this one-day slot.');
  if (f.repeat === 'once' && f.date && f.date < todayIST()) out.push('The date of a one-day slot cannot be in the past.');
  return out;
}

export default function SlotsManager({ A }) {
  const [rows, setRows] = useState(null); const [form, setForm] = useState(null); const [busy, setBusy] = useState(false); const [now, setNow] = useState(nowIST());
  const load = () => A.get('/slots').then(setRows).catch((e) => toast(e.message, 'err'));
  useEffect(() => { load(); const t = setInterval(() => setNow(nowIST()), 30000); return () => clearInterval(t); }, []); // eslint-disable-line

  const edit = (s) => { const p = parseLabel(s.slot_label); setForm({ id: s.id, name: p.name, from: p.from, to: p.to, cutoff: String(s.cutoff_time).slice(0, 5), max: String(s.max_orders), is_active: !!s.is_active, repeat: s.slot_date ? 'once' : 'daily', date: s.slot_date || '' }); };
  const copy = (s) => { const p = parseLabel(s.slot_label); setForm({ ...EMPTY, name: p.name, from: p.from, to: p.to, cutoff: String(s.cutoff_time).slice(0, 5), max: String(s.max_orders) }); };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const errs = form ? problems(form) : [];

  const save = async (e) => {
    e.preventDefault(); if (errs.length) return; setBusy(true);
    try {
      await A.post('/slots', { id: form.id || undefined, slot_label: buildLabel(form), cutoff_time: form.cutoff, max_orders: Number(form.max), is_active: form.is_active, slot_date: form.repeat === 'once' ? form.date : null });
      toast(form.id ? 'Slot updated' : 'Slot added'); setForm(null); load();
    } catch (er) { toast(er.message, 'err'); } finally { setBusy(false); }
  };
  const toggleActive = async (s) => { try { await A.post('/slots', { id: s.id, slot_label: s.slot_label, cutoff_time: String(s.cutoff_time).slice(0, 5), max_orders: s.max_orders, is_active: !s.is_active, slot_date: s.slot_date || null }); toast(s.is_active ? 'Slot paused. Customers will not see it.' : 'Slot is live again'); load(); } catch (e) { toast(e.message, 'err'); } };
  const closeToday = async (s) => { try { await A.patch(`/slots/${s.id}/close-today`, { closed: !s.closed_today }); toast(s.closed_today ? 'Slot reopened for today' : 'Slot closed for today. It opens again tomorrow.'); load(); } catch (e) { toast(e.message, 'err'); } };
  const del = async (s) => { if (!confirm(`Delete the slot "${s.slot_label}"?`)) return; try { const r = await A.del(`/slots/${s.id}`); toast(r.message || 'Slot deleted'); load(); } catch (e) { toast(e.message, 'err'); } };

  const sorted = useMemo(() => rows || [], [rows]);
  return (
    <section className="card p-4" aria-label="Delivery slots">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div><h2 className="text-sm font-bold">Delivery slots</h2><p className="text-[11px] text-slate-500">Customers order before the cutoff and choose from the slots that are open.</p></div>
        {!form && <button onClick={() => setForm({ ...EMPTY })} className="btn-primary !px-3 !py-2 text-xs"><Plus size={14} />Add slot</button>}
      </div>

      {form && (
        <form onSubmit={save} className="mb-4 space-y-3 rounded-2xl border border-brand/30 bg-brand-50/40 p-3">
          <div className="flex items-center justify-between"><div className="text-sm font-bold">{form.id ? 'Edit slot' : 'New slot'}</div><button type="button" onClick={() => setForm(null)} className="rounded-full p-1 text-slate-500 hover:bg-white" aria-label="Cancel"><X size={16} /></button></div>
          {!form.id && <div className="flex flex-wrap gap-1.5"><span className="self-center text-[11px] font-semibold text-slate-500">Quick start:</span>{PRESETS.map((p) => <button type="button" key={p.name} onClick={() => setForm({ ...form, ...p, cutoff: p.cutoff })} className="rounded-full bg-white px-3 py-1 text-xs font-semibold ring-1 ring-slate-200 hover:ring-brand">{p.name}</button>)}</div>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="col-span-2 sm:col-span-1"><label className="label">Slot name</label><input className="input" value={form.name} onChange={set('name')} placeholder="Evening" maxLength={40} /></div>
            <div><label className="label">From</label><input type="time" className="input" value={form.from} onChange={set('from')} /></div>
            <div><label className="label">To</label><input type="time" className="input" value={form.to} onChange={set('to')} /></div>
            <div><label className="label">Order cutoff</label><input type="time" className="input" value={form.cutoff} onChange={set('cutoff')} /></div>
            <div><label className="label">Max orders / day</label><input type="number" min="1" max="500" className="input" value={form.max} onChange={set('max')} /></div>
          </div>
          <div>
            <label className="label">Repeats</label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-white p-1 text-xs font-semibold ring-1 ring-slate-200" role="group" aria-label="Repeats">
                {[['daily', 'Every day'], ['once', 'One day only']].map(([k, l]) => <button type="button" key={k} aria-pressed={form.repeat === k} onClick={() => setForm({ ...form, repeat: k, date: k === 'once' ? form.date || todayIST() : '' })} className={`rounded-lg px-3 py-1.5 ${form.repeat === k ? 'bg-brand text-white' : 'text-slate-600'}`}>{l}</button>)}
              </div>
              {form.repeat === 'once' && <>
                <input type="date" className="input !w-auto" min={todayIST()} value={form.date} onChange={set('date')} aria-label="Date of the one-day slot" />
                <button type="button" onClick={() => setForm({ ...form, date: todayIST() })} className="btn-outline !px-2.5 !py-1.5 text-xs">Today</button>
                <button type="button" onClick={() => setForm({ ...form, date: tomorrowIST() })} className="btn-outline !px-2.5 !py-1.5 text-xs">Tomorrow</button></>}
            </div>
          </div>
          {form.cutoff && (() => {
            const today = todayIST(), tomorrow = tomorrowIST(), forToday = form.repeat === 'daily' || form.date === today, forTomorrow = form.repeat === 'daily' || form.date === tomorrow;
            const passed = now >= `${form.cutoff}:00`; const fix = form.from ? (minus30(form.from) > now.slice(0, 5) ? minus30(form.from) : form.from > now.slice(0, 5) ? form.from : null) : null;
            return (
              <div className="space-y-1 rounded-xl bg-white p-2.5 text-xs" data-testid="slot-availability">
                {forToday && (!passed
                  ? <div className="font-semibold text-emerald-700">✓ Offered for TODAY: customers can order until {hhmm(form.cutoff)}.</div>
                  : <div className="font-semibold text-amber-700">Not offered for today: the cutoff {hhmm(form.cutoff)} has already passed (it is {hhmm(now.slice(0, 5))} now). Customers will see it from tomorrow.
                      {fix ? <button type="button" onClick={() => setForm({ ...form, cutoff: fix })} className="ml-2 rounded-lg bg-amber-100 px-2 py-0.5 font-bold text-amber-800 underline">Set cutoff to {hhmm(fix)} to offer it today</button>
                        : form.from ? <span className="ml-1 font-normal">This slot has already started today, so it can only be offered for tomorrow.</span> : null}</div>)}
                {forTomorrow && <div className="text-slate-600">✓ Offered for TOMORROW.</div>}
                {!forToday && !forTomorrow && <div className="text-slate-600">Customers can book only today or tomorrow, so this slot becomes visible on the day before {form.date}.</div>}
                {form.repeat === 'once' && forToday && !forTomorrow && <div className="text-slate-500">One-day slot: it disappears by itself after today.</div>}
              </div>);
          })()}
          <div className="rounded-xl bg-white p-2.5 text-xs"><span className="text-slate-500">Customers will see: </span><b data-testid="slot-label-preview">{buildLabel(form) || '…'}</b>{form.cutoff && <span className="text-slate-500"> · order before {hhmm(form.cutoff)}</span>}</div>
          {errs.length > 0 && <ul className="space-y-0.5 text-xs text-rose-600">{errs.map((x) => <li key={x}>• {x}</li>)}</ul>}
          <div className="flex gap-2"><button type="button" onClick={() => setForm(null)} className="btn-outline flex-1">Cancel</button><button disabled={busy || errs.length > 0} className="btn-primary flex-1">{busy ? 'Saving…' : form.id ? 'Save slot' : 'Add slot'}</button></div>
        </form>
      )}

      {!rows ? <Spinner /> : sorted.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">No slots yet. Add your first delivery slot so customers can order.</p> : (
        <ul className="space-y-3">{sorted.map((s) => {
          const passed = now >= s.cutoff_time; const live = s.is_active && !s.closed_today;
          const today = todayIST(); const expired = s.slot_date && s.slot_date < today;
          const chip = expired ? ['Expired', 'bg-slate-200 text-slate-600'] : !s.is_active ? ['Paused', 'bg-slate-200 text-slate-600'] : s.closed_today ? ['Closed today', 'bg-rose-100 text-rose-700'] : passed ? ['Cutoff passed for today', 'bg-amber-100 text-amber-700'] : ['Open for today', 'bg-emerald-100 text-emerald-700'];
          return (
            <li key={s.id} className={`rounded-2xl border p-3 ${live ? 'border-slate-100 bg-slate-50' : 'border-slate-100 bg-slate-50/60 opacity-90'}`} data-slot={s.slot_label}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><div className="text-sm font-bold">{s.slot_label}</div><div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><Clock size={12} />Order before {hhmm(s.cutoff_time)} · up to {s.max_orders} orders a day</div></div>
                <div className="flex flex-wrap justify-end gap-1">{s.slot_date && <span className="chip bg-sky-100 text-sky-700">{s.slot_date === today ? 'Today only' : s.slot_date === tomorrowIST() ? 'Tomorrow only' : `Only ${s.slot_date}`}</span>}<span className={`chip ${chip[1]}`}>{chip[0]}</span></div>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {[['Today', s.booked_today], ['Tomorrow', s.booked_tomorrow]].map(([l, n]) => { const pct = Math.min(100, Math.round((n / s.max_orders) * 100)); return (
                  <div key={l}><div className="flex justify-between text-[11px] font-semibold text-slate-600"><span>{l}</span><span>{n} / {s.max_orders} booked{n >= s.max_orders ? ' · FULL' : ''}</span></div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200"><div className={`h-full rounded-full ${pct >= 100 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-brand'}`} style={{ width: `${pct}%` }} /></div></div>); })}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button onClick={() => edit(s)} className="btn-outline !px-2.5 !py-1.5 text-xs"><Pencil size={13} />Edit</button>
                <button onClick={() => copy(s)} className="btn-outline !px-2.5 !py-1.5 text-xs"><Copy size={13} />Duplicate</button>
                <button onClick={() => toggleActive(s)} className="btn-outline !px-2.5 !py-1.5 text-xs">{s.is_active ? <><Pause size={13} />Pause</> : <><Play size={13} />Resume</>}</button>
                {s.is_active && <button onClick={() => closeToday(s)} className={`btn !px-2.5 !py-1.5 text-xs ${s.closed_today ? 'bg-emerald-600 text-white' : 'btn-outline'}`}>{s.closed_today ? <><CheckCircle2 size={13} />Reopen today</> : <><Ban size={13} />Close for today</>}</button>}
                <button onClick={() => del(s)} className="btn-ghost !px-2 !py-1.5 text-xs text-rose-600" aria-label={`Delete ${s.slot_label}`}><Trash2 size={14} /></button>
              </div>
            </li>);
        })}</ul>
      )}
    </section>
  );
}
