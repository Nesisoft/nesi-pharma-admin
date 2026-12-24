/**
 * How many main PCs a licence can be activated on (License.maxActivations):
 * one for each branch. The PCs connected to a main PC don't activate it.
 */

/** On a licence: any number of PCs. A plan says so with an empty limit, or with -1. */
export const UNLIMITED_ACTIVATIONS = -1;
export const MAX_ACTIVATIONS = 1000;
export const ACTIVATIONS_PROBLEM = `The number of activations must be a whole number from 1 to ${MAX_ACTIVATIONS}, or unlimited.`;

/** The number as a request sends it, or null when a licence can't have it */
export function activationsFrom(value: unknown): number | null {
  const number = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  if (number === UNLIMITED_ACTIVATIONS) return UNLIMITED_ACTIVATIONS;
  return Number.isInteger(number) && number >= 1 && number <= MAX_ACTIVATIONS ? number : null;
}

/** What a new licence of a plan gets when the request doesn't say */
export function planActivations(maxActivations: number | null): number {
  return maxActivations === null ? UNLIMITED_ACTIVATIONS : maxActivations;
}

/** Whether a licence activated on `used` PCs has no room for another */
export function activationsUsedUp(used: number, maxActivations: number): boolean {
  return maxActivations !== UNLIMITED_ACTIVATIONS && used >= maxActivations;
}
