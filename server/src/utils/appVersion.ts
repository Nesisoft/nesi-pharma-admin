/**
 * Which version of the desktop app asked, from its User-Agent: the app adds
 * AdurofiePMS/<version> to Electron's own. Null for anything else.
 */
export function appVersionOf(userAgent: string | null | undefined): string | null {
  return /\bAdurofiePMS\/(\d+\.\d+\.\d+)\b/.exec(userAgent ?? '')?.[1] ?? null;
}
