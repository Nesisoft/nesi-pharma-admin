import { API_BASE_URL } from '@/lib/config';
import type { RequestKind } from '@/lib/websiteRequests';
import { GIVE_UP_AFTER_MS } from './usePlans';

/** A form as it is filled in: every box is a text */
export interface FormValues {
  name: string;
  pharmacyName: string;
  phone: string;
  email: string;
  town: string;
  region: string;
  need: string;
  planCode: string;
  pcs: string;
  branches: string;
  message: string;
  /** Nobody sees this box; a form with it filled in is marked as possible spam */
  website: string;
}
export type FieldErrors = Partial<Record<keyof FormValues, string>>;

export const EMPTY_FORM: FormValues = {
  name: '', pharmacyName: '', phone: '', email: '', town: '', region: '',
  need: 'NEW', planCode: '', pcs: '', branches: '', message: '', website: '',
};

/** What to put right before sending. The server checks again (server/src/utils/websiteRequests.ts). */
export function problemsOf(values: FormValues): FieldErrors {
  const problems: FieldErrors = {};
  if (!values.name.trim()) problems.name = 'Enter your name';
  if (!values.pharmacyName.trim()) problems.pharmacyName = "Enter your pharmacy's name";
  const digits = values.phone.replace(/\D/g, '').length;
  if (digits < 7 || digits > 15) problems.phone = 'Enter a phone number, such as 024 123 4567';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) problems.email = 'Enter an email address, such as ama@example.com';
  for (const field of ['pcs', 'branches'] as const) {
    const number = Number(values[field]);
    if (values[field] && (!Number.isInteger(number) || number < 1 || number > 1000)) problems[field] = 'Enter a whole number from 1 to 1000';
  }
  return problems;
}

export type SendResult = { sent: true } | { sent: false; message: string; fields: FieldErrors };

const NOT_REACHED = "Your details didn't reach us. Check your internet connection, then send them again. Nothing you typed is lost.";

/**
 * Send a filled-in form. It waits for a server that has to wake up first;
 * sendId makes sending the same form again safe.
 */
export async function sendRequest(kind: RequestKind, sendId: string, values: FormValues): Promise<SendResult> {
  const controller = new AbortController();
  const giveUp = window.setTimeout(() => controller.abort(), GIVE_UP_AFTER_MS);
  try {
    const response = await fetch(`${API_BASE_URL}/public/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, sendId, ...values }),
      signal: controller.signal,
    });
    if (response.ok) return { sent: true };
    const body = await response.json().catch(() => null);
    if (response.status === 422 && body?.errors) {
      const fields = Object.fromEntries(
        Object.entries(body.errors as Record<string, string[]>).map(([field, messages]) => [field, messages[0]])
      ) as FieldErrors;
      // Something no box shows (kind, sendId) still says what to do
      const unseen = Object.entries(fields).find(([field]) => !(field in EMPTY_FORM));
      return { sent: false, message: unseen?.[1] ?? 'Check the marked boxes, then send again.', fields };
    }
    if (response.status === 429 && body?.error) return { sent: false, message: body.error, fields: {} };
    return { sent: false, message: NOT_REACHED, fields: {} };
  } catch {
    return { sent: false, message: NOT_REACHED, fields: {} };
  } finally {
    window.clearTimeout(giveUp);
  }
}

// This browser has sent a form, so the download is shown at once next time.
// Nothing about the person is kept here.
const SENT_KEY = 'adurofie-form-sent';
export function hasSentForm(): boolean {
  try {
    return localStorage.getItem(SENT_KEY) === 'yes';
  } catch {
    return false;
  }
}
export function rememberSentForm() {
  try {
    localStorage.setItem(SENT_KEY, 'yes');
  } catch {
    // Storage is off: the form is asked for again next time
  }
}
