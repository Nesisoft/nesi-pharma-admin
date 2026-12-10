import { useSearchParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { canActOnCloud, seenText, NOT_SET_UP, CloudPharmacy, CloudPc, CloudInvite, CloudProblem } from '@/lib/cloud';

interface CloudStatus {
  configured: boolean;
  reachable: boolean;
  address?: string;
  serverTime?: string;
  clockDifferenceMs?: number;
  schema?: string;
  error?: CloudProblem;
}

// One pharmacy's PCs and waiting invites, read when it is opened
function PharmacyPcs({ code }: { code: string }) {
  const { data, isLoading, error } = useQuery<{ pcs: CloudPc[]; invites: CloudInvite[] }>({
    queryKey: ['cloud-pharmacy', code],
    queryFn: async () => (await api.get(`/cloud/pharmacies/${encodeURIComponent(code)}`)).data.data,
  });
  if (isLoading) return <div className="py-3"><LoadingSpinner size="sm" /></div>;
  if (error || !data) return <p className="py-3 text-sm text-red-600">{getErrorMessage(error)}</p>;
  if (!data.pcs.length) return <p className="py-3 text-sm text-gray-500">No PCs have joined yet.</p>;
  return (
    <table className="table my-2">
      <thead><tr><th>PC</th><th>Branches</th><th>Joined</th><th>Last seen</th></tr></thead>
      <tbody className="divide-y divide-gray-100 bg-white">
        {data.pcs.map((pc) => (
          <tr key={pc.id} className={clsx(pc.revokedAt && 'text-gray-400')}>
            <td>{pc.name || pc.deviceId}{pc.revokedAt ? ' (no longer syncs)' : ''}</td>
            <td>{pc.branches.map((branch) => (branch.name ? `${branch.name}${branch.code ? ` (${branch.code})` : ''}` : 'A removed branch')).join(', ')}</td>
            <td>{format(new Date(pc.createdAt), 'MMM d, yyyy')}</td>
            <td>{seenText(pc.lastSeenAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Every pharmacy on the cloud, read live from it: its state, PCs and how its
 * database last updated; admins suspend or allow one on the cloud. Invites
 * are made on each pharmacy's page.
 */
export default function CloudPage() {
  const { user } = useAuth();
  const canAct = canActOnCloud(user?.role);
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const opened = params.get('code');

  const { data: status, isLoading: statusLoading } = useQuery<CloudStatus>({
    queryKey: ['cloud-status'],
    queryFn: async () => (await api.get('/cloud/status')).data.data,
    staleTime: 30 * 1000,
  });
  const linked = Boolean(status?.configured && status.reachable);
  const { data: list, isLoading: listLoading, error: listError } = useQuery<{ pharmacies: CloudPharmacy[] }>({
    queryKey: ['cloud-pharmacies'],
    queryFn: async () => (await api.get('/cloud/pharmacies')).data.data,
    enabled: linked,
    staleTime: 30 * 1000,
  });

  const setStatus = useMutation({
    mutationFn: async ({ code, action }: { code: string; action: 'suspend' | 'activate' }) => (await api.post(`/cloud/pharmacies/${encodeURIComponent(code)}/${action}`)).data,
    onSuccess: (answer) => {
      toast.success(answer.message);
      queryClient.invalidateQueries({ queryKey: ['cloud-pharmacies'] });
      queryClient.invalidateQueries({ queryKey: ['pharmacy-cloud'] });
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  function confirmStatus(row: CloudPharmacy, action: 'suspend' | 'activate') {
    const question =
      action === 'suspend'
        ? `Suspend ${row.name} on the cloud now? Its staff can't sign in there and its PCs stop syncing (they keep working on their own) until it is allowed again.`
        : `Allow ${row.name} on the cloud again?`;
    if (window.confirm(question)) setStatus.mutate({ code: row.code, action });
  }

  const toggle = (code: string) => setParams(opened === code ? {} : { code });
  const clockOff = Math.abs(status?.clockDifferenceMs || 0) > 60 * 1000;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Cloud</h1>
        <p className="text-sm text-gray-500">Pharmacies on the cloud and their PCs. Invites are made on each pharmacy's page.</p>
      </div>

      <div className="card">
        <div className="card-body text-sm">
          {statusLoading || !status ? (
            <LoadingSpinner />
          ) : !status.configured ? (
            <p className="text-gray-500">{NOT_SET_UP}</p>
          ) : !status.reachable ? (
            <p className="text-red-600">Can't reach the cloud at {status.address}: {status.error?.message}</p>
          ) : (
            <div className="flex flex-wrap gap-x-8 gap-y-2">
              <span><span className="text-gray-500">Cloud:</span> {status.address}</span>
              <span><span className="badge badge-success">Takes this platform's commands</span></span>
              <span><span className="text-gray-500">Version:</span> {status.schema}</span>
              {clockOff && <span className="text-red-600">Its clock differs from this server's by {Math.round((status.clockDifferenceMs || 0) / 1000)} s: commands count for 5 minutes.</span>}
            </div>
          )}
        </div>
      </div>

      {linked && (
        <div className="card overflow-x-auto">
          {listLoading ? (
            <div className="flex justify-center py-8"><LoadingSpinner /></div>
          ) : listError ? (
            <p className="p-4 text-sm text-red-600">{getErrorMessage(listError)}</p>
          ) : !list?.pharmacies.length ? (
            <p className="p-8 text-center text-gray-500">No pharmacies on the cloud yet.</p>
          ) : (
            <table className="table">
              <thead><tr><th>Code</th><th>Pharmacy</th><th>On the cloud</th><th>PCs</th><th>Last seen</th><th>Database</th><th /></tr></thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {list.pharmacies.map((row) => [
                  <tr key={row.code}>
                    <td>
                      <button className="font-mono text-primary-600" onClick={() => toggle(row.code)} title={`Show the PCs of ${row.code}`}>{row.code}</button>
                    </td>
                    <td>
                      {row.adminPharmacy ? <Link to={`/pharmacies/${row.adminPharmacy.id}`} className="text-primary-600">{row.adminPharmacy.name}</Link> : <span>{row.name} <span className="text-xs text-gray-400">(added from a backup)</span></span>}
                    </td>
                    <td><span className={clsx('badge', row.status === 'active' ? 'badge-success' : 'badge-danger')}>{row.status === 'active' ? 'Active' : 'Suspended'}</span></td>
                    <td>{row.pcs.count}</td>
                    <td>{seenText(row.pcs.lastSeenAt)}</td>
                    <td>
                      {!row.update ? <span className="text-gray-400">Not opened yet</span> : row.update.ok ? <span className="text-gray-500">Up to date</span> : <span className="text-red-600" title={row.update.error?.message}>Update failed</span>}
                    </td>
                    <td className="text-right">
                      {canAct &&
                        (row.status === 'active' ? (
                          <button className="btn btn-warning btn-sm" disabled={setStatus.isPending} onClick={() => confirmStatus(row, 'suspend')}>Suspend</button>
                        ) : (
                          <button className="btn btn-success btn-sm" disabled={setStatus.isPending} onClick={() => confirmStatus(row, 'activate')}>Allow</button>
                        ))}
                    </td>
                  </tr>,
                  opened === row.code && (
                    <tr key={`${row.code}-pcs`}>
                      <td colSpan={7} className="bg-gray-50"><PharmacyPcs code={row.code} /></td>
                    </tr>
                  ),
                ])}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
