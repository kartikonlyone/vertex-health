import { Clock, Truck } from 'lucide-react';
import { buildSlotOptions, countdownTo, useClock } from './useClock';
import { hhmm } from '../utils';

export default function AnnouncementBar({ config }) {
  const clock = useClock(config);
  if (!config) return <div className="h-8 bg-slate-900" />;
  const opts = buildSlotOptions(config, clock).filter((o) => !o.full);
  const next = opts[0];
  let eta = null;
  if (next) {
    const cd = next.day === 'Today' ? countdownTo(next.slot.cutoff_time, clock.time) : null;
    eta = cd
      ? `Order within ${cd} for today's ${next.slot.slot_label.split(' (')[0]} delivery`
      : `Next delivery: ${next.day} ${next.slot.slot_label}`;
  }
  return (
    <div className="bg-slate-900 text-[12px] text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-5 gap-y-0.5 px-4 py-1.5 text-center">
        {config.store_status === 'Closed' ? (
          <span className="font-semibold text-amber-300">{config.status_message || 'We are temporarily closed. You can browse, and orders will reopen soon.'}</span>
        ) : (
          <>
            {config.announcement_text && <span className="flex items-center gap-1.5"><Truck size={13} className="text-emerald-400" />{config.announcement_text}</span>}
            {config.store_status === 'NextSlot' && <span className="font-semibold text-amber-300">Accepting orders for the next slot only</span>}
            {eta && <span className="flex items-center gap-1.5 text-teal-200"><Clock size={13} />{eta}</span>}
          </>
        )}
      </div>
    </div>
  );
}
