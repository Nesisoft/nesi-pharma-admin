import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '@/lib/api';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { REGIONS } from '@/lib/places';
import type { WebsiteRequest } from '@/lib/websiteRequests';
import PharmacyForm, { PharmacyDetails, StatusOptions } from '@/components/pharmacies/PharmacyForm';

const TIPS = [
  'The email address will be used for license activation notifications',
  'Registration number should match the official Pharmacy Council records',
  'You can assign a license to this pharmacy after creation',
];

export default function CreatePharmacyPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // From the Requests page (?request=): starts with what the visitor typed
  const requestId = useSearchParams()[0].get('request');
  const { data: request, isLoading, error } = useQuery({
    queryKey: ['website-requests', 'one', requestId],
    queryFn: async () => (await api.get(`/website-requests/${requestId}`)).data.data as WebsiteRequest,
    enabled: requestId !== null,
  });

  const createMutation = useMutation({
    mutationFn: async (data: PharmacyDetails) => {
      const response = await api.post('/pharmacies', data);
      return response.data;
    },
    onSuccess: async (data) => {
      toast.success('Pharmacy created successfully!');
      queryClient.invalidateQueries({ queryKey: ['pharmacies'] });
      if (request) {
        try {
          await api.put(`/website-requests/${request.id}`, { pharmacyId: data.data.id });
        } catch (linkError) {
          toast.error(`The pharmacy was added, but its request doesn't show it: ${getErrorMessage(linkError)}`);
        }
        queryClient.invalidateQueries({ queryKey: ['website-requests'] });
      }
      navigate(`/pharmacies/${data.data.id}`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  if (isLoading) {
    return <div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" /></div>;
  }

  return (
    <PharmacyForm
      title="Add New Pharmacy"
      subtitle={
        error
          ? `The request couldn't be read (${getErrorMessage(error)}): type the details here`
          : request
            ? `From ${request.name}'s request on the website: check the details first`
            : 'Register a new pharmacy in the system'
      }
      initial={request && {
        name: request.pharmacyName,
        email: request.email,
        phone: request.phone,
        city: request.town,
        region: REGIONS.includes(request.region ?? '') ? request.region : '',
      }}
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
