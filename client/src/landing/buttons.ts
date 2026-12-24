// The landing page's buttons are capsules, like the one in the app's icon
const base =
  'inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold transition-colors ' +
  'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-label ' +
  'disabled:cursor-not-allowed disabled:opacity-60';

export const button = {
  amber: `${base} bg-capsule text-black hover:bg-capsule-light`,
  black: `${base} bg-black text-white hover:bg-coal-light`,
  white: `${base} bg-white text-black hover:bg-shelf-dark`,
  onBlack: `${base} border border-white/60 text-white hover:border-white hover:bg-white/10`,
  onWhite: `${base} border border-black/40 text-black hover:border-black hover:bg-black/5`,
};

export const link =
  'rounded underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-label';
