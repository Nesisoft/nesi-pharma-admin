import { useEffect, useState } from 'react';
import { CheckIcon, PlusIcon } from '@heroicons/react/24/outline';
import { ADMIN_BASE } from '@/lib/config';
import BatchGauge from './BatchGauge';
import { button, link } from './buttons';
import { BuyDrawing, ExpiryDrawing, ReportDrawing, SellDrawing } from './Drawings';
import FeatureTabs from './FeatureTabs';
import PlansSection from './PlansSection';
import RequestDialog, { type Asked } from './RequestDialog';
import { TillScreen } from './Screens';
import { COMPANY, CONTACT, PHONE_LINK, PRODUCT_NAME } from './site';
import { useLatestRelease } from './useLatestRelease';
import { usePlans } from './usePlans';

const FACTS = [
  { title: 'Works without internet', text: 'Your data is on your own PC, so the till never waits for the network.' },
  { title: 'Sells the right batch first', text: 'The batch that expires soonest is the one the till suggests.' },
  { title: 'Backs itself up every day', text: 'Each copy is checked. Add a USB drive for a second one.' },
];

const CARDS = [
  { drawing: SellDrawing, title: 'Shorter queues', text: 'Scan, take the money, print the receipt. Prices come from the batch you sell.' },
  { drawing: ExpiryDrawing, title: 'Less stock thrown away', text: 'You are told what expires soon while there is still time to sell it.' },
  { drawing: BuyDrawing, title: 'Deliveries that match', text: 'What arrives is checked against what you ordered and what you are asked to pay.' },
  { drawing: ReportDrawing, title: 'Answers at closing time', text: "The day's sales, profit and cash are ready when you lock the door." },
];

const FAQS = [
  {
    q: 'Do I need the internet?',
    a: 'Not for daily work: sales, stock and reports run on your PC. You need a connection to add a licence key, to have it checked now and then, and to get updates.',
  },
  {
    q: 'What does the free version leave out?',
    a: 'It is the same app with lower limits and fewer features. The plans above list what each one includes. A licence key switches the rest on, and your data stays as it is.',
  },
  {
    q: 'How do I get a licence key?',
    a: 'Send the licence form on this page. We agree the plan and the payment with you, then send you a key to enter in the app under Settings > License.',
  },
  {
    q: 'Where is my data kept?',
    a: 'In a database on your own computer. On the paid plans, backups go to a folder on the PC and, if you choose, a second folder such as a USB drive.',
  },
  {
    q: 'Can I move to a new computer?',
    a: 'Yes. Install the app on the new PC and restore your latest backup during setup. Backups come with the paid plans.',
  },
  {
    q: 'What computer do I need?',
    a: 'A PC with Windows 10 or 11, 64-bit. A barcode scanner and a receipt printer help, but the app works without them.',
  },
];

/**
 * adurofie.nesisoft.com: what Adurofie PMS does, the plans, and two forms: the
 * free version's (the download appears once it is sent) and the licence's
 */
export default function LandingPage() {
  const release = useLatestRelease();
  const { state: plans, slow, load } = usePlans();
  const [asked, setAsked] = useState<Asked | null>(null);
  const askFree = () => setAsked({ kind: 'FREE_VERSION' });
  const askLicence = () => setAsked({ kind: 'LICENCE' });

  useEffect(() => {
    document.title = `${PRODUCT_NAME}: pharmacy management software`;
  }, []);

  return (
    <div id="top" className="min-h-screen bg-white font-text text-black">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2">
        Skip to the content
      </a>
      <p className="bg-brand-pale px-4 py-2.5 text-center text-sm sm:text-base">
        Not sure which plan fits? Call <a href={PHONE_LINK} className={`${link} whitespace-nowrap font-semibold`}>{CONTACT.phone}</a>,{' '}
        <span className="whitespace-nowrap">{CONTACT.hours}</span>.
      </p>

      <header className="sticky top-0 z-30 bg-black text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-8">
          <a href="#top" className="flex items-center gap-2 rounded-lg focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-label">
            <img src="/adurofie-icon-192.png" alt="" className="h-8 w-8 sm:h-9 sm:w-9" width="36" height="36" />
            <span className="whitespace-nowrap font-display text-base font-black sm:text-xl">{PRODUCT_NAME}</span>
          </a>
          <nav className="flex items-center gap-7" aria-label="Main">
            {[
              ['Features', '#features'],
              ['Plans', '#plans'],
              ['Questions', '#questions'],
            ].map(([name, href]) => (
              <a key={href} href={href} className={`${link} hidden font-medium no-underline hover:underline md:block`}>
                {name}
              </a>
            ))}
            <button type="button" onClick={askFree} className={`${button.white} whitespace-nowrap !px-4 !py-2 !text-sm sm:!px-5 sm:!text-base`}>
              Get the free version
            </button>
          </nav>
        </div>
      </header>

      <main id="main">
        {/* What it is, and the two ways in */}
        <section className="overflow-hidden bg-black text-white">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-14 sm:px-8 lg:grid-cols-[1fr_1.15fr] lg:gap-14 lg:pb-24 lg:pt-20">
            <div>
              <h1 className="text-balance font-display text-5xl font-black leading-[1.05] sm:text-6xl">Your whole pharmacy, in one app</h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/85 sm:text-xl sm:leading-relaxed">
                {PRODUCT_NAME} runs the till, the stock, the expiry dates and the books on your own PC, and keeps going when the
                internet goes off.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <button type="button" onClick={askFree} className={button.blue}>
                  Get the free version
                </button>
                <button type="button" onClick={askLicence} className={button.onBlack}>
                  Request a licence
                </button>
              </div>
              <p className="mt-5 text-white/75">For Windows 10 and 11. The free version needs no licence key.</p>
            </div>
            <div className="relative lg:pb-32">
              <div className="overflow-hidden rounded-3xl border border-white/20">
                <TillScreen />
              </div>
              <BatchGauge className="mt-4 border border-white/20 sm:mx-auto sm:w-[26rem] lg:absolute lg:-left-10 lg:bottom-0 lg:mt-0" />
            </div>
          </div>

          <div className="mx-auto max-w-7xl px-4 sm:px-8">
            <div className="grid gap-8 border-t border-white/20 py-12 md:grid-cols-3">
              {FACTS.map((fact) => (
                <div key={fact.title}>
                  <h2 className="font-display text-xl font-bold">{fact.title}</h2>
                  <p className="mt-1.5 text-white/75">{fact.text}</p>
                </div>
              ))}
              <p className="text-sm text-white/75 md:col-span-3">Some features depend on your plan.</p>
            </div>
          </div>
        </section>

        {/* What it changes */}
        <section className="pt-20 sm:pt-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="font-display text-3xl font-black sm:text-4xl">Built for the way pharmacies work</h2>
              <p className="mt-4 text-lg text-black/75">From the counter to the stock room to the end of the month.</p>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {CARDS.map((card) => (
                <div key={card.title} className="rounded-3xl bg-shelf p-6">
                  <card.drawing />
                  <h3 className="mt-6 font-display text-xl font-bold">{card.title}</h3>
                  <p className="mt-2 text-black/75">{card.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* What it does */}
        <section id="features" className="scroll-mt-14 py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-8">
            <h2 className="font-display text-3xl font-black sm:text-4xl">See it at work</h2>
            <FeatureTabs />
            <p className="mt-8 text-sm text-black/70">The pictures show sample data. Some features depend on your plan.</p>
          </div>
        </section>

        <PlansSection state={plans} slow={slow} onTryAgain={load} onAsk={setAsked} />

        {/* The two ways in again, and what people ask first */}
        <section id="download" className="scroll-mt-14 bg-black py-20 text-white sm:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-8">
            <div className="grid gap-5 lg:grid-cols-2">
              <WayIn
                title="Try the free version"
                points={['Fill in a short form, and the download appears', 'No payment and no licence key', 'Add a licence later and keep everything you entered']}
              >
                <button type="button" onClick={askFree} className={button.blue}>
                  Get the free version
                </button>
              </WayIn>
              <WayIn
                title="Get a licence for your pharmacy"
                points={['Tell us your branches and PCs, and we suggest a plan', 'Ask for a demo before you decide', 'Renew or change the licence you have']}
              >
                <button type="button" onClick={askLicence} className={button.white}>
                  Request a licence
                </button>
              </WayIn>
            </div>

            <div id="questions" className="mt-20 grid scroll-mt-24 gap-8 sm:mt-28 lg:grid-cols-[1fr_2fr] lg:gap-16">
              <h2 className="font-display text-3xl font-black sm:text-4xl">Questions people ask</h2>
              <div className="space-y-3">
                {FAQS.map((faq) => (
                  <details key={faq.q} className="group rounded-3xl bg-coal open:bg-coal-light">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-3xl px-6 py-5 text-lg font-semibold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-label [&::-webkit-details-marker]:hidden">
                      {faq.q}
                      <PlusIcon className="h-6 w-6 flex-none text-brand-light transition-transform group-open:rotate-45 motion-reduce:transition-none" aria-hidden="true" />
                    </summary>
                    <p className="max-w-2xl px-6 pb-6 leading-relaxed text-white/85">{faq.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/20 bg-black text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-8 lg:grid-cols-[2fr_1fr_1fr]">
          <div>
            <p className="flex items-center gap-2.5 font-display text-lg font-black">
              <img src="/adurofie-icon-192.png" alt="" className="h-8 w-8" width="32" height="32" />
              {PRODUCT_NAME}
            </p>
            <p className="mt-3 text-white/75">
              Made by <a href={COMPANY.website} className={link}>{COMPANY.name}</a>. © {new Date().getFullYear()}
            </p>
          </div>
          <div>
            <h2 className="font-semibold">Contact us</h2>
            <ul className="mt-3 space-y-2 text-white/85">
              <li><a href={PHONE_LINK} className={link}>{CONTACT.phone}</a></li>
              <li><a href={`mailto:${CONTACT.email}`} className={link}>{CONTACT.email}</a></li>
              <li className="text-white/75">{CONTACT.hours}</li>
            </ul>
          </div>
          <div>
            <h2 className="font-semibold">On this page</h2>
            <ul className="mt-3 space-y-2 text-white/85">
              <li><a href="#features" className={link}>Features</a></li>
              <li><a href="#plans" className={link}>Plans</a></li>
              <li><a href="#questions" className={link}>Questions</a></li>
              <li><a href={`${ADMIN_BASE}/login`} className={link}>Admin sign-in</a></li>
            </ul>
          </div>
        </div>
      </footer>

      <RequestDialog asked={asked} onClose={() => setAsked(null)} plans={plans} release={release} />
    </div>
  );
}

function WayIn({ title, points, children }: { title: string; points: string[]; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start rounded-3xl bg-coal p-7 sm:p-10">
      <h2 className="font-display text-2xl font-black sm:text-3xl">{title}</h2>
      <ul className="mb-8 mt-5 flex-1 space-y-3 text-lg">
        {points.map((point) => (
          <li key={point} className="flex gap-3">
            <CheckIcon className="mt-1 h-5 w-5 flex-none stroke-[2.5] text-brand-light" aria-hidden="true" />
            {point}
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}
