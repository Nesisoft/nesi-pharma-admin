import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, ok, refused, sent } from '@/test/fakeApi';
import { renderPage } from '@/test/render';
import CreatePharmacyPage from './CreatePharmacyPage';
import EditPharmacyPage from './EditPharmacyPage';

const optionsOf = (label: string) =>
  [...(screen.getByLabelText(label) as HTMLSelectElement).options].map((option) => option.text);

test('adds a pharmacy and opens it', async () => {
  fakeApi({ 'POST /pharmacies': ok({ id: 'ph-1' }) });
  const user = userEvent.setup();
  renderPage(<CreatePharmacyPage />, { path: '/pharmacies/new' });
  expect(optionsOf('Initial Status')).toEqual(['Active', 'Pending']);
  await user.type(screen.getByLabelText(/Pharmacy Name/), 'Hope Pharmacy');
  await user.type(screen.getByLabelText(/Email Address/), 'hope@example.com');
  await user.selectOptions(screen.getByLabelText('Region'), 'Ashanti');
  await user.click(screen.getByRole('button', { name: 'Create Pharmacy' }));
  expect(await screen.findByText('Now at /pharmacies/ph-1')).toBeInTheDocument();
  expect(sent[0].body).toEqual({
    name: 'Hope Pharmacy', email: 'hope@example.com', phone: '', address: '', city: '', region: 'Ashanti',
    country: 'Ghana', registrationNumber: '', status: 'ACTIVE',
  });
});

test('says why a pharmacy was refused and keeps what was typed', async () => {
  fakeApi({ 'POST /pharmacies': refused(409, 'Another pharmacy already has this email address') });
  const user = userEvent.setup();
  renderPage(<CreatePharmacyPage />, { path: '/pharmacies/new' });
  await user.type(screen.getByLabelText(/Pharmacy Name/), '  ');
  await user.type(screen.getByLabelText(/Email Address/), 'hope@example.com');
  await user.click(screen.getByRole('button', { name: 'Create Pharmacy' }));
  expect(await screen.findByText('Pharmacy name is required')).toBeInTheDocument();
  expect(sent).toHaveLength(0);

  await user.type(screen.getByLabelText(/Pharmacy Name/), 'Hope');
  await user.click(screen.getByRole('button', { name: 'Create Pharmacy' }));
  expect(await screen.findByText('Another pharmacy already has this email address')).toBeInTheDocument();
  expect(screen.getByLabelText(/Email Address/)).toHaveValue('hope@example.com');
});

test("edits a pharmacy's details, empty ones included", async () => {
  const details = {
    name: 'Hope Pharmacy', email: 'hope@example.com', phone: null, address: null, city: 'Accra', region: 'Greater Accra',
    country: 'Ghana', registrationNumber: null, status: 'PENDING',
  };
  fakeApi({ 'GET /pharmacies/ph-1': ok({ id: 'ph-1', updatedAt: '2026-12-01', licenses: [], ...details }), 'PUT /pharmacies/ph-1': ok({}) });
  const user = userEvent.setup();
  renderPage(<EditPharmacyPage />, { path: '/pharmacies/:id/edit', at: '/pharmacies/ph-1/edit' });
  const city = await screen.findByLabelText('City');
  expect(optionsOf('Status')).toEqual(['Active', 'Pending', 'Suspended', 'Deactivated']);
  await user.clear(city);
  await user.type(city, 'Tema');
  await user.selectOptions(screen.getByLabelText('Status'), 'ACTIVE');
  await user.click(screen.getByRole('button', { name: 'Save Changes' }));
  expect(await screen.findByText('Now at /pharmacies/ph-1')).toBeInTheDocument();
  expect(sent.find((s) => s.method === 'PUT')?.body).toEqual({
    ...details, phone: '', address: '', registrationNumber: '', city: 'Tema', status: 'ACTIVE',
  });
});

test('an unknown pharmacy says so', async () => {
  fakeApi({ 'GET /pharmacies/none': refused(404, 'Pharmacy not found') });
  renderPage(<EditPharmacyPage />, { path: '/pharmacies/:id/edit', at: '/pharmacies/none/edit' });
  expect(await screen.findByText('Pharmacy not found')).toBeInTheDocument();
});
