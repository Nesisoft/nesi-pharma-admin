// The landing page's small drawings, in the app's blue. One capsule in each is the red
// and amber one of the app's icon: the one the drawing is about.
const AMBER = '#ffb52e';
const RED = '#c8302c';
const BLUE = '#2563eb';
const LIGHT = '#60a5fa';
const DEEP = '#1e3a8a';

/** A capsule lying down: the icon's, its left part red, or a plain blue one (red={0}) */
function Capsule({ x, y, width, height = 28, red = 0.5, turn = 0 }: { x: number; y: number; width: number; height?: number; red?: number; turn?: number }) {
  const r = height / 2;
  const split = x + width * red;
  return (
    <g transform={turn ? `rotate(${turn} ${x + width / 2} ${y + r})` : undefined}>
      <rect x={x} y={y} width={width} height={height} rx={r} fill={red > 0 ? AMBER : LIGHT} />
      {red > 0 && <path d={`M${split} ${y}H${x + r}a${r} ${r} 0 0 0 0 ${height}H${split}Z`} fill={RED} />}
    </g>
  );
}

const frame = { viewBox: '0 0 260 150', className: 'h-auto w-full', 'aria-hidden': true } as const;

/** A receipt coming out, a capsule going over the counter */
export function SellDrawing() {
  return (
    <svg {...frame}>
      <path d="M92 18h76v96l-12.7-9-12.6 9-12.7-9-12.7 9-12.6-9L92 114Z" fill="#fff" />
      <path d="M106 38h48M106 54h48M106 70h30" stroke={DEEP} strokeWidth="6" strokeLinecap="round" />
      <path d="M140 88h14" stroke={BLUE} strokeWidth="8" strokeLinecap="round" />
      <rect x="20" y="126" width="220" height="10" rx="5" fill={DEEP} />
      <Capsule x={28} y={94} width={58} height={26} />
      <Capsule x={178} y={94} width={58} height={26} red={0} />
    </svg>
  );
}

/** A shelf of capsules in order; the one that expires first is taken out */
export function ExpiryDrawing() {
  return (
    <svg {...frame}>
      <rect x="20" y="62" width="220" height="10" rx="5" fill={DEEP} />
      <rect x="20" y="126" width="220" height="10" rx="5" fill={DEEP} />
      <Capsule x={96} y={34} width={64} height={26} red={0} />
      <Capsule x={170} y={34} width={64} height={26} red={0} />
      <Capsule x={96} y={98} width={64} height={26} red={0} />
      <Capsule x={170} y={98} width={64} height={26} red={0} />
      <Capsule x={14} y={24} width={64} height={26} red={1 - 13 / 64} turn={-24} />
    </svg>
  );
}

/** A carton that arrived, checked against the order */
export function BuyDrawing() {
  return (
    <svg {...frame}>
      <rect x="20" y="126" width="220" height="10" rx="5" fill={DEEP} />
      <path d="M50 58h104v68H50Z" fill={BLUE} />
      <path d="M50 58l14-24h76l14 24Z" fill={DEEP} />
      <rect x="92" y="34" width="20" height="50" fill="#fff" opacity=".85" />
      <Capsule x={64} y={94} width={46} height={20} />
      <circle cx="190" cy="78" r="32" fill="#fff" />
      <path d="m175 78 11 12 21-23" fill="none" stroke={BLUE} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A chart whose bars are capsules standing up */
export function ReportDrawing() {
  const bars = [
    { x: 40, height: 48 },
    { x: 84, height: 66 },
    { x: 128, height: 56 },
    { x: 172, height: 100 },
  ];
  return (
    <svg {...frame}>
      {bars.map(({ x, height }, index) => (
        <g key={x}>
          <rect x={x} y={120 - height} width="30" height={height} rx="15" fill={index === 3 ? AMBER : BLUE} />
          {index === 3 && <path d={`M${x} ${120 - height / 2}V${120 - height + 15}a15 15 0 0 1 30 0V${120 - height / 2}Z`} fill={RED} />}
        </g>
      ))}
      <rect x="20" y="126" width="220" height="10" rx="5" fill={DEEP} />
    </svg>
  );
}
