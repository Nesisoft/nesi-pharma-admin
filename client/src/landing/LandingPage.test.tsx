import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LandingPage from './LandingPage';
import { forgetTyped } from './RequestDialog';

const plan = (code: string, name: string, price: string, features = {}) => ({
  code, name, description: `The ${name} plan`, price, currency: 'GHS', durationDays: 365,
  limits: { maxUsers: 3, maxBranches: 1, maxProducts: -1 }, features,
});
const PLANS = {
  plans: [plan('BASIC', 'Basic', '0'), plan('STANDARD', 'Standard', '999', { expiryAlerts: true }), plan('PROFESSIONAL', 'Professional', '2999'), plan('ENTERPRISE', 'Enterprise', '3999')],
  features: [{ key: 'expiryAlerts', name: 'Expiry Alerts', category: 'inventory' }],
};
const RELEASE = {
  tag_name: 'v1.8.0', published_at: '2027-01-05T10:00:00Z',
  assets: [{ name: 'Adurofie-Setup-1.8.0.exe', browser_download_url: 'https://example.com/setup.exe', size: 160 * 1024 * 1024 }],
};

type Reply = { status: number; body: unknown };
let answer: () => Reply | Promise<Reply>;
let sent: Record<string, string>[];

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  localStorage.clear();
  forgetTyped();
  sent = [];
  answer = () => ({ status: 201, body: { success: true } });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.startsWith('https://api.github.com/')) return reply(200, RELEASE);
    if (url.endsWith('/public/license/plans')) return reply(200, { success: true, data: PLANS });
    if (url.endsWith('/public/requests')) {
      sent.push(JSON.parse(init?.body as string));
      const { status, body } = await answer();
      return reply(status, body);
    }
    throw new Error(`No answer set for ${url}`);
  });
});

const downloads = () => screen.queryAllByRole('link', { name: /download/i });
type User = ReturnType<typeof userEvent.setup>;
const openForm = (user: User, name: string) => user.click(screen.getAllByText(name, { selector: 'button' })[0]);
const press = (user: User, name: string) => user.click(screen.getByText(name, { selector: 'button' }));
// Pasted, not typed: the whole page is drawn again for each key
async function enter(user: User, label: string | RegExp, text: string) {
  await user.click(screen.getByLabelText(label));
  await user.paste(text);
}
async function fillIn(user: User) {
  await enter(user, 'Your name', 'Ama Mensah');
  await enter(user, 'Pharmacy name', 'Hope Pharmacy');
  await enter(user, 'Phone number', '024 123 4567');
  await enter(user, 'Email address', 'ama@example.com');
}

test('the download appears only once the form has reached us', async () => {
  const user = userEvent.setup();
  render(<LandingPage />);
  await screen.findByText('Standard', { selector: 'h3' });
  expect(downloads()).toHaveLength(0);
  expect(document.body.innerHTML).not.toContain('setup.exe');

  await openForm(user, 'Get the free version');
  await press(user, 'Send and show the download');
  expect(screen.getByText('Enter your name')).toBeInTheDocument();
  expect(screen.getByLabelText('Your name')).toHaveFocus();
  expect(sent).toHaveLength(0);

  await fillIn(user);
  await press(user, 'Send and show the download');
  expect(await screen.findByRole('link', { name: 'Download for Windows' })).toHaveAttribute('href', 'https://example.com/setup.exe');
  expect(screen.getByText(/Version 1\.8\.0, 160 MB/)).toBeInTheDocument();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ kind: 'FREE_VERSION', name: 'Ama Mensah', pharmacyName: 'Hope Pharmacy', phone: '024 123 4567', email: 'ama@example.com', website: '' });

  // Who asked once is not asked again, and nothing about them stays in the browser
  await user.click(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await openForm(user, 'Get the free version');
  expect(await screen.findByRole('link', { name: 'Download for Windows' })).toBeInTheDocument();
  expect(JSON.stringify({ ...localStorage })).not.toMatch(/Ama|Hope|024|example/);
});

test('a form that did not reach us shows no download, keeps what was typed, and is sent again as the same one', async () => {
  answer = () => ({ status: 502, body: {} });
  const user = userEvent.setup();
  render(<LandingPage />);
  await openForm(user, 'Get the free version');
  await fillIn(user);
  await press(user, 'Send and show the download');
  expect(await screen.findByRole('alert')).toHaveTextContent("Your details didn't reach us");
  expect(downloads()).toHaveLength(0);
  expect(screen.getByLabelText('Pharmacy name')).toHaveValue('Hope Pharmacy');

  answer = () => ({ status: 201, body: { success: true } });
  await press(user, 'Send and show the download');
  expect(await screen.findByRole('link', { name: 'Download for Windows' })).toBeInTheDocument();
  expect(sent).toHaveLength(2);
  expect(sent[1].sendId).toBe(sent[0].sendId);
});

test("the server's refusal of one box is shown at that box", async () => {
  answer = () => ({ status: 422, body: { success: false, errors: { email: ['Enter an email address we can write to'] } } });
  const user = userEvent.setup();
  render(<LandingPage />);
  await openForm(user, 'Get the free version');
  await fillIn(user);
  await press(user, 'Send and show the download');
  expect(await screen.findByText('Enter an email address we can write to')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByLabelText('Email address')).toHaveFocus());
  expect(screen.getByLabelText('Email address')).toHaveAccessibleDescription('Enter an email address we can write to');
});

test("a plan's button asks for a licence with that plan chosen", async () => {
  const user = userEvent.setup();
  render(<LandingPage />);
  await user.click(await screen.findByRole('button', { name: 'Request a licence for Professional' }));
  const planBox = screen.getByLabelText('Plan');
  expect(planBox).toHaveValue('PROFESSIONAL');
  // The free plan needs no licence
  expect(within(planBox).queryByRole('option', { name: 'Basic' })).toBeNull();

  await fillIn(user);
  await user.click(screen.getByRole('radio', { name: 'To see a demo first' }));
  await enter(user, /PCs that will use it/, '3');
  await enter(user, /Anything we should know/, 'We open in March');
  await press(user, 'Send request');
  expect(await screen.findByRole('heading', { name: 'We have your request' })).toBeInTheDocument();
  expect(screen.getByText(/We will contact you on 024 123 4567 or ama@example.com/)).toBeInTheDocument();
  expect(sent[0]).toMatchObject({ kind: 'LICENCE', planCode: 'PROFESSIONAL', need: 'DEMO', pcs: '3', message: 'We open in March' });
});

test('shows what a month costs with what is really paid, and no price for Enterprise', async () => {
  render(<LandingPage />);
  const card = (name: string) => within(screen.getByText(name, { selector: 'h3' }).closest('article')!);
  await screen.findByText('Standard', { selector: 'h3' });
  expect(card('Basic').getByText('Free')).toBeInTheDocument();
  // 999 / 12 = 83.25: rounded up, so it never promises less than is paid
  expect(card('Standard').getByText('GHS 84')).toBeInTheDocument();
  expect(card('Standard').getByText('Paid yearly, GHS 999')).toBeInTheDocument();
  expect(card('Professional').getByText('GHS 250')).toBeInTheDocument();
  expect(card('Professional').getByText('Paid yearly, GHS 2,999')).toBeInTheDocument();
  expect(card('Enterprise').getByText("Let's talk")).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent(/3,999|3999|334/);
  expect(card('Enterprise').getByText('Request a licence')).toBeInTheDocument();
});

test('no button leaves for another website before a form is filled in', async () => {
  render(<LandingPage />);
  await screen.findByText('Standard', { selector: 'h3' });
  const outside = screen.getAllByRole('link').map((one) => one.getAttribute('href') ?? '').filter((href) => /^https?:/.test(href));
  expect(outside).toEqual(['https://nesisoft.com']);
});

test('without the plans, a licence can still be asked for', async () => {
  const working = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => (url.endsWith('/plans') ? reply(500, {}) : working(url, init)));
  const user = userEvent.setup();
  render(<LandingPage />);
  const failed = (await screen.findByText(/The plans couldn't be loaded/)).parentElement!;
  await user.click(within(failed).getByRole('button', { name: 'Request a licence' }));
  expect(screen.getByLabelText('Plan')).toHaveValue('');
  await fillIn(user);
  await press(user, 'Send request');
  expect(await screen.findByRole('heading', { name: 'We have your request' })).toBeInTheDocument();
});
