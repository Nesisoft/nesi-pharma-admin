import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import toast from 'react-hot-toast';
import { resetFakeApi } from './fakeApi';

// jsdom has none; the messages ask it whether the user wants less movement, the website's
// windows whether this is a touch screen
window.matchMedia ??= ((query: string) =>
  ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

afterEach(() => {
  cleanup();
  toast.remove();
  localStorage.clear();
  resetFakeApi();
});
