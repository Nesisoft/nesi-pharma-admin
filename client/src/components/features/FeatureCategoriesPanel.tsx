import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { PlusIcon, PencilIcon, TrashIcon, XMarkIcon, CheckIcon } from '@heroicons/react/24/outline';
import api, { getErrorMessage } from '@/lib/api';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import {
  CATEGORY_COLORS,
  FEATURE_CATEGORIES_KEY,
  FeatureCategory,
  colorOf,
  useFeatureCategories,
} from '@/lib/featureCategories';

interface CategoryForm {
  key: string;
  name: string;
  description: string;
  color: string;
  sortOrder: string;
}

const emptyForm: CategoryForm = { key: '', name: '', description: '', color: 'gray', sortOrder: '' };

/**
 * Features > Categories: the categories a feature can be in. Super admins add,
 * edit and delete them; a category's key never changes (features and installed
 * apps use it), and one that features use can't be deleted.
 */
export default function FeatureCategoriesPanel({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const queryClient = useQueryClient();
  const { data: categories, isLoading, isError } = useFeatureCategories();
  const [editing, setEditing] = useState<FeatureCategory | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState<CategoryForm>(emptyForm);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: FEATURE_CATEGORIES_KEY });

  const closeModal = () => {
    setIsModalOpen(false);
    setEditing(null);
    setForm(emptyForm);
  };

  const saveMutation = useMutation({
    mutationFn: async (data: CategoryForm) => {
      const body = {
        name: data.name,
        description: data.description,
        color: data.color,
        ...(data.sortOrder.trim() !== '' && { sortOrder: Number(data.sortOrder) }),
      };
      const response = editing
        ? await api.put(`/feature-categories/${editing.id}`, body)
        : await api.post('/feature-categories', { ...body, key: data.key });
      return response.data;
    },
    onSuccess: () => {
      toast.success(editing ? 'Category updated' : 'Category added');
      refresh();
      closeModal();
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/feature-categories/${id}`)).data,
    onSuccess: () => {
      toast.success('Category deleted');
      setDeleteConfirm(null);
      refresh();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
      setDeleteConfirm(null);
      refresh();
    },
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setIsModalOpen(true);
  };

  const openEdit = (category: FeatureCategory) => {
    setEditing(category);
    setForm({
      key: category.key,
      name: category.name,
      description: category.description || '',
      color: category.color,
      sortOrder: String(category.sortOrder),
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate(form);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-40">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-gray-500">
          The categories a feature can be in, in the order the Features and Tier Configs pages show them.
          A category's key can't be changed, and one that features use can't be deleted.
        </p>
        {isSuperAdmin && (
          <button onClick={openCreate} className="btn btn-primary shrink-0">
            <PlusIcon className="h-5 w-5 mr-2" />
            Add Category
          </button>
        )}
      </div>

      <div className="card">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Key</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Order</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Features</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {isError || !categories?.length ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                    {isError ? 'The categories could not be loaded.' : 'No categories yet'}
                  </td>
                </tr>
              ) : (
                categories.map((category) => (
                  <tr key={category.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <span className={clsx('badge whitespace-nowrap', colorOf(category.color).badge)}>{category.name}</span>
                      {category.description && (
                        <div className="text-sm text-gray-500 mt-1 truncate max-w-xs">{category.description}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <code className="text-sm bg-gray-100 px-2 py-1 rounded">{category.key}</code>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700">{category.sortOrder}</td>
                    <td className="px-6 py-4 text-sm text-gray-700">{category.featureCount}</td>
                    <td className="px-6 py-4 text-right">
                      {isSuperAdmin && (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => openEdit(category)}
                            className="p-1 text-gray-400 hover:text-blue-600 rounded"
                            title={`Edit ${category.name}`}
                          >
                            <PencilIcon className="h-5 w-5" />
                          </button>
                          {deleteConfirm === category.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => deleteMutation.mutate(category.id)}
                                disabled={deleteMutation.isPending}
                                className="p-1 text-red-600 hover:text-red-700 rounded"
                                title={`Delete ${category.name}`}
                              >
                                <CheckIcon className="h-5 w-5" />
                              </button>
                              <button
                                onClick={() => setDeleteConfirm(null)}
                                className="p-1 text-gray-400 hover:text-gray-600 rounded"
                                title="Cancel"
                              >
                                <XMarkIcon className="h-5 w-5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setDeleteConfirm(category.id)}
                              disabled={category.featureCount > 0}
                              className="p-1 text-gray-400 hover:text-red-600 rounded disabled:opacity-40 disabled:hover:text-gray-400 disabled:cursor-not-allowed"
                              title={
                                category.featureCount > 0
                                  ? `${category.featureCount} ${category.featureCount === 1 ? 'feature uses' : 'features use'} it (archived ones count too): move them to another category first`
                                  : `Delete ${category.name}`
                              }
                            >
                              <TrashIcon className="h-5 w-5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex min-h-screen items-center justify-center p-4">
            <div className="fixed inset-0 bg-black bg-opacity-30" onClick={closeModal} />
            <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-medium text-gray-900">{editing ? 'Edit Category' : 'Add Category'}</h3>
                <button onClick={closeModal} className="p-1 text-gray-400 hover:text-gray-600 rounded" title="Close">
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category Key</label>
                  <input
                    type="text"
                    value={form.key}
                    onChange={(e) => setForm({ ...form, key: e.target.value.toLowerCase().replace(/\s+/g, '_') })}
                    className="input w-full"
                    placeholder="e.g., network"
                    maxLength={40}
                    required
                    disabled={!!editing}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    {editing
                      ? "Can't be changed: features and installed apps use it."
                      : 'Lowercase letters, numbers, - and _. It cannot be changed after creation.'}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Display Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="input w-full"
                    placeholder="e.g., Shop network"
                    maxLength={60}
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="input w-full"
                    rows={2}
                    maxLength={200}
                    placeholder="What features in this category are about (optional)"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Colour</label>
                    <div className="flex items-center gap-2">
                      <span className={clsx('h-5 w-5 rounded-full shrink-0', colorOf(form.color).swatch)} />
                      <select
                        value={form.color}
                        onChange={(e) => setForm({ ...form, color: e.target.value })}
                        className="input w-full"
                      >
                        {CATEGORY_COLORS.map((color) => (
                          <option key={color.value} value={color.value}>
                            {color.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Order</label>
                    <input
                      type="number"
                      min={0}
                      max={9999}
                      step={1}
                      value={form.sortOrder}
                      onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                      className="input w-full"
                      placeholder="Last"
                    />
                  </div>
                </div>

                <div>
                  <span className="text-xs text-gray-500 mr-2">Preview:</span>
                  <span className={clsx('badge', colorOf(form.color).badge)}>{form.name.trim() || 'Category'}</span>
                </div>

                <div className="flex gap-3 pt-4">
                  <button type="button" onClick={closeModal} className="btn btn-secondary flex-1">
                    Cancel
                  </button>
                  <button type="submit" disabled={saveMutation.isPending} className="btn btn-primary flex-1">
                    {saveMutation.isPending ? <LoadingSpinner size="sm" /> : editing ? 'Update' : 'Add'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
