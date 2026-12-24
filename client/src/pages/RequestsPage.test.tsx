import { beforeEach, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, ok, refused, sent } from '@/test/fakeApi';
import { renderPage } from '@/test/render';
import { whatsAppLink } from '@/lib/websiteRequests';
import CreatePharmacyPage from './CreatePharmacyPage';
import GenerateLicensePage from './GenerateLicensePage';
import RequestsPage from './RequestsPage';

const request = {
  id: 'r-1', kind: 'LICENCE', status: 'NEW', name: 'Ama Mensah', pharmacyName: 'Hope Pharmacy', phone: '024 123 4567',
  email: 'ama@example.com', town: 'Tema', region: 'Greater Accra', need: 'NEW', planCode: 'PROFESSIONAL', pcs: 3, branches: 1,
  message: 'We open in March', possibleSpam: false, staffNotes: null, pharmacy: null as { id: string; name: string } | null, createdAt: '2026-12-24T10:00:00Z',
};
const LIST = 'GET /website-requests?page=1&limit=20';
const signedInAs = (role: string) => {
  localStorage.setItem('accessToken', 'token');
  fakeApi({ 'GET /auth/profile': ok({ id: 'a-1', email: 'admin@example.com', firstName: 'Ad', lastName: 'Min', role }) });
};
const changes = () => sent.filter((one) => !['GET'].includes(one.method)).map((one) => [one.method, one.url, one.body]);

beforeEach(() => {
  signedInAs('ADMIN');
  fakeApi({ [LIST]: ok([request]) });
});

test('shows who asked and what for, with ways to reach them', async () => {
  renderPage(<RequestsPage />, { path: '/requests' });
  expect(await screen.findByRole('heading', { name: 'Hope Pharmacy' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '024 123 4567' })).toHaveAttribute('href', 'tel:0241234567');
  expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/233241234567');
  expect(screen.getByRole('link', { name: 'ama@example.com' })).toHaveAttribute('href', 'mailto:ama@example.com');
  expect(screen.getByText('PROFESSIONAL')).toBeInTheDocument();
  expect(screen.getByText('We open in March')).toBeInTheDocument();
});

test('marks possible spam, and says it can still be a customer', async () => {
  fakeApi({ [LIST]: ok([request, { ...request, id: 'r-2', pharmacyName: 'Peace Chemists', possibleSpam: true }]) });
  renderPage(<RequestsPage />, { path: '/requests' });
  const marked = within(await screen.findByRole('article', { name: 'Request from Peace Chemists' }));
  expect(marked.getByText('Possible spam')).toBeInTheDocument();
  expect(marked.getByText(/so can a password manager/)).toBeInTheDocument();
  expect(marked.getByRole('link', { name: '024 123 4567' })).toBeInTheDocument();
  expect(screen.getAllByText('Possible spam')).toHaveLength(1);
});

test('keeps the status and our notes', async () => {
  fakeApi({ 'PUT /website-requests/r-1': ok({}) });
  const user = userEvent.setup();
  renderPage(<RequestsPage />, { path: '/requests' });
  const card = await screen.findByRole('article', { name: 'Request from Hope Pharmacy' });
  await user.selectOptions(card.querySelector('select')!, 'CONTACTED');
  await user.type(screen.getByLabelText('Our notes'), 'Call on Monday');
  await user.click(await screen.findByRole('button', { name: 'Save notes' }));
  await waitFor(() => expect(changes()).toEqual([
    ['PUT', '/website-requests/r-1', { status: 'CONTACTED' }],
    ['PUT', '/website-requests/r-1', { staffNotes: 'Call on Monday' }],
  ]));
});

test('deletes a request only when that is confirmed', async () => {
  fakeApi({ 'DELETE /website-requests/r-1': ok({}) });
  const asked = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  const user = userEvent.setup();
  renderPage(<RequestsPage />, { path: '/requests' });
  await user.click(await screen.findByRole('button', { name: 'Delete' }));
  expect(changes()).toEqual([]);
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(changes()).toEqual([['DELETE', '/website-requests/r-1', undefined]]));
  asked.mockRestore();
});

test('support staff answer requests but add no pharmacy and delete nothing', async () => {
  signedInAs('SUPPORT');
  renderPage(<RequestsPage />, { path: '/requests' });
  expect(await screen.findByLabelText('Our notes')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Add as Pharmacy' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
});

test('filters on the server', async () => {
  fakeApi({ 'GET /website-requests?page=1&limit=20&status=DONE': ok([]) });
  const user = userEvent.setup();
  renderPage(<RequestsPage />, { path: '/requests' });
  await screen.findByRole('heading', { name: 'Hope Pharmacy' });
  await user.selectOptions(screen.getByDisplayValue('All statuses'), 'DONE');
  expect(await screen.findByText('No request matches.')).toBeInTheDocument();
});

test('a request becomes a pharmacy, with what was typed, and remembers it', async () => {
  fakeApi({
    'GET /website-requests/r-1': ok(request),
    'POST /pharmacies': ok({ id: 'ph-9' }),
    'PUT /website-requests/r-1': ok({}),
  });
  const user = userEvent.setup();
  renderPage(<CreatePharmacyPage />, { path: '/pharmacies/new', at: '/pharmacies/new?request=r-1' });
  expect(await screen.findByLabelText(/Pharmacy Name/)).toHaveValue('Hope Pharmacy');
  expect(screen.getByLabelText(/Email Address/)).toHaveValue('ama@example.com');
  expect(screen.getByLabelText('City')).toHaveValue('Tema');
  expect(screen.getByLabelText('Region')).toHaveValue('Greater Accra');
  await user.click(screen.getByRole('button', { name: 'Create Pharmacy' }));
  expect(await screen.findByText('Now at /pharmacies/ph-9')).toBeInTheDocument();
  expect(changes().map(([method, url]) => [method, url])).toEqual([['POST', '/pharmacies'], ['PUT', '/website-requests/r-1']]);
  expect(changes()[1][2]).toEqual({ pharmacyId: 'ph-9' });
});

test('a pharmacy is still added when its request cannot be read', async () => {
  fakeApi({ 'GET /website-requests/r-1': refused(404, 'Request not found'), 'POST /pharmacies': ok({ id: 'ph-9' }) });
  const user = userEvent.setup();
  renderPage(<CreatePharmacyPage />, { path: '/pharmacies/new', at: '/pharmacies/new?request=r-1' });
  expect(await screen.findByText(/The request couldn't be read \(Request not found\)/)).toBeInTheDocument();
  await user.type(screen.getByLabelText(/Pharmacy Name/), 'Hope');
  await user.type(screen.getByLabelText(/Email Address/), 'hope@example.com');
  await user.click(screen.getByRole('button', { name: 'Create Pharmacy' }));
  expect(await screen.findByText('Now at /pharmacies/ph-9')).toBeInTheDocument();
});

test("a licence starts with the request's pharmacy and plan, also one that isn't among the newest 100", async () => {
  const tier = (code: string, name: string) => ({
    id: code, code, name, description: '', price: 1, currency: 'GHS', durationDays: 365, maxUsers: 1, maxBranches: 1,
    maxActivations: 2, maxPcs: null, color: null, isActive: true,
  });
  fakeApi({
    'GET /tier-configs': ok([tier('STANDARD', 'Standard'), tier('PROFESSIONAL', 'Professional')]),
    'GET /pharmacies?limit=100': ok([{ id: 'ph-1', name: 'Other', email: 'other@example.com' }]),
    'GET /pharmacies/ph-9': ok({ id: 'ph-9', name: 'Hope Pharmacy', email: 'ama@example.com' }),
    'POST /licenses/generate': ok({ id: 'l-1', licenseKey: 'BAAA-1111', tier: 'BASIC' }),
  });
  const user = userEvent.setup();
  renderPage(<GenerateLicensePage />, { path: '/licenses/generate', at: '/licenses/generate?pharmacy=ph-9&plan=PROFESSIONAL' });
  await screen.findByRole('option', { name: 'Hope Pharmacy (ama@example.com)' });
  await waitFor(() => expect(screen.getByLabelText('Assign to Pharmacy (Optional)')).toHaveValue('ph-9'));
  await user.click(screen.getByRole('button', { name: 'Generate License' }));
  expect(await screen.findByText('BAAA-1111')).toBeInTheDocument();
  expect(changes()[0][2]).toMatchObject({ tierCode: 'PROFESSIONAL', pharmacyId: 'ph-9' });
});

test('opens WhatsApp for numbers as people write them', () => {
  expect(whatsAppLink('0241234567')).toBe('https://wa.me/233241234567');
  expect(whatsAppLink('+233 24 123 4567')).toBe('https://wa.me/233241234567');
  expect(whatsAppLink('00233241234567')).toBe('https://wa.me/233241234567');
  expect(whatsAppLink('+44 20 7946 0958')).toBe('https://wa.me/442079460958');
});
