import { beforeEach, expect, test } from 'vitest';
import { fakeApi, ok, refused, sent } from '@/test/fakeApi';
import api, { getErrorMessage } from './api';

beforeEach(() => {
  localStorage.setItem('accessToken', 'old');
  localStorage.setItem('refreshToken', 'refresh-1');
  fakeApi({
    'GET /licenses': ({ authorization }) => (authorization === 'Bearer new' ? ok(['licence']) : refused(401, 'Token expired')),
    'GET /pharmacies': ({ authorization }) => (authorization === 'Bearer new' ? ok(['pharmacy']) : refused(401, 'Token expired')),
  });
});
const refreshes = () => sent.filter((s) => s.url === '/auth/refresh-token').length;

test('requests that fail together ask for one new token, then go again', async () => {
  fakeApi({ 'POST /auth/refresh-token': ok({ accessToken: 'new', refreshToken: 'refresh-2' }) });
  const answers = await Promise.all([api.get('/licenses'), api.get('/pharmacies')]);
  expect(answers.map((a) => a.data.data)).toEqual([['licence'], ['pharmacy']]);
  expect(refreshes()).toBe(1);
  expect(localStorage.getItem('refreshToken')).toBe('refresh-2');
});

test('a busy server does not sign anyone out', async () => {
  fakeApi({ 'POST /auth/refresh-token': refused(503, 'Busy') });
  await expect(api.get('/licenses')).rejects.toThrow();
  expect(localStorage.getItem('refreshToken')).toBe('refresh-1');
});

test("an error's message is the server's when it sent one", async () => {
  fakeApi({ 'GET /stats': refused(500, 'Failed to fetch statistics') });
  const error = await api.get('/stats').catch((e) => e);
  expect(getErrorMessage(error)).toBe('Failed to fetch statistics');
  expect(getErrorMessage(new Error('Offline'))).toBe('Offline');
  expect(getErrorMessage('?')).toBe('An unexpected error occurred');
});
