import { monthFromNow } from './Screens';

const BATCHES = [
  { months: 2, width: 'w-[34%]', first: true },
  { months: 9, width: 'w-[68%]', first: false },
  { months: 14, width: 'w-full', first: false },
];

/**
 * What the till knows about one medicine: its batches as capsules, as long as
 * the time they have left. The one to sell first is the red and amber one of the app's icon.
 */
export default function BatchGauge({ className = '' }: { className?: string }) {
  return (
    <div className={`rounded-3xl bg-coal p-5 text-white sm:p-6 ${className}`}>
      <p className="font-display text-xl font-black sm:text-2xl">Amoxicillin 250 mg</p>
      <p className="mt-0.5 text-sm text-white/75">3 batches on the shelf, and how long each has left</p>
      <ul className="mt-4 space-y-3">
        {BATCHES.map((batch) => (
          <li key={batch.months} className="grid grid-cols-[1fr_auto] items-center gap-4 text-sm">
            <span className={`relative block h-7 overflow-hidden rounded-full ${batch.first ? 'bg-capsule' : 'bg-brand'} ${batch.width}`}>
              {batch.first && <span className="absolute inset-y-0 left-0 w-1/2 bg-capsule-red" />}
            </span>
            <span className="text-right">
              {batch.first ? <strong>Sell first, </strong> : null}
              {monthFromNow(batch.months)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
