/**
 * The website's two forms and what they send: the forms (src/landing) and the
 * admin's Requests page use the same words. The server checks what is sent
 * (server/src/utils/websiteRequests.ts).
 */
export type RequestKind = 'FREE_VERSION' | 'LICENCE';
export type RequestStatus = 'NEW' | 'CONTACTED' | 'DONE' | 'CLOSED';

export const KIND_NAMES: Record<RequestKind, string> = {
  FREE_VERSION: 'Free version',
  LICENCE: 'Licence',
};

export const STATUS_NAMES: Record<RequestStatus, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  DONE: 'Done',
  CLOSED: 'Closed',
};

/** What someone who asks for a licence wants */
export const REQUEST_NEEDS = [
  { value: 'NEW', label: 'A new licence' },
  { value: 'CHANGE', label: 'To renew or change my licence' },
  { value: 'DEMO', label: 'To see a demo first' },
] as const;

export const needName = (need: string | null) => REQUEST_NEEDS.find((one) => one.value === need)?.label ?? null;

/** A request as the admin's API gives it */
export interface WebsiteRequest {
  id: string;
  kind: RequestKind;
  status: RequestStatus;
  name: string;
  pharmacyName: string;
  phone: string;
  email: string;
  town: string | null;
  region: string | null;
  need: string | null;
  planCode: string | null;
  pcs: number | null;
  branches: number | null;
  message: string | null;
  /** The form's hidden box was filled in, by a spam program or a password manager */
  possibleSpam: boolean;
  staffNotes: string | null;
  pharmacy: { id: string; name: string } | null;
  createdAt: string;
}

/** The address that opens a WhatsApp chat with a phone number as people type it, a Ghanaian one unless it says otherwise */
export function whatsAppLink(phone: string): string {
  const digits = phone.replace(/\D/g, '').replace(/^00/, '');
  const local = !phone.trim().startsWith('+') && /^0\d{9}$/.test(digits);
  return `https://wa.me/${local ? `233${digits.slice(1)}` : digits}`;
}
