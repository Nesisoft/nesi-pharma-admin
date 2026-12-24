import { beforeEach, expect, test } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, ok, refused, sent } from '@/test/fakeApi';
import { renderPage } from '@/test/render';
import GenerateLicensePage from './GenerateLicensePage';

const plan = (code: string, name: string, fields = {}) => ({
  id: code, code, name, description: `The ${name} plan`, price: 1000, currency: 'GHS', durationDays: 365,
  maxUsers: 5, maxBranches: 1, maxActivations: 1, maxPcs: null, color: null, isActive: true, ...fields,
});

beforeEach(() => {
  fakeApi({
    'GET /tier-configs': ok([
      plan('BASIC', 'Basic'), plan('STANDARD', 'Standard'),
      plan('GOLD_TIER', 'Gold', { durationDays: 730, maxActivations: 3 }), plan('OLD', 'Old plan', { isActive: false }),
    ]),
    'GET /pharmacies?limit=100': ok([{ id: 'ph-1', name: 'Hope Pharmacy', email: 'hope@example.com' }]),
  });
});
const made = () => sent.filter((s) => s.method === 'POST');

test('offers the paid plans on sale only', async () => {
  renderPage(<GenerateLicensePage />);
  expect(await screen.findByText('The Standard plan')).toBeInTheDocument();
  expect(screen.getByText('The Gold plan')).toBeInTheDocument();
  expect(screen.queryByText('The Basic plan')).toBeNull();
  expect(screen.queryByText('The Old plan plan')).toBeNull();
});

test("makes one licence with the chosen plan's length and activations, for a pharmacy", async () => {
  fakeApi({ 'POST /licenses/generate': ok({ id: 'l-1', licenseKey: 'BAAA-1111', tier: 'BASIC' }) });
  const user = userEvent.setup();
  renderPage(<GenerateLicensePage />);
  await user.click(await screen.findByText('The Gold plan'));
  expect(screen.getByLabelText('License Duration (Days)')).toHaveValue(730);
  expect(screen.getByLabelText('Maximum Activations')).toHaveValue(3);
  await screen.findByRole('option', { name: 'Hope Pharmacy (hope@example.com)' });
  await user.selectOptions(screen.getByLabelText('Assign to Pharmacy (Optional)'), 'ph-1');
  await user.click(screen.getByRole('button', { name: 'Generate License' }));

  expect(await screen.findByText('BAAA-1111')).toBeInTheDocument();
  expect(made().map((s) => [s.url, s.body])).toEqual([
    ['/licenses/generate', { tier: 'GOLD_TIER', tierCode: 'GOLD_TIER', durationDays: 730, maxActivations: 3, pharmacyId: 'ph-1' }],
  ]);
  await user.click(screen.getByRole('button', { name: 'Copy BAAA-1111' }));
  expect(await navigator.clipboard.readText()).toBe('BAAA-1111');
});

test("a plan without a limit on activations makes an unlimited licence, unless another number is typed", async () => {
  fakeApi({
    'GET /tier-configs': ok([plan('STANDARD', 'Standard'), plan('ENTERPRISE', 'Enterprise', { maxActivations: null })]),
    'POST /licenses/generate': ok({ id: 'l-1', licenseKey: 'EAAA-1111', tier: 'ENTERPRISE' }),
  });
  const user = userEvent.setup();
  renderPage(<GenerateLicensePage />);
  await user.click(await screen.findByText('The Enterprise plan'));
  const unlimited = screen.getByRole('checkbox', { name: 'Unlimited' });
  expect(unlimited).toBeChecked();
  expect(screen.getByLabelText('Maximum Activations')).toBeDisabled();
  expect(screen.getByText(/Default from tier: Unlimited\./)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Generate License' }));
  await screen.findByText('EAAA-1111');
  expect(made()[0].body).toMatchObject({ tierCode: 'ENTERPRISE', maxActivations: -1 });

  // Not unlimited: a number is needed
  await user.click(unlimited);
  await user.click(screen.getByRole('button', { name: 'Generate License' }));
  expect(made()).toHaveLength(1);
  await user.type(screen.getByLabelText('Maximum Activations'), '12');
  await user.click(screen.getByRole('button', { name: 'Generate License' }));
  await waitFor(() => expect(made()).toHaveLength(2));
  expect(made()[1].body).toMatchObject({ maxActivations: 12 });

  // Another plan brings its own number back
  await user.click(screen.getByText('The Standard plan'));
  expect(unlimited).not.toBeChecked();
  expect(screen.getByLabelText('Maximum Activations')).toHaveValue(1);
});

test('makes several at once, for no pharmacy', async () => {
  const licenses = ['K-1', 'K-2'].map((licenseKey) => ({ id: licenseKey, licenseKey, tier: 'STANDARD' }));
  fakeApi({ 'POST /licenses/generate-bulk': ok({ count: 2, licenses }) });
  const user = userEvent.setup();
  renderPage(<GenerateLicensePage />);
  await user.click(await screen.findByRole('switch', { name: 'Bulk Generation' }));
  expect(screen.queryByLabelText('Assign to Pharmacy (Optional)')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Generate 5 Licenses' }));
  expect(await screen.findByText('K-2')).toBeInTheDocument();
  expect(made()[0].body).toMatchObject({ tierCode: 'STANDARD', count: 5 });
  await user.click(screen.getByRole('button', { name: 'Copy All' }));
  expect(await navigator.clipboard.readText()).toBe('K-1\nK-2');
});

test("a refusal shows the server's reason and no licence", async () => {
  fakeApi({ 'POST /licenses/generate': refused(500, "The plan's features can't be read.") });
  const user = userEvent.setup();
  renderPage(<GenerateLicensePage />);
  await user.click(await screen.findByRole('button', { name: 'Generate License' }));
  expect(await screen.findByText("The plan's features can't be read.")).toBeInTheDocument();
  expect(screen.getByText('Generated licenses will appear here')).toBeInTheDocument();
});
