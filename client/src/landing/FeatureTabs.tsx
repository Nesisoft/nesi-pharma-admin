import { Tab, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react';
import { CashScreen, ExpiryScreen, OrdersScreen, PrescriptionScreen, ReportsScreen, TillScreen } from './Screens';

const TABS = [
  {
    name: 'At the till',
    title: 'Serve people quickly, and get the price right',
    text: 'Scan a barcode or type a name, sell by the tablet, strip or pack, and hold a cart while someone looks for their wallet.',
    points: ['Cash, card, mobile money or bank transfer', 'Refunds that put the stock back', '80 mm and 58 mm receipt printers'],
    screen: TillScreen,
  },
  {
    name: 'Expiry dates',
    title: 'Know what expires next',
    text: 'Every batch keeps its own expiry date. The till suggests the batch to sell first and refuses one that has expired.',
    points: ['Alerts before stock expires', 'Low stock alerts at the level you set', 'Recalled batches held in one step'],
    screen: ExpiryScreen,
  },
  {
    name: 'Buying',
    title: 'Follow an order from the supplier to the shelf',
    text: 'Raise a purchase order, receive the goods against it, and keep the invoice and its payments in the same place.',
    points: ['Part deliveries and returns to suppliers', 'What you owe, and since when', 'Cost prices kept for every batch'],
    screen: OrdersScreen,
  },
  {
    name: 'Prescriptions',
    title: 'Dispense what was prescribed, and no more',
    text: 'Keep the prescription with its scan, dispense it at the till, and see what is still to be given.',
    points: ['Customer records with allergies', 'Prescription medicines need a pharmacist', 'Part dispensing, with the rest kept open'],
    screen: PrescriptionScreen,
  },
  {
    name: 'Reports',
    title: 'See what sells, and what it earns',
    text: 'Sales, profit and stock value for any period, compared with the one before.',
    points: ['Best sellers and slow stock', 'Sales by product, category and payment method', 'Export to Excel or CSV'],
    screen: ReportsScreen,
  },
  {
    name: 'Staff and cash',
    title: 'Close every till with the cash explained',
    text: 'Each person signs in with their own role. At the end of a shift the app compares the cash counted with the cash it expects.',
    points: ['Roles for pharmacists, cashiers and accountants', "A supervisor's approval for big discounts", 'A record of who did what'],
    screen: CashScreen,
  },
];

/** What the app does, one part of the pharmacy at a time, each with its screen */
export default function FeatureTabs() {
  return (
    <TabGroup vertical className="mt-12 grid gap-8 lg:grid-cols-[13rem_1fr] lg:gap-12">
      <TabList className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
        {TABS.map((tab) => (
          <Tab
            key={tab.name}
            className="flex-none rounded-full border border-black/25 px-4 py-2 text-left text-base sm:px-5 sm:py-2.5 font-semibold text-black/70 hover:text-black focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-label data-[selected]:border-black data-[selected]:bg-black data-[selected]:text-white lg:rounded-none lg:border-0 lg:border-l-4 lg:border-black/10 lg:px-5 lg:py-3 lg:text-lg lg:data-[selected]:border-black lg:data-[selected]:bg-transparent lg:data-[selected]:text-black"
          >
            {tab.name}
          </Tab>
        ))}
      </TabList>
      <TabPanels className="min-w-0">
        {TABS.map((tab) => (
          <TabPanel key={tab.name} className="grid items-center gap-8 rounded-3xl focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-label xl:grid-cols-[1fr_1.5fr] xl:gap-12">
            <div>
              <h3 className="font-display text-2xl font-black leading-tight sm:text-3xl">{tab.title}</h3>
              <p className="mt-4 text-lg text-black/75">{tab.text}</p>
              <ul className="mt-5 list-disc space-y-1.5 pl-5 marker:text-capsule-red">
                {tab.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
            <div className="overflow-hidden rounded-3xl bg-shelf p-3 sm:p-5">
              <div className="overflow-hidden rounded-xl shadow-lg shadow-black/10">
                <tab.screen />
              </div>
            </div>
          </TabPanel>
        ))}
      </TabPanels>
    </TabGroup>
  );
}
