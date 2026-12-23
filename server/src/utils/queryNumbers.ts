/**
 * Numbers a list's address asks for (?page=, ?limit=, ?days=): a whole number
 * from 1 to the most allowed, or the usual one when it isn't given or isn't a
 * number, so no request reads a whole table.
 */
export const MAX_LIMIT = 100;
export const MAX_DAYS = 366;
const MAX_PAGE = 100000;

function wholeNumber(value: unknown, usual: number, most: number): number {
  const number = parseInt(String(value), 10);
  if (!Number.isFinite(number)) return usual;
  return Math.min(Math.max(number, 1), most);
}

export const pageFrom = (value: unknown): number => wholeNumber(value, 1, MAX_PAGE);
export const limitFrom = (value: unknown, usual: number): number => wholeNumber(value, usual, MAX_LIMIT);
export const daysFrom = (value: unknown, usual: number): number => wholeNumber(value, usual, MAX_DAYS);
