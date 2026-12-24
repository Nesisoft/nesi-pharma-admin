import { WebsiteRequestKind } from '@prisma/client';

/**
 * What the website's two forms send (POST /api/public/requests): get the free
 * version, and request a licence. Anyone can send one, so everything is checked
 * and nothing longer than a form needs is kept.
 */

/** What someone who asks for a licence wants. The client's words for them: client/src/lib/websiteRequests.ts */
export const REQUEST_NEEDS = ['NEW', 'CHANGE', 'DEMO'] as const;

export interface WebsiteRequestDetails {
  sendId: string;
  kind: WebsiteRequestKind;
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
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:.]{2,}$/;
const MOST_PCS = 1000;

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** A phone number as typed, if it can be one: 7 to 15 digits, with + ( ) - . and spaces between them */
const isPhone = (text: string) => /^\+?[\d\s().-]+$/.test(text) && /^\d{7,15}$/.test(text.replace(/\D/g, ''));

type Read = { details: WebsiteRequestDetails; errors: null } | { details: null; errors: Record<string, string[]> };

/** The details of a filled-in form, or what is wrong with it, field by field */
export function readWebsiteRequest(body: unknown): Read {
  const sent = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string[]> = {};

  const text = (field: string, longest: number, missing?: string): string | null => {
    const value = textOf(sent[field]);
    if (!value && missing) errors[field] = [missing];
    else if (value.length > longest) errors[field] = [`Use at most ${longest} characters`];
    return value || null;
  };
  const amount = (field: string): number | null => {
    const value = sent[field];
    if (value === undefined || value === null || value === '') return null;
    const number = Number(value);
    if (Number.isInteger(number) && number >= 1 && number <= MOST_PCS) return number;
    errors[field] = [`Enter a whole number from 1 to ${MOST_PCS}`];
    return null;
  };

  const kind = Object.values(WebsiteRequestKind).find((one) => one === sent.kind);
  if (!kind) errors.kind = ['Unknown form'];
  const sendId = textOf(sent.sendId);
  if (!UUID.test(sendId)) errors.sendId = ['Load the page again, then send the form'];

  const name = text('name', 100, 'Enter your name');
  const pharmacyName = text('pharmacyName', 150, "Enter your pharmacy's name");
  const phone = text('phone', 30, 'Enter a phone number');
  if (phone && !errors.phone && !isPhone(phone)) errors.phone = ['Enter a phone number, such as 024 123 4567'];
  const email = text('email', 200, 'Enter an email address');
  if (email && !errors.email && !EMAIL.test(email)) errors.email = ['Enter an email address, such as ama@example.com'];
  const town = text('town', 100);
  const region = text('region', 100);

  const forLicence = kind === WebsiteRequestKind.LICENCE;
  const need = forLicence ? textOf(sent.need) || null : null;
  if (need && !(REQUEST_NEEDS as readonly string[]).includes(need)) errors.need = ['Choose one from the list'];
  const planCode = forLicence ? text('planCode', 50) : null;
  const pcs = forLicence ? amount('pcs') : null;
  const branches = forLicence ? amount('branches') : null;
  const message = forLicence ? text('message', 2000) : null;

  if (Object.keys(errors).length > 0) return { details: null, errors };
  return {
    details: {
      sendId: sendId.toLowerCase(),
      kind: kind!,
      name: name!,
      pharmacyName: pharmacyName!,
      phone: phone!,
      email: email!.toLowerCase(),
      town,
      region,
      need,
      planCode,
      pcs,
      branches,
      message,
    },
    errors: null,
  };
}

/**
 * The forms have a box that people never see and never fill in. A program that
 * fills in every box it finds gives itself away with it.
 */
export function isFromProgram(body: unknown): boolean {
  return textOf((body as Record<string, unknown> | null)?.website) !== '';
}
