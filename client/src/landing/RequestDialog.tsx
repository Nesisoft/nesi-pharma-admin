import { useId, useRef, useState } from 'react';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { ArrowDownTrayIcon, CheckIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { REGIONS } from '@/lib/places';
import { REQUEST_NEEDS, type RequestKind } from '@/lib/websiteRequests';
import { button, link } from './buttons';
import { EMPTY_FORM, hasSentForm, problemsOf, rememberSentForm, sendRequest, type FieldErrors, type FormValues } from './sendRequest';
import { CONTACT, PHONE_LINK, PRODUCT_NAME } from './site';
import { RELEASES_PAGE, type LatestRelease } from './useLatestRelease';
import { isFreePlan, SLOW_AFTER_MS, type PlansState } from './usePlans';

/** Which form is open; planCode: the plan whose button was pressed */
export interface Asked {
  kind: RequestKind;
  planCode?: string;
}

interface Props {
  asked: Asked | null;
  onClose: () => void;
  plans: PlansState;
  release: LatestRelease;
}

const WORDS: Record<RequestKind, { title: string; intro: string; submit: string }> = {
  FREE_VERSION: {
    title: `Get the free version`,
    intro: 'Tell us who you are, and the download appears here.',
    submit: 'Send and show the download',
  },
  LICENCE: {
    title: 'Request a licence',
    intro: 'Tell us what your pharmacy needs. We reply with the price, how to pay, and your licence key.',
    submit: 'Send request',
  },
};

/** The window with one of the two forms, then what comes after it */
export default function RequestDialog({ asked, onClose, plans, release }: Props) {
  // The last form shown stays while the window closes
  const [shown, setShown] = useState<Asked | null>(asked);
  if (asked && asked !== shown) setShown(asked);

  return (
    <Dialog open={asked !== null} onClose={onClose} className="relative z-50 font-text">
      <DialogBackdrop className="fixed inset-0 bg-black/70" />
      <div className="fixed inset-0 overflow-y-auto">
        <div className="flex min-h-full items-end justify-center sm:items-center sm:p-6">
          <DialogPanel className="relative w-full max-w-2xl rounded-t-3xl bg-white p-6 text-black sm:rounded-3xl sm:p-10">
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 rounded-full p-2 hover:bg-shelf focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-label sm:right-6 sm:top-6"
              aria-label="Close"
            >
              <XMarkIcon className="h-6 w-6" aria-hidden="true" />
            </button>
            {/* key: the other form, or another plan, starts afresh; what was typed is kept in FormMemory */}
            {shown && <RequestForm key={`${shown.kind}-${shown.planCode ?? ''}`} asked={shown} plans={plans} release={release} />}
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}

// What was typed, for as long as the page is open: closing the window by
// accident, or looking at the other form, loses nothing
let typed: FormValues = EMPTY_FORM;
/** For tests: each starts with empty forms */
export const forgetTyped = () => {
  typed = EMPTY_FORM;
};

function RequestForm({ asked, plans, release }: { asked: Asked; plans: PlansState; release: LatestRelease }) {
  const { kind } = asked;
  const words = WORDS[kind];
  const [values, setValues] = useState<FormValues>(() => ({ ...typed, planCode: asked.planCode ?? typed.planCode }));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [step, setStep] = useState<'form' | 'sending' | 'sent'>(() => (kind === 'FREE_VERSION' && hasSentForm() ? 'sent' : 'form'));
  const [slow, setSlow] = useState(false);
  const sendId = useRef<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const set = (field: keyof FormValues, value: string) => {
    const next = { ...values, [field]: value };
    typed = next;
    setValues(next);
    if (errors[field]) setErrors({ ...errors, [field]: undefined });
  };

  const showErrors = (found: FieldErrors) => {
    setErrors(found);
    const first = [...(form.current?.elements ?? [])].find((box) => (box as HTMLInputElement).name in found);
    (first as HTMLElement | undefined)?.focus();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (step === 'sending') return;
    setFailure(null);
    const problems = problemsOf(values);
    if (Object.keys(problems).length > 0) {
      showErrors(problems);
      return;
    }

    setStep('sending');
    setSlow(false);
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    sendId.current ??= crypto.randomUUID();
    const result = await sendRequest(kind, sendId.current, values);
    window.clearTimeout(slowTimer);
    if (result.sent) {
      rememberSentForm();
      // The next request starts with who they are, not with what this one asked for
      const { name, pharmacyName, phone, email, town, region } = values;
      typed = { ...EMPTY_FORM, name, pharmacyName, phone, email, town, region };
      setStep('sent');
      return;
    }
    setStep('form');
    setFailure(result.message);
    // The boxes are usable again only once the page has shown them
    window.setTimeout(() => showErrors(result.fields), 0);
  };

  if (step === 'sent') {
    return kind === 'LICENCE' ? <LicenceRequested values={values} release={release} /> : <DownloadReady release={release} />;
  }

  const paidPlans = plans.status === 'ready' ? plans.plans.filter((plan) => !isFreePlan(plan)) : [];
  const box = { values, errors, set };

  return (
    <form ref={form} onSubmit={submit} noValidate>
      <DialogTitle className="pr-12 font-display text-3xl font-black">{words.title}</DialogTitle>
      <p className="mt-2 text-lg text-black/70">{words.intro}</p>

      <fieldset disabled={step === 'sending'} className="mt-6 grid gap-x-5 gap-y-4 sm:grid-cols-2">
        {kind === 'LICENCE' && (
          <>
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold">I would like</legend>
              <div className="flex flex-wrap gap-2">
                {REQUEST_NEEDS.map((need) => (
                  <label
                    key={need.value}
                    className="cursor-pointer rounded-full border border-black/30 px-4 py-2 text-sm font-medium hover:border-black has-[:checked]:border-black has-[:checked]:bg-black has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-label"
                  >
                    <input
                      type="radio"
                      name="need"
                      value={need.value}
                      checked={values.need === need.value}
                      onChange={() => set('need', need.value)}
                      className="sr-only"
                    />
                    {need.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <Box {...box} field="planCode" label="Plan" wide>
              {(props) => (
                <select {...props}>
                  <option value="">Not sure yet, help me choose</option>
                  {paidPlans.map((plan) => (
                    <option key={plan.code} value={plan.code}>
                      {plan.name}
                    </option>
                  ))}
                </select>
              )}
            </Box>
            <Box {...box} field="pcs" label="PCs that will use it" optional>
              {(props) => <input {...props} type="number" min={1} max={1000} inputMode="numeric" />}
            </Box>
            <Box {...box} field="branches" label="Branches" optional>
              {(props) => <input {...props} type="number" min={1} max={1000} inputMode="numeric" />}
            </Box>
          </>
        )}

        <Box {...box} field="name" label="Your name">
          {(props) => <input {...props} type="text" autoComplete="name" maxLength={100} />}
        </Box>
        <Box {...box} field="pharmacyName" label="Pharmacy name">
          {(props) => <input {...props} type="text" autoComplete="organization" maxLength={150} />}
        </Box>
        <Box {...box} field="phone" label="Phone number">
          {(props) => <input {...props} type="tel" autoComplete="tel" maxLength={30} />}
        </Box>
        <Box {...box} field="email" label="Email address">
          {(props) => <input {...props} type="email" autoComplete="email" maxLength={200} />}
        </Box>
        <Box {...box} field="town" label="Town" optional>
          {(props) => <input {...props} type="text" autoComplete="address-level2" maxLength={100} />}
        </Box>
        <Box {...box} field="region" label="Region" optional>
          {(props) => (
            <select {...props}>
              <option value="">Choose a region</option>
              {REGIONS.map((region) => (
                <option key={region}>{region}</option>
              ))}
              <option>Outside Ghana</option>
            </select>
          )}
        </Box>
        {kind === 'LICENCE' && (
          <Box {...box} field="message" label="Anything we should know" optional wide>
            {(props) => <textarea {...props} rows={3} maxLength={2000} />}
          </Box>
        )}

        {/* Out of sight, and out of reach of the keyboard, screen readers and (the data- ones) password managers */}
        <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
          <label>
            Leave this empty
            <input
              name="website" value={values.website} onChange={(e) => set('website', e.target.value)} tabIndex={-1} autoComplete="off"
              data-1p-ignore="true" data-lpignore="true" data-bwignore="true"
            />
          </label>
        </div>
      </fieldset>

      {failure && (
        <div role="alert" className="mt-5 rounded-2xl bg-capsule-red/10 px-5 py-4 text-sm text-black">
          <p className="font-semibold">{failure}</p>
          <p className="mt-1">
            Or reach us directly: <a href={PHONE_LINK} className={link}>{CONTACT.phone}</a> or{' '}
            <a href={`mailto:${CONTACT.email}`} className={link}>{CONTACT.email}</a>.
          </p>
        </div>
      )}

      <button type="submit" disabled={step === 'sending'} className={`${button.blue} mt-6 w-full`}>
        {step === 'sending' ? 'Sending…' : words.submit}
      </button>
      <p role="status" className="mt-3 text-sm text-black/70 empty:hidden">
        {step === 'sending' && slow ? 'Still sending: our server is waking up, which can take a minute. Keep this window open.' : ''}
      </p>
      <p className="mt-3 text-sm text-black/60">
        Nesisoft keeps these details to contact you about {PRODUCT_NAME}. To have them deleted, write to {CONTACT.email}.
      </p>
    </form>
  );
}

interface BoxProps {
  id: string;
  name: keyof FormValues;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
  className: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
  'aria-required': boolean;
}

/** A label, its box, and what is wrong with it */
function Box({ field, label, optional = false, wide = false, values, errors, set, children }: {
  field: keyof FormValues;
  label: string;
  optional?: boolean;
  wide?: boolean;
  values: FormValues;
  errors: FieldErrors;
  set: (field: keyof FormValues, value: string) => void;
  children: (props: BoxProps) => React.ReactNode;
}) {
  const id = useId();
  const error = errors[field];
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
        {optional && <span className="font-normal text-black/60"> (optional)</span>}
      </label>
      {children({
        id,
        name: field,
        value: values[field],
        onChange: (event) => set(field, event.target.value),
        className: `block w-full rounded-xl border bg-white px-4 py-3 text-base focus:outline focus:outline-[3px] focus:outline-label disabled:bg-shelf ${
          error ? 'border-capsule-red' : 'border-black/40'
        }`,
        'aria-invalid': Boolean(error),
        'aria-describedby': error ? `${id}-error` : undefined,
        'aria-required': !optional && field !== 'planCode',
      })}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-capsule-red">
          {error}
        </p>
      )}
    </div>
  );
}

function Tick() {
  return (
    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white">
      <CheckIcon className="h-7 w-7 stroke-[2.5]" aria-hidden="true" />
    </span>
  );
}

function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="mt-4 space-y-3">
      {steps.map((step, index) => (
        <li key={step} className="flex gap-3">
          <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-black text-sm font-bold text-white">{index + 1}</span>
          <span className="pt-0.5">{step}</span>
        </li>
      ))}
    </ol>
  );
}

function DownloadReady({ release }: { release: LatestRelease }) {
  return (
    <div>
      <Tick />
      <DialogTitle className="mt-5 font-display text-3xl font-black">Thank you. Here is your download</DialogTitle>
      <p className="mt-2 text-lg text-black/70">For Windows 10 and 11, 64-bit. The free version needs no licence key.</p>
      <Download release={release} className="mt-6" />
      <h3 className="mt-8 font-display text-xl font-bold">After the download</h3>
      <Steps
        steps={[
          'Open the file on the pharmacy PC and follow the installer.',
          'Enter your pharmacy details and create the owner account.',
          'Add your products and start selling.',
        ]}
      />
    </div>
  );
}

function LicenceRequested({ values, release }: { values: FormValues; release: LatestRelease }) {
  return (
    <div>
      <Tick />
      <DialogTitle className="mt-5 font-display text-3xl font-black">We have your request</DialogTitle>
      <p className="mt-2 text-lg text-black/70">
        We will contact you on {values.phone.trim()} or {values.email.trim()}. Our hours are {CONTACT.hours}.
      </p>
      <h3 className="mt-8 font-display text-xl font-bold">What happens next</h3>
      <Steps
        steps={[
          'We agree the plan and the payment with you.',
          'We send you your licence key.',
          'You enter it in the app, under Settings > License.',
        ]}
      />
      <div className="mt-8 rounded-3xl bg-shelf p-6">
        <h3 className="font-display text-xl font-bold">Start on the free version today</h3>
        <p className="mt-1 text-black/70">Everything you enter stays when you add the licence key.</p>
        <Download release={release} className="mt-4" />
      </div>
    </div>
  );
}

function formatSize(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

/** The newest installer: only shown once a form was sent */
function Download({ release, className }: { release: LatestRelease; className: string }) {
  if (release.status === 'none') {
    return <p className={`${className} font-semibold`}>The first version is on its way. We will write to you when it is ready.</p>;
  }
  return (
    <div className={`${className} flex flex-wrap items-center gap-x-5 gap-y-3`}>
      <a href={release.status === 'ready' ? release.url : RELEASES_PAGE} className={button.blue}>
        <ArrowDownTrayIcon className="h-5 w-5" aria-hidden="true" />
        Download for Windows
      </a>
      {release.status === 'ready' && (
        <p className="text-sm text-black/70">
          Version {release.version}, {formatSize(release.size)},{' '}
          {new Date(release.publishedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
        </p>
      )}
    </div>
  );
}
