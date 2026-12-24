import { MAX_ACTIVATIONS, UNLIMITED_ACTIVATIONS } from '@/lib/licence';

interface ActivationsFieldProps {
  /** null: nothing typed yet */
  value: number | null;
  onChange: (value: number | null) => void;
  /** The plan's own number, for a new licence */
  hint?: string;
}

/** How many PCs a licence can be activated on: a number, or unlimited */
export default function ActivationsField({ value, onChange, hint }: ActivationsFieldProps) {
  const unlimited = value === UNLIMITED_ACTIVATIONS;

  return (
    <div>
      <label htmlFor="maxActivations" className="label">Maximum Activations</label>
      <div className="flex items-center gap-4">
        <input
          id="maxActivations"
          type="number"
          min={1}
          max={MAX_ACTIVATIONS}
          step={1}
          required={!unlimited}
          disabled={unlimited}
          value={unlimited || value === null ? '' : value}
          placeholder={unlimited ? 'Unlimited' : undefined}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
          className="input disabled:bg-gray-100"
        />
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={unlimited}
            onChange={(e) => onChange(e.target.checked ? UNLIMITED_ACTIVATIONS : null)}
          />
          Unlimited
        </label>
      </div>
      <p className="mt-1 text-sm text-gray-500">
        One for each branch: its main PC. The PCs connected to a main PC don't need one.{hint && ` ${hint}`}
      </p>
    </div>
  );
}
