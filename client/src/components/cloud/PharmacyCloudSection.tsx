import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { canActOnCloud, seenText, NOT_SET_UP, CloudPharmacy, CloudInvite, CloudProblem } from '@/lib/cloud';
import { ClipboardDocumentIcon, CloudIcon } from '@heroicons/react/24/outline';

interface CloudLicence {
  id: string;
  licenseKey: string;
  tierCode: string | null;
  status: string;
  includesCloudSync: boolean;
}

interface Section {
  configured: boolean;
  reachable: boolean;
  error?: CloudProblem;
  onCloud: CloudPharmacy | null;
  invites: CloudInvite[];
  licences: CloudLicence[];
}

interface MadeInvite {
  code: string;
  pharmacyCode: string;
  expiresAt: string;
}

// Why a licence can't join the cloud, or null when it can
function licenceProblem(licence: CloudLicence): string | null {
  if (licence.status === 'REVOKED') return 'revoked';
  if (!licence.includesCloudSync) return 'its plan has no Cloud Sync';
  return null;
}

/**
 * A pharmacy's Cloud section: is it on the cloud (its code, state and PCs),
 * its waiting invites, and for admins a new invite for one of its licences.
 * An invite's code is shown once, right after it is made.
 */
export default function PharmacyCloudSection({ pharmacyId }: { pharmacyId: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canAct = canActOnCloud(user?.role);
  const [licenceId, setLicenceId] = useState('');
  const [pharmacyCode, setPharmacyCode] = useState('');
  const [days, setDays] = useState(7);
  const [codeProblem, setCodeProblem] = useState<string | null>(null);
  const [made, setMade] = useState<MadeInvite | null>(null);

  const { data: section, isLoading } = useQuery<Section>({
    queryKey: ['pharmacy-cloud', pharmacyId],
    queryFn: async () => (await api.get(`/pharmacies/${pharmacyId}/cloud`)).data.data,
    staleTime: 30 * 1000,
  });

  const canInvite = Boolean(canAct && section?.configured && section.reachable && !section.onCloud);
  const joinable = useMemo(() => section?.licences.filter((licence) => !licenceProblem(licence)) || [], [section]);

  // A free code from the pharmacy's name, once
  const { data: suggestion } = useQuery<{ suggested: string | null }>({
    queryKey: ['pharmacy-cloud-code', pharmacyId],
    queryFn: async () => (await api.get(`/pharmacies/${pharmacyId}/cloud/codes`)).data.data,
    enabled: canInvite,
    staleTime: Infinity,
  });
  useEffect(() => {
    if (suggestion?.suggested && !pharmacyCode) setPharmacyCode(suggestion.suggested);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fill it in once, never over what was typed
  }, [suggestion]);
  useEffect(() => {
    if (!licenceId && joinable.length) setLicenceId(joinable[0].id);
  }, [joinable, licenceId]);

  async function checkCode() {
    if (!pharmacyCode.trim()) return;
    try {
      const answer = (await api.get(`/pharmacies/${pharmacyId}/cloud/codes`, { params: { code: pharmacyCode } })).data.data;
      setCodeProblem(answer.problem || (answer.taken ? 'That code is taken on the cloud' : null));
    } catch {
      setCodeProblem(null);
    }
  }

  const invite = useMutation({
    mutationFn: async () => (await api.post(`/pharmacies/${pharmacyId}/cloud/invites`, { licenceId, pharmacyCode: pharmacyCode.trim(), days })).data.data,
    onSuccess: (answer: MadeInvite) => {
      setMade(answer);
      queryClient.invalidateQueries({ queryKey: ['pharmacy-cloud', pharmacyId] });
      queryClient.invalidateQueries({ queryKey: ['cloud-pharmacies'] });
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const setStatus = useMutation({
    mutationFn: async (action: 'suspend' | 'activate') => (await api.post(`/cloud/pharmacies/${section!.onCloud!.code}/${action}`)).data,
    onSuccess: (answer) => {
      toast.success(answer.message);
      queryClient.invalidateQueries({ queryKey: ['pharmacy-cloud', pharmacyId] });
      queryClient.invalidateQueries({ queryKey: ['cloud-pharmacies'] });
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  function confirmStatus(action: 'suspend' | 'activate') {
    const onCloud = section!.onCloud!;
    const question =
      action === 'suspend'
        ? `Suspend ${onCloud.name} on the cloud now? Its staff can't sign in there and its PCs stop syncing (they keep working on their own) until it is allowed again.`
        : `Allow ${onCloud.name} on the cloud again?`;
    if (window.confirm(question)) setStatus.mutate(action);
  }

  async function copyCode() {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(made.code);
      toast.success('Invite code copied');
    } catch {
      toast.error('Could not copy: select the code and copy it');
    }
  }

  return (
    <div className="card">
      <div className="card-header flex items-center gap-2">
        <CloudIcon className="h-5 w-5 text-gray-400" />
        <h2 className="text-lg font-medium">Cloud</h2>
      </div>
      <div className="card-body space-y-4">
        {isLoading || !section ? (
          <div className="flex justify-center py-4"><LoadingSpinner /></div>
        ) : !section.configured ? (
          <p className="text-sm text-gray-500">{NOT_SET_UP}</p>
        ) : !section.reachable ? (
          <p className="text-sm text-red-600">Can't reach the cloud: {section.error?.message}</p>
        ) : (
          <>
            {section.onCloud ? (
              <div className="space-y-3">
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-gray-500">Pharmacy code</dt><dd className="mt-1 font-mono">{section.onCloud.code}</dd></div>
                  <div>
                    <dt className="text-gray-500">On the cloud</dt>
                    <dd className="mt-1">
                      <span className={clsx('badge', section.onCloud.status === 'active' ? 'badge-success' : 'badge-danger')}>
                        {section.onCloud.status === 'active' ? 'Active' : 'Suspended'}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-gray-500">PCs</dt>
                    <dd className="mt-1">
                      {section.onCloud.pcs.count}
                      {section.onCloud.pcs.stopped ? <span className="ml-1 text-red-600">({section.onCloud.pcs.stopped} stopped)</span> : null}
                    </dd>
                  </div>
                  <div><dt className="text-gray-500">Last seen</dt><dd className="mt-1">{seenText(section.onCloud.pcs.lastSeenAt)}</dd></div>
                </dl>
                {section.onCloud.update && !section.onCloud.update.ok && (
                  <p className="text-sm text-red-600">Its database couldn't be updated: {section.onCloud.update.error?.message}</p>
                )}
                <div className="flex gap-2">
                  <Link to={`/cloud?code=${encodeURIComponent(section.onCloud.code)}`} className="btn btn-secondary">See its PCs</Link>
                  {canAct &&
                    (section.onCloud.status === 'active' ? (
                      <button className="btn btn-warning" disabled={setStatus.isPending} onClick={() => confirmStatus('suspend')}>Suspend on the Cloud</button>
                    ) : (
                      <button className="btn btn-success" disabled={setStatus.isPending} onClick={() => confirmStatus('activate')}>Allow on the Cloud</button>
                    ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-500">Not on the cloud. Its main PC joins with an invite code, in Settings &gt; Cloud.</p>
            )}

            {made && (
              <div className="rounded-lg border border-primary-200 bg-primary-50 p-4 space-y-2">
                <p className="text-sm font-medium">Invite code for {made.pharmacyCode}</p>
                <div className="flex items-center gap-2">
                  <code className="text-lg font-mono tracking-wider select-all">{made.code}</code>
                  <button className="btn btn-secondary p-2" title="Copy the invite code" onClick={copyCode}>
                    <ClipboardDocumentIcon className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-xs text-gray-600">
                  Shown only now: send it to the pharmacy. They type it in Settings &gt; Cloud on their main PC before{' '}
                  {format(new Date(made.expiresAt), 'MMM d, yyyy HH:mm')}. A new invite replaces it.
                </p>
              </div>
            )}

            {section.invites.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-gray-700">Waiting invites</h3>
                <ul className="mt-2 divide-y divide-gray-100 text-sm">
                  {section.invites.map((row) => (
                    <li key={`${row.pharmacyCode}-${row.createdAt}`} className="py-2 flex justify-between">
                      <span className="font-mono">{row.pharmacyCode}</span>
                      <span className="text-gray-500">
                        until {format(new Date(row.expiresAt), 'MMM d, yyyy')}
                        {row.madeBy ? `, by ${row.madeBy}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {canInvite && (
              <form
                className="space-y-3 border-t border-gray-100 pt-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  invite.mutate();
                }}
              >
                <h3 className="text-sm font-medium text-gray-700">{section.invites.length ? 'New invite (replaces the waiting one)' : 'Invite to the cloud'}</h3>
                {section.licences.length === 0 ? (
                  <p className="text-sm text-gray-500">The pharmacy has no licence yet.</p>
                ) : (
                  <>
                    <label className="block text-sm">
                      <span className="text-gray-600">Licence its main PC has</span>
                      <select className="input mt-1" value={licenceId} onChange={(event) => setLicenceId(event.target.value)}>
                        {section.licences.map((licence) => {
                          const problem = licenceProblem(licence);
                          return (
                            <option key={licence.id} value={licence.id} disabled={Boolean(problem)}>
                              {licence.licenseKey} ({licence.tierCode || 'no plan'}){problem ? `: ${problem}` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                    <label className="block text-sm">
                      <span className="text-gray-600">Pharmacy code (its staff type it to sign in on the cloud)</span>
                      <input
                        className="input mt-1 font-mono"
                        value={pharmacyCode}
                        onChange={(event) => {
                          setPharmacyCode(event.target.value.toLowerCase());
                          setCodeProblem(null);
                        }}
                        onBlur={checkCode}
                        placeholder="agnes-pharmacy"
                      />
                      {codeProblem && <span className="text-xs text-red-600">{codeProblem}</span>}
                    </label>
                    <label className="block text-sm">
                      <span className="text-gray-600">Lasts (days)</span>
                      <input className="input mt-1 w-24" type="number" min={1} max={30} value={days} onChange={(event) => setDays(Number(event.target.value))} />
                    </label>
                    <button type="submit" className="btn btn-primary" disabled={invite.isPending || !licenceId || !pharmacyCode.trim() || Boolean(codeProblem)}>
                      {invite.isPending ? <LoadingSpinner size="sm" className="mr-2" /> : null}
                      Make Invite Code
                    </button>
                    {joinable.length === 0 && <p className="text-xs text-gray-500">None of its licences can join: the plan needs Cloud Sync.</p>}
                  </>
                )}
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
