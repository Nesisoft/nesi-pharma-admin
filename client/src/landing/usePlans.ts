import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/config';

// GET /api/public/license/plans: the plans set on the Tier Configs page
export interface Plan {
  code: string;
  name: string;
  description: string | null;
  price: string;
  currency: string;
  durationDays: number;
  color: string | null;
  limits: { maxUsers: number; maxBranches: number; maxProducts: number };
  features: Record<string, boolean>;
}

export interface CatalogueFeature {
  key: string;
  name: string;
  category: string;
}

export type PlansState =
  | { status: 'loading' }
  | { status: 'ready'; plans: Plan[]; catalogue: CatalogueFeature[] }
  | { status: 'error' };

// The server sleeps when idle (Render free tier) and takes about a minute to wake
export const SLOW_AFTER_MS = 6000;
export const GIVE_UP_AFTER_MS = 100000;

export const isFreePlan = (plan: Plan) => Number(plan.price) === 0;

/** The plans on offer, live from the admin platform. Asking for them also wakes the server for the forms. */
export function usePlans() {
  const [state, setState] = useState<PlansState>({ status: 'loading' });
  const [slow, setSlow] = useState(false);

  // Returns a cancel function (used when the page unmounts)
  const load = useCallback(() => {
    let cancelled = false;
    const controller = new AbortController();
    setState({ status: 'loading' });
    setSlow(false);
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    const giveUp = window.setTimeout(() => controller.abort(), GIVE_UP_AFTER_MS);

    fetch(`${API_BASE_URL}/public/license/plans`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = await response.json();
        const plans: Plan[] = Array.isArray(body?.data?.plans) ? body.data.plans : [];
        const catalogue: CatalogueFeature[] = Array.isArray(body?.data?.features) ? body.data.features : [];
        if (!cancelled) setState(plans.length ? { status: 'ready', plans, catalogue } : { status: 'error' });
      })
      .catch(() => {
        // Includes giving up after GIVE_UP_AFTER_MS
        if (!cancelled) setState({ status: 'error' });
      })
      .finally(() => {
        window.clearTimeout(slowTimer);
        window.clearTimeout(giveUp);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(slowTimer);
      window.clearTimeout(giveUp);
      controller.abort();
    };
  }, []);

  useEffect(() => load(), [load]);

  return { state, slow, load };
}
