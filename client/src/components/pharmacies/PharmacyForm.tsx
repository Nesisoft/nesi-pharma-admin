import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeftIcon, BuildingStorefrontIcon } from '@heroicons/react/24/outline';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { COUNTRIES, REGIONS } from '@/lib/places';

const STATUS_NAMES = {
  ACTIVE: 'Active',
  PENDING: 'Pending',
  SUSPENDED: 'Suspended',
  DEACTIVATED: 'Deactivated',
};
type Status = keyof typeof STATUS_NAMES;

export interface PharmacyDetails {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  region: string;
  country: string;
  registrationNumber: string;
  status: string;
}

interface Props {
  title: string;
  subtitle: string;
  /** What the form opens with (a pharmacy's details; nothing for a new one) */
  initial?: Partial<Record<keyof PharmacyDetails, string | null>>;
  statusLabel: string;
  statuses: Status[];
  submitLabel: string;
  savingLabel: string;
  isSaving: boolean;
  onSubmit: (details: PharmacyDetails) => void;
  /** The cards beside the form */
  children: React.ReactNode;
}

/** The page to add or edit a pharmacy: one form, so a new detail is added once */
export default function PharmacyForm({
  title, subtitle, initial = {}, statusLabel, statuses, submitLabel, savingLabel, isSaving, onSubmit, children,
}: Props) {
  const navigate = useNavigate();
  const [formData, setFormData] = useState<PharmacyDetails>({
    name: initial.name || '',
    email: initial.email || '',
    phone: initial.phone || '',
    address: initial.address || '',
    city: initial.city || '',
    region: initial.region || '',
    country: initial.country || 'Ghana',
    registrationNumber: initial.registrationNumber || '',
    status: initial.status || 'ACTIVE',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast.error('Pharmacy name is required');
      return;
    }

    if (!formData.email.trim()) {
      toast.error('Email is required');
      return;
    }

    onSubmit(formData);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate(-1)}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
          aria-label="Back"
        >
          <ArrowLeftIcon className="h-5 w-5 text-gray-500" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="mt-1 text-sm text-gray-500">{subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form */}
        <div className="lg:col-span-2">
          <div className="card">
            <div className="card-header">
              <h2 className="text-lg font-medium text-gray-900">Pharmacy Information</h2>
            </div>
            <form onSubmit={handleSubmit} className="card-body space-y-6">
              {/* Basic Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label htmlFor="name" className="label">
                    Pharmacy Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className="input"
                    placeholder="Enter pharmacy name"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="email" className="label">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    className="input"
                    placeholder="pharmacy@example.com"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="phone" className="label">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    id="phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    className="input"
                    placeholder="0201234567"
                  />
                </div>
              </div>

              {/* Address */}
              <div>
                <label htmlFor="address" className="label">
                  Address
                </label>
                <textarea
                  id="address"
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  rows={2}
                  className="input"
                  placeholder="Street address"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="city" className="label">
                    City
                  </label>
                  <input
                    type="text"
                    id="city"
                    name="city"
                    value={formData.city}
                    onChange={handleChange}
                    className="input"
                    placeholder="City"
                  />
                </div>

                <div>
                  <label htmlFor="region" className="label">
                    Region
                  </label>
                  <select
                    id="region"
                    name="region"
                    value={formData.region}
                    onChange={handleChange}
                    className="input"
                  >
                    <option value="">Select region</option>
                    {REGIONS.map((region) => (
                      <option key={region} value={region}>
                        {region}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="country" className="label">
                    Country
                  </label>
                  <select
                    id="country"
                    name="country"
                    value={formData.country}
                    onChange={handleChange}
                    className="input"
                  >
                    {COUNTRIES.map((country) => (
                      <option key={country} value={country}>
                        {country}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Registration */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="registrationNumber" className="label">
                    Registration Number
                  </label>
                  <input
                    type="text"
                    id="registrationNumber"
                    name="registrationNumber"
                    value={formData.registrationNumber}
                    onChange={handleChange}
                    className="input"
                    placeholder="Pharmacy Council registration number"
                  />
                </div>

                <div>
                  <label htmlFor="status" className="label">
                    {statusLabel}
                  </label>
                  <select
                    id="status"
                    name="status"
                    value={formData.status}
                    onChange={handleChange}
                    className="input"
                  >
                    {statuses.map((status) => (
                      <option key={status} value={status}>
                        {STATUS_NAMES[status]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-4 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  className="btn btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn btn-primary flex-1"
                >
                  {isSaving ? (
                    <>
                      <LoadingSpinner size="sm" className="mr-2" />
                      {savingLabel}
                    </>
                  ) : (
                    <>
                      <BuildingStorefrontIcon className="h-5 w-5 mr-2" />
                      {submitLabel}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">{children}</div>
      </div>
    </div>
  );
}

/** The card that says what each status means */
export function StatusOptions({ meanings }: { meanings: Partial<Record<Status, string>> }) {
  return (
    <div className="card">
      <div className="card-header">
        <h3 className="text-lg font-medium text-gray-900">Status Options</h3>
      </div>
      <div className="card-body">
        <dl className="space-y-3 text-sm">
          {(Object.keys(meanings) as Status[]).map((status) => (
            <div key={status}>
              <dt className="font-medium text-gray-900">{STATUS_NAMES[status]}</dt>
              <dd className="text-gray-500">{meanings[status]}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
