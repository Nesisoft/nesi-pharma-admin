import { useSearchParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { canActOnCloud, seenText, pcState, branchesText, NOT_SET_UP, CloudPharmacy, CloudPc, CloudInvite, CloudProblem } from '@/lib/cloud';

interface CloudStatus {
  configured: boolean;
  reachable: boolean;
  address?: string;
  serverTime?: string;
  clockDifferenceMs?: number;
  schema?: string;
  error?: CloudProblem;
}

// One pharmacy's PCs and waiting invites, read when it is opened. Admins free
// a PC (phase 5 step 3): its token stops working and its branches have no PC.
function PharmacyPcs({ code, canAct }: { code: string; canAct: boolean }) {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery<{ pcs: CloudPc[]; invites: CloudInvite[] }>({
    queryKey: ['cloud-pharmacy', code],
    queryFn: async () => (await api.get(`/cloud/pharmacies/${encodeURIComponent(code)}`)).data.data,
  });
  const free = useMutation({
    mutationFn: async (pc: CloudPc) => (await api.post(`/cloud/pharmacies/${encodeURIComponent(code)}/pcs/${encodeURIComponent(pc.id)}/free`)).data,
    onSuccess: (answer) => {
      toast.success(answer.message);
      queryClient.invalidateQueries({ queryKey: ['cloud-pharmacy', code] });
      queryClient.invalidateQueries({ queryKey: ['cloud-pharmacies'] });
      queryClient.invalidateQueries({ queryKey: ['pharmacy-cloud'] });
    },
    onError: (failure) => toast.error(getErrorMessage(failure)),
  });

  function confirmFree(pc: CloudPc) {
    const branches = branchesText(pc) || 'no branch';
    const question =
      `Free ${pc.name || pc.deviceId} (${branches})? Last seen: ${seenText(pc.lastSeenAt)}.\n\n` +
      "It stops syncing at once, and its branches have no PC: the cloud's pages can sell for them again, and a new PC can be set up for each in the cloud's Settings > Branches. " +
      'Changes it never sent stay on it.';
    if (window.confirm(question)) free.mutate(pc);
  }

  if (isLoading) return <div className="py-3"><LoadingSpinner size="sm" /></div>;
  if (error || !data) return <p className="py-3 text-sm text-red-600">{getErrorMessage(error)}</p>;
  if (!data.pcs.length) return <p className="py-3 text-sm text-gray-500">No PCs have joined yet.</p>;
  return (
    <table className="table my-2">
      <thead><tr><th>PC</th><th>Branches</th><th>Joined</th><th>Last seen</th><th>State</th><th /></tr></thead>
      <tbody className="divide-y divide-gray-100 bg-white">
        {data.pcs.map((pc) => {
          const state = pcState(pc);
          return (
            <tr key={pc.id} className={clsx(pc.revokedAt && 'row-off')}>
              <td>{pc.name || pc.deviceId}</td>
              <td>{branchesText(pc)}</td>
              <td>{format(new Date(pc.createdAt), 'MMM d, yyyy')}</td>
              <td>{seenText(pc.lastSeenAt)}</td>
              <td title={pc.stopped?.at ? `Since ${format(new Date(pc.stopped.at), 'MMM d, yyyy HH:mm')}` : undefined}>
                <span className={clsx(state.tone === 'problem' && 'text-red-600')}>{state.text}</span>
              </td>
              <td className="text-right">
                {canAct && !pc.revokedAt && (
                  <button className="btn btn-warning btn-sm" disabled={free.isPending} onClick={() => confirmFree(pc)} title={`Free ${pc.name || pc.deviceId}`}>
                    Free
                  </button>
                )}
              </td>
            </tr>
          );
        })}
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
                    <td>
                      {row.pcs.count}
                      {row.pcs.stopped ? <span className="ml-1 text-red-600">({row.pcs.stopped} stopped)</span> : null}
                    </td>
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
                      <td colSpan={7} className="bg-gray-50"><PharmacyPcs code={row.code} canAct={canAct} /></td>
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
