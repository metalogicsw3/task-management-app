'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';

interface Policy {
  _id: string;
  title: string;
  category: string;
  content: string;
  isActive: boolean;
  effectiveDate: string;
  version: string;
  createdBy: { _id: string; username: string } | null;
  updatedBy: { _id: string; username: string } | null;
  createdAt: string;
  updatedAt: string;
}

const CATEGORIES = [
  'General',
  'HR',
  'Attendance',
  'Leave',
  'Code of Conduct',
  'IT & Security',
  'Finance',
];

const CATEGORY_COLORS: Record<string, string> = {
  HR:               'bg-purple-50 text-purple-700 border-purple-200',
  Attendance:       'bg-indigo-50 text-indigo-700 border-indigo-200',
  Leave:            'bg-blue-50 text-blue-700 border-blue-200',
  'Code of Conduct':'bg-amber-50 text-amber-700 border-amber-200',
  'IT & Security':  'bg-red-50 text-red-700 border-red-200',
  Finance:          'bg-green-50 text-green-700 border-green-200',
  General:          'bg-gray-100 text-gray-600 border-gray-200',
};

function categoryStyle(cat: string) {
  return CATEGORY_COLORS[cat] ?? 'bg-gray-100 text-gray-600 border-gray-200';
}

const INPUT = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-[#1e2939] focus:outline-none focus:ring-2 focus:ring-blue-500';

export default function PoliciesTab() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [policies, setPolicies]     = useState<Policy[]>([]);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState('');
  const [filterCat, setFilterCat]   = useState('');

  // View a single policy in full
  const [viewPolicy, setViewPolicy] = useState<Policy | null>(null);

  // Create / edit form
  const [showForm, setShowForm]     = useState(false);
  const [editPolicy, setEditPolicy] = useState<Policy | null>(null);
  const [saving, setSaving]         = useState(false);
  const [formError, setFormError]   = useState('');

  const emptyForm = {
    title: '', category: 'General', content: '',
    isActive: true, effectiveDate: new Date().toISOString().split('T')[0], version: '1.0',
  };
  const [form, setForm] = useState(emptyForm);

  // Global feedback
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchPolicies = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterCat) params.set('category', filterCat);
      if (search)    params.set('search', search);
      const res  = await fetch(`/api/policies?${params}`);
      const data = await res.json();
      if (data.success) setPolicies(data.policies);
    } catch { /* silent */ }
    finally  { setLoading(false); }
  }, [filterCat, search]);

  useEffect(() => { fetchPolicies(); }, [fetchPolicies]);

  // Auto-dismiss message
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage(null), 3500);
    return () => clearTimeout(id);
  }, [message]);

  const openCreate = () => {
    setEditPolicy(null);
    setForm(emptyForm);
    setFormError('');
    setShowForm(true);
  };

  const openEdit = (p: Policy) => {
    setEditPolicy(p);
    setForm({
      title:         p.title,
      category:      p.category,
      content:       p.content,
      isActive:      p.isActive,
      effectiveDate: p.effectiveDate.split('T')[0],
      version:       p.version,
    });
    setFormError('');
    setViewPolicy(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      setFormError('Title and content are required.');
      return;
    }
    setSaving(true); setFormError('');
    try {
      const url    = editPolicy ? `/api/policies/${editPolicy._id}` : '/api/policies';
      const method = editPolicy ? 'PUT' : 'POST';
      const res    = await fetch(url, {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ text: editPolicy ? 'Policy updated.' : 'Policy created.', type: 'success' });
        setShowForm(false);
        setEditPolicy(null);
        setForm(emptyForm);
        await fetchPolicies();
      } else {
        setFormError(data.error || 'Save failed.');
      }
    } catch { setFormError('Network error.'); }
    finally  { setSaving(false); }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) return;
    try {
      const res  = await fetch(`/api/policies/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setMessage({ text: 'Policy deleted.', type: 'success' });
        setViewPolicy(null);
        await fetchPolicies();
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch { setMessage({ text: 'Network error.', type: 'error' }); }
  };

  const toggleActive = async (p: Policy) => {
    try {
      const res  = await fetch(`/api/policies/${p._id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...p, isActive: !p.isActive }),
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ text: `Policy ${data.policy.isActive ? 'activated' : 'deactivated'}.`, type: 'success' });
        await fetchPolicies();
      }
    } catch { /* silent */ }
  };

  // Group policies by category for the list view
  const grouped = policies.reduce<Record<string, Policy[]>>((acc, p) => {
    (acc[p.category] = acc[p.category] || []).push(p);
    return acc;
  }, {});

  return (
    <div className="p-5 max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 mb-2">
          <span className="h-2 w-2 rounded-full bg-slate-400" />
          Company Policies
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Policies</h1>
            <p className="text-sm text-slate-500 mt-1">Company rules, guidelines, and procedures.</p>
          </div>
          {isAdmin && (
            <button onClick={openCreate}
              className="flex items-center gap-2 px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-semibold rounded-lg transition-colors shrink-0">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Add Policy
            </button>
          )}
        </div>
      </div>

      {/* Feedback */}
      {message && (
        <div className={`mb-4 px-4 py-3 rounded-lg text-sm font-medium ${
          message.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
        }`}>
          {message.text}
        </div>
      )}

      {/* Search + filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
          </svg>
          <input type="text" placeholder="Search policies…" value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm text-[#1e2939] focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <select value={filterCat} onChange={e => setFilterCat(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-[#1e2939] focus:outline-none focus:ring-2 focus:ring-blue-500">
          <option value="">All Categories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {/* Policy list */}
      {loading ? (
        <div className="text-center py-16 text-sm text-gray-400">Loading…</div>
      ) : policies.length === 0 ? (
        <div className="text-center py-20">
          <div className="w-16 h-16 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
            <svg className="h-8 w-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <p className="text-gray-500 font-medium">No policies yet.</p>
          {isAdmin && (
            <p className="text-sm text-gray-400 mt-1">Click &ldquo;Add Policy&rdquo; to create the first one.</p>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([cat, items]) => (
            <div key={cat}>
              {/* Category header */}
              <div className="flex items-center gap-2 mb-3">
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${categoryStyle(cat)}`}>
                  {cat}
                </span>
                <span className="text-xs text-gray-400">{items.length} polic{items.length !== 1 ? 'ies' : 'y'}</span>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {items.map(p => (
                  <div
                    key={p._id}
                    className={`bg-white border rounded-xl p-4 cursor-pointer hover:shadow-md transition-all group ${
                      p.isActive ? 'border-gray-200' : 'border-dashed border-gray-200 opacity-60'
                    }`}
                    onClick={() => setViewPolicy(p)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <h3 className="text-sm font-semibold text-gray-900 truncate">{p.title}</h3>
                          {!p.isActive && (
                            <span className="text-[10px] font-semibold text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">Draft</span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 line-clamp-2">{p.content.replace(/##+\s?/g, '').substring(0, 120)}…</p>
                      </div>
                      <svg className="h-4 w-4 text-gray-300 group-hover:text-gray-500 shrink-0 mt-0.5 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                    <div className="flex items-center gap-3 mt-3 pt-3 border-t border-gray-100 text-xs text-gray-400">
                      <span>v{p.version}</span>
                      <span>·</span>
                      <span>Effective {new Date(p.effectiveDate).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      {p.updatedBy && (
                        <>
                          <span>·</span>
                          <span>Updated by {p.updatedBy?.username ?? 'Unknown'}</span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── View Policy Modal ──────────────────────────────────────────────── */}
      {viewPolicy && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col">
            {/* Header */}
            <div className="flex items-start justify-between px-6 py-5 border-b border-gray-200">
              <div className="min-w-0 pr-4">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${categoryStyle(viewPolicy.category)}`}>
                    {viewPolicy.category}
                  </span>
                  <span className="text-xs text-gray-400">v{viewPolicy.version}</span>
                  {!viewPolicy.isActive && (
                    <span className="text-xs font-semibold text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">Draft</span>
                  )}
                </div>
                <h2 className="text-lg font-semibold text-gray-900">{viewPolicy.title}</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Effective {new Date(viewPolicy.effectiveDate).toLocaleDateString('en-PK', { day: 'numeric', month: 'long', year: 'numeric' })}
                  {viewPolicy.createdBy?.username && ` · Created by ${viewPolicy.createdBy.username}`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isAdmin && (
                  <>
                    <button onClick={() => openEdit(viewPolicy)}
                      className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                      Edit
                    </button>
                    <button onClick={() => handleDelete(viewPolicy._id, viewPolicy.title)}
                      className="px-3 py-1.5 text-xs font-medium text-red-500 border border-red-200 rounded-lg hover:bg-red-50 transition-colors">
                      Delete
                    </button>
                  </>
                )}
                <button onClick={() => setViewPolicy(null)}
                  className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="overflow-y-auto flex-1 px-6 py-5">
              <div className="prose prose-sm max-w-none text-gray-700 whitespace-pre-wrap leading-relaxed">
                {viewPolicy.content}
              </div>
            </div>

            {isAdmin && (
              <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between">
                <span className="text-xs text-gray-400">
                  Last updated {new Date(viewPolicy.updatedAt).toLocaleDateString('en-PK')}
                </span>
                <button
                  onClick={() => { toggleActive(viewPolicy); setViewPolicy(null); }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    viewPolicy.isActive
                      ? 'text-gray-500 border border-gray-300 hover:bg-gray-50'
                      : 'text-green-600 border border-green-200 hover:bg-green-50'
                  }`}
                >
                  {viewPolicy.isActive ? 'Deactivate (hide from team)' : 'Activate (publish to team)'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Create / Edit Form Modal ───────────────────────────────────────── */}
      {showForm && isAdmin && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h2 className="text-base font-semibold text-gray-900">
                {editPolicy ? 'Edit Policy' : 'New Policy'}
              </h2>
              <button onClick={() => setShowForm(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSave} className="overflow-y-auto flex-1 px-6 py-5 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Title <span className="text-red-500">*</span>
                  </label>
                  <input type="text" required value={form.title}
                    onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. Remote Work Policy"
                    className={INPUT} />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Category</label>
                  <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                    className={INPUT}>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Version</label>
                  <input type="text" value={form.version}
                    onChange={e => setForm(f => ({ ...f, version: e.target.value }))}
                    placeholder="e.g. 1.0"
                    className={INPUT} />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Effective Date</label>
                  <input type="date" value={form.effectiveDate}
                    onChange={e => setForm(f => ({ ...f, effectiveDate: e.target.value }))}
                    className={INPUT} />
                </div>

                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.isActive}
                      onChange={e => setForm(f => ({ ...f, isActive: e.target.checked }))}
                      className="rounded" />
                    <span className="text-sm text-gray-700">Published (visible to all team)</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Content <span className="text-red-500">*</span>
                </label>
                <p className="text-xs text-gray-400 mb-1.5">Plain text or Markdown. Use ## for headings, **bold**, - for bullet points.</p>
                <textarea required rows={14} value={form.content}
                  onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
                  placeholder={`## Overview\nDescribe this policy...\n\n## Rules\n- Rule 1\n- Rule 2\n\n## Consequences\nDescribe consequences...`}
                  className={INPUT + ' resize-y font-mono text-xs leading-relaxed'} />
              </div>

              {formError && (
                <div className="px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {formError}
                </div>
              )}
            </form>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 flex gap-3">
              <button onClick={handleSave} disabled={saving}
                className="flex-1 py-2 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-200 text-white text-sm font-semibold rounded-lg transition-colors">
                {saving ? 'Saving…' : editPolicy ? 'Save Changes' : 'Create Policy'}
              </button>
              <button type="button" onClick={() => setShowForm(false)}
                className="px-5 py-2 border border-gray-300 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
