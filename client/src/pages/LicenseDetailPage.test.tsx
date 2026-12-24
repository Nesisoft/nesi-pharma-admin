import { beforeEach, expect, test } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, ok, refused, sent } from '@/test/fakeApi';
import { renderPage } from '@/test/render';
import LicenseDetailPage from './LicenseDetailPage';

let licence: Record<string, unknown>;
const signIn = (role: string) => {
  localStorage.setItem('accessToken', 'token');
  fakeApi({ 'GET /auth/profile': ok({ id: 'u-1', email: 'a@example.com', firstName: 'A', lastName: 'B', role }) });
};
const show = () => renderPage(<LicenseDetailPage />, { path: '/licenses/:id', at: '/licenses/l-1' });

beforeEach(() => {
  licence = {
    id: 'l-1', licenseKey: 'EAAA-1111', tier: 'ENTERPRISE', tierCode: 'ENTERPRISE', status: 'ACTIVE', effectiveStatus: 'ACTIVE',
    durationDays: 365, maxActivations: 1, currentActivations: 1, notes: null, features: {}, createdAt: '2026-12-01T10:00:00Z',
    activatedAt: null, expiresAt: null, pharmacy: null, generatedBy: null, activations: [], verifications: [],
  };
  signIn('ADMIN');
  fakeApi({
    'GET /licenses/l-1': () => ok(licence),
    'PUT /licenses/l-1': ({ body }) => ok(Object.assign(licence, body)),
  });
});
const saved = () => sent.filter((s) => s.method === 'PUT').map((s) => s.body);
/** Once the page knows who is signed in, so that a missing button is missing for good */
const knowsWhoIsSignedIn = async () => {
  await waitFor(() => expect(sent.map((s) => s.url)).toContain('/auth/profile'));
  await act(async () => { await new Promise((done) => setTimeout(done, 50)); });
};
const field = () => screen.getByLabelText('Maximum Activations');

test('a licence made with one activation can be made unlimited', async () => {
  const user = userEvent.setup();
  show();
  expect(await screen.findByText('1 / 1')).toBeInTheDocument();
  await user.click(await screen.findByRole('button', { name: 'Change' }));
  const dialog = screen.getByRole('dialog', { name: 'Change activations' });
  // Nothing changed yet
  expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled();
  await user.click(within(dialog).getByRole('checkbox', { name: 'Unlimited' }));
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));

  expect(await screen.findByText('1 / Unlimited')).toBeInTheDocument();
  expect(saved()).toEqual([{ maxActivations: -1 }]);
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('a number below the PCs in use says what happens, and a number out of range is not sent', async () => {
  Object.assign(licence, { maxActivations: -1, currentActivations: 3 });
  const user = userEvent.setup();
  show();
  expect(await screen.findByText('3 / Unlimited')).toBeInTheDocument();
  await user.click(await screen.findByRole('button', { name: 'Change' }));
  await user.click(screen.getByRole('checkbox', { name: 'Unlimited' }));
  for (const wrong of ['0', '1001', '1.5']) {
    await user.clear(field());
    await user.type(field(), wrong);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  }
  await user.clear(field());
  await user.type(field(), '2');
  expect(screen.getByText(/They keep working/)).toBeInTheDocument();
  await user.clear(field());
  await user.type(field(), '4');
  expect(screen.queryByText(/They keep working/)).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('3 / 4')).toBeInTheDocument();
  expect(saved()).toEqual([{ maxActivations: 4 }]);
});

test("a refusal shows the server's reason and keeps the dialog open", async () => {
  fakeApi({ 'PUT /licenses/l-1': refused(400, 'Not that number.') });
  const user = userEvent.setup();
  show();
  await user.click(await screen.findByRole('button', { name: 'Change' }));
  await user.click(screen.getByRole('checkbox', { name: 'Unlimited' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Not that number.')).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Change activations' })).toBeInTheDocument();
});

test('support staff see the number but cannot change it', async () => {
  signIn('SUPPORT');
  show();
  expect(await screen.findByText('1 / 1')).toBeInTheDocument();
  await knowsWhoIsSignedIn();
  expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
});

test('a revoked licence has nothing left to change', async () => {
  Object.assign(licence, { status: 'REVOKED', effectiveStatus: 'REVOKED', currentActivations: 0 });
  show();
  expect(await screen.findByText('0 / 1')).toBeInTheDocument();
  await knowsWhoIsSignedIn();
  expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
});
