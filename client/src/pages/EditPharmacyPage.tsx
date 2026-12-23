import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '@/lib/api';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import PharmacyForm, { PharmacyDetails, StatusOptions } from '@/components/pharmacies/PharmacyForm';

export default function EditPharmacyPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: pharmacy, isLoading } = useQuery({
    queryKey: ['pharmacy', id],
    queryFn: async () => {
      const response = await api.get(`/pharmacies/${id}`);
      return response.data.data;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: PharmacyDetails) => {
      const response = await api.put(`/pharmacies/${id}`, data);
      return response.data;
    },
    onSuccess: () => {
      toast.success('Pharmacy updated successfully!');
      queryClient.invalidateQueries({ queryKey: ['pharmacies'] });
      queryClient.invalidateQueries({ queryKey: ['pharmacy', id] });
      navigate(`/pharmacies/${id}`);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!pharmacy) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Pharmacy not found</p>
      </div>
    );
  }

  return (
    <PharmacyForm
      // Opened again with the newest details when someone changed them meanwhile
      key={`${id} ${pharmacy.updatedAt}`}
      title="Edit Pharmacy"
      subtitle="Update pharmacy information"
      initial={pharmacy}
      statusLabel="Status"
      statuses={['ACTIVE', 'PENDING', 'SUSPENDED', 'DEACTIVATED']}
      submitLabel="Save Changes"
      savingLabel="Saving..."
      isSaving={updateMutation.isPending}
      onSubmit={(details) => updateMutation.mutate(details)}
    >
      <StatusOptions
        meanings={{
          ACTIVE: 'Pharmacy can use assigned licenses',
          PENDING: 'Awaiting verification',
          SUSPENDED: "Temporarily disabled - licenses won't work",
          DEACTIVATED: 'Permanently disabled',
        }}
      />

      <div className="card bg-yellow-50 border-yellow-200">
        <div className="card-body">
          <p className="text-sm text-yellow-800">
            <strong>Note:</strong> Changing the status to Suspended or Deactivated will prevent
            the pharmacy from using their licenses until the status is changed back to Active.
          </p>
        </div>
      </div>
    </PharmacyForm>
  );
}
