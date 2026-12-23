import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '@/lib/api';
import PharmacyForm, { PharmacyDetails, StatusOptions } from '@/components/pharmacies/PharmacyForm';

const TIPS = [
  'The email address will be used for license activation notifications',
  'Registration number should match the official Pharmacy Council records',
  'You can assign a license to this pharmacy after creation',
];

export default function CreatePharmacyPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: async (data: PharmacyDetails) => {
      const response = await api.post('/pharmacies', data);
      return response.data;
    },
    onSuccess: (data) => {
      toast.success('Pharmacy created successfully!');
      queryClient.invalidateQueries({ queryKey: ['pharmacies'] });
      navigate(`/pharmacies/${data.data.id}`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  return (
    <PharmacyForm
      title="Add New Pharmacy"
      subtitle="Register a new pharmacy in the system"
      statusLabel="Initial Status"
      statuses={['ACTIVE', 'PENDING']}
      submitLabel="Create Pharmacy"
      savingLabel="Creating..."
      isSaving={createMutation.isPending}
      onSubmit={(details) => createMutation.mutate(details)}
    >
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-medium text-gray-900">Tips</h3>
        </div>
        <div className="card-body">
          <ul className="space-y-3 text-sm text-gray-600">
            {TIPS.map((tip) => (
              <li key={tip} className="flex items-start gap-2">
                <span className="text-primary-600 font-bold">•</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <StatusOptions
        meanings={{
          ACTIVE: 'Pharmacy can use assigned licenses immediately',
          PENDING: 'Pharmacy needs verification before activation',
        }}
      />
    </PharmacyForm>
  );
}
