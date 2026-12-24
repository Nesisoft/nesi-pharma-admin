import { CheckIcon } from '@heroicons/react/24/outline';
import { button } from './buttons';
import type { Asked } from './RequestDialog';
import { APP_FEATURE_KEYS, PRICE_ON_REQUEST } from './site';
import { isFreePlan, type CatalogueFeature, type Plan, type PlansState } from './usePlans';

const FEATURES_PER_CARD = 8;

/** "GHS 2,999" for every visitor: a browser set to Ghana would write GH₵, unlike the rest of the page */
function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-GH', {
      style: 'currency',
      currency,
      currencyDisplay: 'code',
      maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount);
  } catch {
    // Not an ISO currency code
    return `${currency} ${amount.toLocaleString()}`;
  }
}

/** How many months a plan's price pays for; null when it isn't a number of whole months */
function monthsPaid(days: number): number | null {
  if (days >= 360 && days <= 366) return 12;
  if (days >= 28 && days <= 31) return 1;
  return days > 0 && days % 30 === 0 ? days / 30 : null;
}

/**
 * A plan's price as its card shows it: what a month costs, and right under it
 * what is really paid and how often. The month is rounded up, never down, so
 * twelve of them are never less than the year.
 */
function priceOf(plan: Plan): { price: string; notes: string[] } {
  if (PRICE_ON_REQUEST.has(plan.code)) return { price: "Let's talk", notes: ['We agree a price', 'for your branches'] };
  if (isFreePlan(plan)) return { price: 'Free', notes: ['No licence key needed'] };
  const amount = Number(plan.price);
  if (!Number.isFinite(amount)) return { price: 'Contact us', notes: [] };
  const whole = formatAmount(amount, plan.currency);
  const months = monthsPaid(plan.durationDays);
  if (months === null) return { price: whole, notes: [`for ${plan.durationDays} days`] };
  if (months === 1) return { price: whole, notes: ['a month'] };
  return {
    price: formatAmount(Math.ceil(amount / months), plan.currency),
    notes: ['a month', `Paid ${months === 12 ? 'yearly' : `every ${months} months`}, ${whole}`],
  };
}

function limitText(value: number, one: string, many: string): string {
  if (value === -1) return `Unlimited ${many}`;
  return `${value.toLocaleString()} ${value === 1 ? one : many}`;
}

interface Props {
  state: PlansState;
  slow: boolean;
  onTryAgain: () => void;
  onAsk: (asked: Asked) => void;
}

/**
 * The plans on offer, live from the admin platform, with what each adds over the
 * one before it
 */
export default function PlansSection({ state, slow, onTryAgain, onAsk }: Props) {
  return (
    <section id="plans" className="scroll-mt-14 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-3xl font-black sm:text-4xl">Start free, pay when you grow</h2>
          <p className="mt-4 text-lg text-black/75">
            Each plan adds users, branches and features to the one before. Your data stays when you change plan.
          </p>
        </div>

        {state.status === 'loading' && (
          <div className="mt-14" role="status" aria-live="polite">
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="h-96 rounded-3xl bg-shelf motion-safe:animate-pulse" />
              ))}
            </div>
            <p className="mt-6 text-center text-black/70">
              {slow ? 'Loading the plans: the server is waking up, which can take up to a minute.' : 'Loading the plans…'}
            </p>
          </div>
        )}

        {state.status === 'error' && (
          <div className="mx-auto mt-14 max-w-xl rounded-3xl bg-shelf p-10 text-center">
            <p className="text-lg">The plans couldn&apos;t be loaded. Try again, or ask us for the prices.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={onTryAgain} className={button.black}>
                Try again
              </button>
              <button type="button" onClick={() => onAsk({ kind: 'LICENCE' })} className={button.onWhite}>
                Request a licence
              </button>
            </div>
          </div>
        )}

        {state.status === 'ready' && <PlanCards plans={state.plans} catalogue={state.catalogue} onAsk={onAsk} />}
      </div>
    </section>
  );
}

function PlanCards({ plans, catalogue, onAsk }: { plans: Plan[]; catalogue: CatalogueFeature[]; onAsk: Props['onAsk'] }) {
  const shown = catalogue.filter((feature) => APP_FEATURE_KEYS.has(feature.key) || feature.category === 'support');
  const columns = plans.length >= 4 ? 'lg:grid-cols-4' : plans.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2';

  return (
    <div className={`mt-14 grid gap-5 md:grid-cols-2 ${columns}`}>
      {plans.map((plan, index) => {
        const previous = index > 0 ? plans[index - 1] : null;
        const included = shown.filter((feature) => plan.features[feature.key]);
        const listed = previous ? included.filter((feature) => !previous.features[feature.key]) : included;
        const { price, notes } = priceOf(plan);
        const isFree = isFreePlan(plan);

        return (
          <article key={plan.code} className="flex flex-col rounded-3xl bg-shelf p-6 xl:p-7">
            <h3 className="font-display text-xl font-bold">{plan.name}</h3>
            <p className="mt-3">
              <span className="block font-display text-3xl font-black xl:text-4xl">{price}</span>
              {/* As tall as two lines here and three below, so the buttons beside each other line up */}
              <span className="block text-black/75 lg:min-h-[3rem]">
                {notes.map((note) => (
                  <span key={note} className="block">
                    {note}
                  </span>
                ))}
              </span>
            </p>
            <p className="mt-3 text-black/75 lg:min-h-[4.5rem]">{plan.description}</p>

            <button
              type="button"
              onClick={() => onAsk(isFree ? { kind: 'FREE_VERSION' } : { kind: 'LICENCE', planCode: plan.code })}
              className={`${isFree ? button.blue : button.black} mt-6 !px-4`}
              aria-label={isFree ? undefined : `Request a licence for ${plan.name}`}
            >
              {isFree ? 'Get the free version' : 'Request a licence'}
            </button>

            <ul className="mt-6 space-y-1 font-semibold">
              <li>{limitText(plan.limits.maxUsers, 'user', 'users')}</li>
              <li>{limitText(plan.limits.maxBranches, 'branch', 'branches')}</li>
              <li>{limitText(plan.limits.maxProducts, 'product', 'products')}</li>
            </ul>

            <div className="mt-5 border-t border-black/15 pt-5">
              {previous && (
                <p className="mb-2 font-semibold">
                  Everything in {previous.name}
                  {listed.length > 0 ? ', plus:' : ', with higher limits.'}
                </p>
              )}
              <ul className="space-y-2">
                {listed.slice(0, FEATURES_PER_CARD).map((feature) => (
                  <li key={feature.key} className="flex gap-2.5">
                    <CheckIcon className="mt-1 h-4 w-4 flex-none stroke-[3] text-brand" aria-hidden="true" />
                    {feature.name}
                  </li>
                ))}
                {listed.length > FEATURES_PER_CARD && <li className="pl-[1.625rem] text-black/70">and {listed.length - FEATURES_PER_CARD} more</li>}
              </ul>
            </div>
          </article>
        );
      })}
    </div>
  );
}
