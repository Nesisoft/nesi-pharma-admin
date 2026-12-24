import { useState } from 'react';
import { MAX_ACTIVATIONS, UNLIMITED_ACTIVATIONS } from '@/lib/licence';
import ActivationsField from './ActivationsField';

interface ChangeActivationsModalProps {
  license: { maxActivations: number; currentActivations: number };
  busy: boolean;
  onSubmit: (maxActivations: number) => void;
  onClose: () => void;
}

/** Change how many PCs a licence can be activated on, for example when a pharmacy opens a branch */
export default function ChangeActivationsModal({ license, busy, onSubmit, onClose }: ChangeActivationsModalProps) {
  const [value, setValue] = useState<number | null>(license.maxActivations);
  const inUse = license.currentActivations;
  const allowed =
    value === UNLIMITED_ACTIVATIONS || (Number.isInteger(value) && value! >= 1 && value! <= MAX_ACTIVATIONS);
  const below = allowed && value !== UNLIMITED_ACTIVATIONS && value! < inUse;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4">
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75" onClick={onClose} />
        <form
          className="relative bg-white rounded-lg max-w-md w-full p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Change activations"
          onSubmit={(e) => {
            e.preventDefault();
            if (allowed) onSubmit(value!);
          }}
        >
          <h3 className="text-lg font-medium text-gray-900 mb-4">Change activations</h3>
          <ActivationsField value={value} onChange={setValue} hint={`In use now: ${inUse}.`} />
          {below && (
            <p className="mt-3 text-sm text-yellow-800 bg-yellow-50 rounded p-2">
              This is fewer than the PCs activated now. They keep working, but no other PC can be activated until you
              deactivate some of them.
            </p>
          )}
          <div className="mt-5 flex gap-3">
            <button type="button" onClick={onClose} className="btn btn-secondary flex-1" disabled={busy}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !allowed || value === license.maxActivations}
              className="btn btn-primary flex-1"
            >
              {busy ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
