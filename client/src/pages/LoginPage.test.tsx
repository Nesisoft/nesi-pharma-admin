import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, ok, refused, sent } from '@/test/fakeApi';
import { renderPage } from '@/test/render';
import LoginPage from './LoginPage';

const AMA = { id: '1', email: 'ama@example.com', firstName: 'Ama', lastName: 'Owusu', role: 'ADMIN' };

async function signIn(password: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email address'), 'ama@example.com');
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

test('signing in keeps the tokens and opens the dashboard', async () => {
  fakeApi({ 'POST /auth/login': ok({ accessToken: 'access-1', refreshToken: 'refresh-1', user: AMA }) });
  renderPage(<LoginPage />, { path: '/login' });
  await signIn('the password');
  expect(await screen.findByText('Now at /')).toBeInTheDocument();
  expect(sent.map((s) => [s.url, s.body])).toEqual([['/auth/login', { email: 'ama@example.com', password: 'the password' }]]);
  expect([localStorage.getItem('accessToken'), localStorage.getItem('refreshToken')]).toEqual(['access-1', 'refresh-1']);
});

test("a wrong password shows the server's message, stays on the page and keeps nothing", async () => {
  fakeApi({ 'POST /auth/login': refused(401, 'Invalid email or password') });
  renderPage(<LoginPage />, { path: '/login' });
  await signIn('wrong');
  expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  expect(localStorage.getItem('accessToken')).toBeNull();
  // Not taken for an ended sign-in, which would ask for new tokens and load the page again
  expect(sent).toHaveLength(1);
});

test('someone signed in already goes straight to the dashboard', async () => {
  localStorage.setItem('accessToken', 'access-1');
  fakeApi({ 'GET /auth/profile': ok(AMA) });
  renderPage(<LoginPage />, { path: '/login' });
  expect(await screen.findByText('Now at /')).toBeInTheDocument();
  expect(sent[0].authorization).toBe('Bearer access-1');
});
