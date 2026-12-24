// The app's screens, drawn for the landing page with sample data. Every size is
// in em and the frame's font follows its width, so a screen looks the same at
// any size. Screen readers hear one sentence for the whole picture.
import {
  BanknotesIcon,
  CalendarDaysIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  CubeIcon,
  HomeIcon,
  ShoppingCartIcon,
  TruckIcon,
} from '@heroicons/react/24/outline';

const MENU = [
  { name: 'Dashboard', icon: HomeIcon },
  { name: 'Point of Sale', icon: ShoppingCartIcon },
  { name: 'Products', icon: CubeIcon },
  { name: 'Expiry Alerts', icon: CalendarDaysIcon },
  { name: 'Prescriptions', icon: ClipboardDocumentListIcon },
  { name: 'Purchase Orders', icon: TruckIcon },
  { name: 'Reports', icon: ChartBarIcon },
  { name: 'Cash Reconciliation', icon: BanknotesIcon },
] as const;

function Screen({ page, about, children }: { page: (typeof MENU)[number]['name']; about: string; children: React.ReactNode }) {
  return (
    <div role="img" aria-label={about} className="[container-type:inline-size]">
      <div aria-hidden="true" className="flex aspect-[16/10] overflow-hidden bg-slate-50 text-left text-[1.75cqw] leading-snug text-slate-900">
        <div className="flex w-[26%] flex-none flex-col bg-slate-900 p-[0.9em] text-slate-300">
          <div className="flex items-center gap-[0.6em] pb-[1.2em] font-bold text-white">
            <img src="/adurofie-icon-192.png" alt="" className="h-[1.8em] w-[1.8em]" />
            Adurofie PMS
          </div>
          <ul className="space-y-[0.25em]">
            {MENU.map((item) => (
              <li
                key={item.name}
                className={`flex items-center gap-[0.6em] rounded-[0.5em] px-[0.7em] py-[0.55em] ${item.name === page ? 'bg-blue-600 font-semibold text-white' : ''}`}
              >
                <item.icon className="h-[1.3em] w-[1.3em] flex-none" />
                <span className="whitespace-nowrap">{item.name}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex min-w-0 flex-1 flex-col p-[1.6em]">
          <p className="text-[1.6em] font-bold leading-tight">{page}</p>
          <div className="mt-[1em] min-h-0 flex-1">{children}</div>
        </div>
      </div>
    </div>
  );
}

const card = 'rounded-[0.8em] border border-slate-200 bg-white';

export function TillScreen() {
  const products = [
    { name: 'Ibuprofen 400 mg', left: '240 left', price: '0.50', unit: 'tablet' },
    { name: 'Amoxicillin 250 mg', left: '96 left', price: '1.20', unit: 'capsule' },
    { name: 'ORS sachet', left: '8 left', price: '3.50', unit: 'each' },
    { name: 'Vitamin C 1000 mg', left: '60 left', price: '2.00', unit: 'tablet' },
  ];
  const cart = [
    { name: 'Ibuprofen 400 mg', detail: '2 strips of 10', total: '10.00' },
    { name: 'Amoxicillin 250 mg', detail: '21 capsules', total: '25.20' },
    { name: 'ORS sachet', detail: '4', total: '14.00' },
  ];
  return (
    <Screen page="Point of Sale" about="The till: products with their stock and price, and a cart of three medicines adding up to GHS 49.20, paid by mobile money">
      <div className="grid h-full grid-cols-[1.6fr_1fr] gap-[1em]">
        <div>
          <div className={`${card} px-[0.9em] py-[0.7em] text-slate-400`}>Search by name or scan a barcode</div>
          <div className="mt-[0.8em] grid grid-cols-2 gap-[0.8em]">
            {products.map((product) => (
              <div key={product.name} className={`${card} p-[0.9em]`}>
                <p className="truncate font-semibold">{product.name}</p>
                <p className={product.left.startsWith('8 ') ? 'font-semibold text-red-700' : 'text-slate-500'}>{product.left}</p>
                <div className="mt-[0.9em] flex items-end justify-between">
                  <span className="whitespace-nowrap">
                    <b className="text-blue-700">GHS {product.price}</b>
                    <br />
                    <span className="text-slate-500">{product.unit}</span>
                  </span>
                  <span className="rounded-[0.5em] bg-blue-600 px-[0.7em] py-[0.4em] font-semibold text-white">Add</span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className={`${card} flex flex-col p-[1em]`}>
          <p className="text-[1.15em] font-bold">Cart</p>
          <ul className="mt-[0.6em] flex-1 space-y-[0.8em]">
            {cart.map((line) => (
              <li key={line.name} className="flex justify-between gap-[0.5em]">
                <span>
                  {line.name}
                  <br />
                  <span className="text-slate-500">{line.detail}</span>
                </span>
                <b>{line.total}</b>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-slate-200 pt-[0.7em] text-[1.2em] font-bold">
            <span>Total</span>
            <span>GHS 49.20</span>
          </p>
          <div className="mt-[0.8em] grid grid-cols-2 gap-[0.5em] text-center font-semibold">
            <span className="rounded-[0.5em] border border-slate-300 py-[0.5em]">Cash</span>
            <span className="rounded-[0.5em] border-2 border-blue-600 py-[0.45em] text-blue-700">Mobile Money</span>
          </div>
          <p className="mt-[0.6em] rounded-[0.5em] bg-blue-600 py-[0.7em] text-center font-semibold text-white">Complete Sale</p>
        </div>
      </div>
    </Screen>
  );
}

/** A month some months from now, so the picture never shows a date gone by */
export function monthFromNow(months: number): string {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + months, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

export function ExpiryScreen() {
  const rows = [
    { name: 'Amoxicillin 250 mg', batch: 'AMX-118', months: 1, left: 96, tone: 'bg-red-100 text-red-800', label: 'Sell first' },
    { name: 'Cough syrup 100 ml', batch: 'CS-072', months: 2, left: 14, tone: 'bg-red-100 text-red-800', label: 'Sell first' },
    { name: 'Metformin 500 mg', batch: 'MET-340', months: 3, left: 180, tone: 'bg-amber-100 text-amber-900', label: 'Coming up' },
    { name: 'Eye drops 10 ml', batch: 'ED-019', months: 5, left: 22, tone: 'bg-amber-100 text-amber-900', label: 'Coming up' },
    { name: 'Vitamin C 1000 mg', batch: 'VC-551', months: 11, left: 60, tone: 'bg-slate-100 text-slate-700', label: 'In date' },
  ];
  return (
    <Screen page="Expiry Alerts" about="Expiry alerts: five batches in the order they expire, with the first two marked Sell first">
      <div className={`${card} overflow-hidden`}>
        <div className="grid grid-cols-[2fr_1fr_1fr_0.7fr_1fr] gap-[0.8em] bg-slate-100 px-[1em] py-[0.7em] font-semibold text-slate-600">
          <span>Product</span>
          <span>Batch</span>
          <span>Expires</span>
          <span>Left</span>
          <span />
        </div>
        {rows.map((row) => (
          <div key={row.batch} className="grid grid-cols-[2fr_1fr_1fr_0.7fr_1fr] items-center gap-[0.8em] border-t border-slate-200 px-[1em] py-[0.95em]">
            <b>{row.name}</b>
            <span className="text-slate-600">{row.batch}</span>
            <span>{monthFromNow(row.months)}</span>
            <span>{row.left}</span>
            <span className={`justify-self-start rounded-full px-[0.8em] py-[0.25em] font-semibold ${row.tone}`}>{row.label}</span>
          </div>
        ))}
      </div>
    </Screen>
  );
}

export function OrdersScreen() {
  const rows = [
    { number: 'PO-2026-0042', supplier: 'Kumasi Medical Supplies', total: '4,860.00', state: 'Sent', tone: 'bg-blue-100 text-blue-800' },
    { number: 'PO-2026-0041', supplier: 'Accra Pharma Traders', total: '2,315.50', state: 'Part received', tone: 'bg-amber-100 text-amber-900' },
    { number: 'PO-2026-0040', supplier: 'Volta Wholesale', total: '980.00', state: 'Received', tone: 'bg-emerald-100 text-emerald-800' },
    { number: 'PO-2026-0039', supplier: 'Kumasi Medical Supplies', total: '6,120.00', state: 'Received', tone: 'bg-emerald-100 text-emerald-800' },
  ];
  return (
    <Screen page="Purchase Orders" about="Purchase orders to three suppliers: one sent, one partly received and two received">
      <div className="space-y-[0.8em]">
        {rows.map((row) => (
          <div key={row.number} className={`${card} grid grid-cols-[1.1fr_1.8fr_1fr_1.1fr] items-center gap-[0.8em] px-[1.1em] py-[1.15em]`}>
            <b>{row.number}</b>
            <span className="text-slate-600">{row.supplier}</span>
            <b>GHS {row.total}</b>
            <span className={`justify-self-end rounded-full px-[0.8em] py-[0.25em] font-semibold ${row.tone}`}>{row.state}</span>
          </div>
        ))}
      </div>
    </Screen>
  );
}

export function PrescriptionScreen() {
  const items = [
    { name: 'Amoxicillin 250 mg', how: '1 capsule, 3 times a day, 7 days', given: 21, of: 21 },
    { name: 'Paracetamol 500 mg', how: '2 tablets, 3 times a day, 5 days', given: 10, of: 30 },
  ];
  return (
    <Screen page="Prescriptions" about="A prescription with two medicines and the patient's allergy to aspirin: all 21 capsules of the first were given, and 10 of 30 tablets of the second">
      <div className={`${card} p-[1.3em]`}>
        <div className="flex items-start justify-between">
          <p>
            <b className="text-[1.25em]">RX-2026-0107</b>
            <br />
            <span className="text-slate-600">Kwame Boateng, from Dr. E. Asante</span>
          </p>
          <span className="rounded-full bg-amber-100 px-[0.9em] py-[0.3em] font-semibold text-amber-900">Partly dispensed</span>
        </div>
        <p className="mt-[1em] rounded-[0.6em] bg-red-50 px-[1em] py-[0.7em] font-semibold text-red-800">Allergy on record: aspirin</p>
        {items.map((item) => (
          <div key={item.name} className="mt-[1.1em] border-t border-slate-200 pt-[1em]">
            <p className="flex justify-between">
              <b>{item.name}</b>
              <span>
                {item.given} of {item.of} given
              </span>
            </p>
            <p className="text-slate-500">{item.how}</p>
            <div className="mt-[0.6em] h-[0.7em] overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-blue-600" style={{ width: `${(item.given / item.of) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
    </Screen>
  );
}

export function ReportsScreen() {
  const days = [
    { day: 'Mon', height: 52 },
    { day: 'Tue', height: 61 },
    { day: 'Wed', height: 48 },
    { day: 'Thu', height: 70 },
    { day: 'Fri', height: 84 },
    { day: 'Sat', height: 100 },
    { day: 'Sun', height: 34 },
  ];
  return (
    <Screen page="Reports" about="Reports: net sales of GHS 18,420 this week, 412 sales, and a bar for each day with Saturday the highest">
      <div className="flex h-full flex-col gap-[1em]">
        <div className="grid grid-cols-3 gap-[0.8em]">
          {[
            ['Net sales', 'GHS 18,420.00'],
            ['Number of sales', '412'],
            ['Gross profit', 'GHS 5,236.00'],
          ].map(([label, value]) => (
            <p key={label} className={`${card} p-[1em]`}>
              <span className="text-slate-500">{label}</span>
              <br />
              <b className="text-[1.3em]">{value}</b>
            </p>
          ))}
        </div>
        <div className={`${card} flex min-h-0 flex-1 flex-col p-[1.1em]`}>
          <p className="font-semibold">Sales by day, last 7 days</p>
          <div className="mt-[1em] flex min-h-0 flex-1 items-end justify-between gap-[1.4em] px-[0.6em]">
            {days.map((one) => (
              <div key={one.day} className="flex h-full flex-1 flex-col items-center justify-end">
                <div className="w-full rounded-t-[0.4em] bg-blue-600" style={{ height: `${one.height * 0.85}%` }} />
                <span className="mt-[0.4em] text-slate-500">{one.day}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Screen>
  );
}

export function CashScreen() {
  const notes = [
    ['GHS 200', 3, '600.00'],
    ['GHS 100', 7, '700.00'],
    ['GHS 50', 9, '450.00'],
    ['GHS 20', 12, '240.00'],
    ['GHS 10', 8, '80.00'],
  ] as const;
  return (
    <Screen page="Cash Reconciliation" about="Closing a till: the notes counted come to GHS 2,070, the app expected GHS 2,070, and the difference is zero">
      <div className="grid h-full grid-cols-[1.3fr_1fr] gap-[1em]">
        <div className={`${card} p-[1.2em]`}>
          <p className="text-[1.15em] font-bold">Count the drawer</p>
          {notes.map(([note, pieces, total]) => (
            <div key={note} className="mt-[0.7em] grid grid-cols-3 items-center border-t border-slate-200 pt-[0.7em]">
              <span>{note}</span>
              <span className="w-[4em] rounded-[0.4em] border border-slate-300 py-[0.2em] text-center font-semibold">{pieces}</span>
              <b className="text-right">{total}</b>
            </div>
          ))}
        </div>
        <div className={`${card} flex flex-col gap-[0.9em] p-[1.2em]`}>
          <p className="text-[1.15em] font-bold">Ama&apos;s till</p>
          {[
            ['Counted', 'GHS 2,070.00'],
            ['Expected', 'GHS 2,070.00'],
          ].map(([label, value]) => (
            <p key={label} className="flex justify-between">
              <span className="text-slate-500">{label}</span>
              <b>{value}</b>
            </p>
          ))}
          <p className="rounded-[0.6em] bg-emerald-100 p-[0.9em] font-semibold text-emerald-900">
            Difference
            <br />
            <span className="text-[1.5em] font-bold">GHS 0.00</span>
          </p>
          <p className="mt-auto rounded-[0.5em] bg-blue-600 py-[0.7em] text-center font-semibold text-white">Close the till</p>
        </div>
      </div>
    </Screen>
  );
}
