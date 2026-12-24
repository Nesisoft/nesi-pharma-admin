import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { format } from 'date-fns';
import { BuildingStorefrontIcon, KeyIcon, MagnifyingGlassIcon, TrashIcon } from '@heroicons/react/24/outline';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { useAuth } from '@/contexts/AuthContext';
import api, { getErrorMessage } from '@/lib/api';
import {
  KIND_NAMES, needName, STATUS_NAMES, whatsAppLink,
  type RequestKind, type RequestStatus, type WebsiteRequest,
} from '@/lib/websiteRequests';

const statusColors: Record<RequestStatus, string> = {
  NEW: 'badge-warning',
  CONTACTED: 'badge-info',
  DONE: 'badge-success',
  CLOSED: 'badge-gray',
};

/** What visitors sent with the website's two forms, and our side of each */
export default function RequestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const page = Number(searchParams.get('page')) || 1;
  const filters = ['status', 'kind', 'search'].map((name) => [name, searchParams.get(name) || ''] as const);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['website-requests', 'list', page, ...filters.map(([, value]) => value)],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      for (const [name, value] of filters) if (value) params.set(name, value);
      const response = await api.get(`/website-requests?${params}`);
      return { requests: response.data.data as WebsiteRequest[], totalPages: (response.data.meta?.totalPages as number) || 1 };
    },
    // Visitors add to it while the page is open
    staleTime: 0,
  });

  const setParam = (name: string, value: string) =>
    setSearchParams((prev) => {
      if (value) prev.set(name, value);
      else prev.delete(name);
      if (name !== 'page') prev.delete('page');
      return prev;
    });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Requests</h1>
        <p className="mt-1 text-sm text-gray-500">What people sent with the website&apos;s forms: the free version, and licences</p>
      </div>

      <div className="card">
        <div className="card-body flex flex-col gap-4 sm:flex-row">
          <form onSubmit={(e) => { e.preventDefault(); setParam('search', search.trim()); }} className="relative flex-1">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
            <input
              type="search" value={search} onChange={(e) => setSearch(e.target.value)} className="input pl-10"
              placeholder="Search by name, pharmacy, phone, email or town, then press Enter" aria-label="Search requests"
            />
          </form>
          <select value={searchParams.get('kind') || ''} onChange={(e) => setParam('kind', e.target.value)} className="input sm:w-auto" aria-label="Form">
            <option value="">Both forms</option>
            {(Object.keys(KIND_NAMES) as RequestKind[]).map((kind) => <option key={kind} value={kind}>{KIND_NAMES[kind]}</option>)}
          </select>
          <select value={searchParams.get('status') || ''} onChange={(e) => setParam('status', e.target.value)} className="input sm:w-auto" aria-label="Status">
            <option value="">All statuses</option>
            {(Object.keys(STATUS_NAMES) as RequestStatus[]).map((status) => <option key={status} value={status}>{STATUS_NAMES[status]}</option>)}
          </select>
        </div>
      </div>

      {isLoading && <div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" /></div>}
      {error && (
        <div className="card card-body text-center" role="alert">
          <p className="text-gray-700">{getErrorMessage(error)}</p>
          <button type="button" onClick={() => refetch()} className="btn btn-secondary mt-4">Try again</button>
        </div>
      )}
      {data?.requests.length === 0 && (
        <p className="card card-body text-center text-gray-500">
          {filters.some(([, value]) => value) ? 'No request matches.' : 'No requests yet. What visitors send on the website appears here.'}
        </p>
      )}
      {data?.requests.map((request) => <RequestCard key={request.id} request={request} />)}

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <button type="button" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))} className="btn btn-secondary">Newer</button>
          <p className="text-sm text-gray-500">Page {page} of {data.totalPages}</p>
          <button type="button" disabled={page >= data.totalPages} onClick={() => setParam('page', String(page + 1))} className="btn btn-secondary">Older</button>
        </div>
      )}
    </div>
  );
}

function RequestCard({ request }: { request: WebsiteRequest }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState(request.staffNotes ?? '');
  const canManage = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const again = () => queryClient.invalidateQueries({ queryKey: ['website-requests'] });

  const save = useMutation({
    mutationFn: (changes: { status?: RequestStatus; staffNotes?: string }) => api.put(`/website-requests/${request.id}`, changes),
    onSuccess: () => {
      toast.success('Saved');
      again();
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/website-requests/${request.id}`),
    onSuccess: () => {
      toast.success('Request deleted');
      again();
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const wanted: [string, React.ReactNode][] = [
    ['Would like', needName(request.need)],
    ['Plan', request.kind === 'LICENCE' ? request.planCode ?? 'Not sure yet' : null],
    ['PCs', request.pcs],
    ['Branches', request.branches],
  ];

  return (
    <article className="card" aria-label={`Request from ${request.pharmacyName}`}>
      <div className="card-header flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-lg font-medium text-gray-900">{request.pharmacyName}</h2>
        <span className={clsx('badge', request.kind === 'LICENCE' ? 'badge-info' : 'badge-gray')}>{KIND_NAMES[request.kind]}</span>
        <span className={clsx('badge', statusColors[request.status])}>{STATUS_NAMES[request.status]}</span>
        {request.possibleSpam && <span className="badge badge-danger">Possible spam</span>}
        <time dateTime={request.createdAt} className="text-sm text-gray-500 sm:ml-auto">
          {format(new Date(request.createdAt), 'MMM d, yyyy, HH:mm')}
        </time>
      </div>

      <div className="card-body grid gap-6 md:grid-cols-3">
        <div className="space-y-1 text-sm">
          <p className="font-medium text-gray-900">{request.name}</p>
          <p>
            <a href={`tel:${request.phone.replace(/[^\d+]/g, '')}`} className="text-primary-600 hover:underline">{request.phone}</a>
            {' '}
            <a href={whatsAppLink(request.phone)} target="_blank" rel="noreferrer" className="ml-2 text-primary-600 hover:underline">WhatsApp</a>
          </p>
          <p><a href={`mailto:${request.email}`} className="break-all text-primary-600 hover:underline">{request.email}</a></p>
          <p className="text-gray-500">{[request.town, request.region].filter(Boolean).join(', ')}</p>
          {request.possibleSpam && (
            <p className="pt-2 text-gray-700">
              A hidden box in the form was filled in. Spam programs do that, but so can a password manager. If the name and
              phone number look real, treat it as a customer.
            </p>
          )}
        </div>

        <div className="space-y-2 text-sm">
          <dl className="space-y-1">
            {wanted.filter(([, value]) => value !== null).map(([label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="text-gray-500">{label}:</dt>
                <dd className="text-gray-900">{value}</dd>
              </div>
            ))}
          </dl>
          {request.message && <p className="whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-3 text-gray-700">{request.message}</p>}
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor={`status-${request.id}`} className="label">Status</label>
            <select
              id={`status-${request.id}`} value={request.status} disabled={save.isPending} className="input"
              onChange={(e) => save.mutate({ status: e.target.value as RequestStatus })}
            >
              {(Object.keys(STATUS_NAMES) as RequestStatus[]).map((status) => <option key={status} value={status}>{STATUS_NAMES[status]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`notes-${request.id}`} className="label">Our notes</label>
            <textarea id={`notes-${request.id}`} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} className="input" />
            {notes !== (request.staffNotes ?? '') && (
              <button type="button" disabled={save.isPending} onClick={() => save.mutate({ staffNotes: notes })} className="btn btn-secondary btn-sm mt-2">
                Save notes
              </button>
            )}
          </div>
        </div>
      </div>

      {canManage && (
        <div className="flex flex-wrap items-center gap-3 border-t border-gray-200 px-6 py-4">
          {request.pharmacy ? (
            <>
              <Link to={`/pharmacies/${request.pharmacy.id}`} className="btn btn-secondary">
                <BuildingStorefrontIcon className="mr-2 h-5 w-5" />
                Open {request.pharmacy.name}
              </Link>
              <Link
                to={`/licenses/generate?${new URLSearchParams({ pharmacy: request.pharmacy.id, ...(request.planCode ? { plan: request.planCode } : {}) })}`}
                className="btn btn-primary"
              >
                <KeyIcon className="mr-2 h-5 w-5" />
                Generate License
              </Link>
            </>
          ) : (
            <Link to={`/pharmacies/new?request=${request.id}`} className="btn btn-secondary">
              <BuildingStorefrontIcon className="mr-2 h-5 w-5" />
              Add as Pharmacy
            </Link>
          )}
          <button
            type="button" disabled={remove.isPending} className="btn ml-auto text-red-600 hover:bg-red-50 focus:ring-red-500"
            onClick={() => {
              if (window.confirm(`Delete the request from ${request.pharmacyName}, with its contact details? This can't be undone.`)) remove.mutate();
            }}
          >
            <TrashIcon className="mr-2 h-5 w-5" />
            Delete
          </button>
        </div>
      )}
    </article>
  );
}
