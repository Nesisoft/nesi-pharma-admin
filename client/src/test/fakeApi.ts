import axios, { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import api from '@/lib/api';

/** A request the page sent, as the server would see it */
export interface Sent {
  method: string;
  url: string;
  body: unknown;
  authorization: string | undefined;
}
type Answer = [status: number, body: unknown];
type Handler = Answer | ((sent: Sent) => Answer | Promise<Answer>);

let handlers: Record<string, Handler> = {};
export const sent: Sent[] = [];

/** Answers for the site's requests: { 'GET /tier-configs': [200, { ... }] }. Any other request fails the test's page. */
export function fakeApi(answers: Record<string, Handler>) {
  handlers = { ...handlers, ...answers };
}

export function resetFakeApi() {
  handlers = {};
  sent.length = 0;
}

// Below the site's own API wrapper (its sign-in token, its refresh), in place of the network
async function adapter(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  const request: Sent = {
    method: (config.method || 'get').toUpperCase(),
    url: (config.url || '').replace(/^\/api(?=\/)/, ''),
    body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
    authorization: config.headers.Authorization as string | undefined,
  };
  sent.push(request);
  const handler = handlers[`${request.method} ${request.url}`];
  if (!handler) throw new Error(`No answer set for ${request.method} ${request.url}`);
  const [status, data] = typeof handler === 'function' ? await handler(request) : handler;
  const response: AxiosResponse = { status, statusText: String(status), data, headers: {}, config };
  if (status >= 400) throw new AxiosError(`Request failed with status code ${status}`, undefined, config, null, response);
  return response;
}
api.defaults.adapter = adapter;
axios.defaults.adapter = adapter;

export const ok = (data: unknown): Answer => [200, { success: true, data }];
export const refused = (status: number, error: string): Answer => [status, { success: false, error }];
