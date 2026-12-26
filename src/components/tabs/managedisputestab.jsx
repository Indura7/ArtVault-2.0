import React, { useMemo, useState } from 'react';
import {
  Search,
  ShieldAlert,
  CheckCircle,
  XCircle,
  Clock,
  RotateCcw,
  X,
} from 'lucide-react';

const STATUS_FILTERS = [
  'All',
  'Artist Approved',
  'Pending Artist Review',
  'Reverse Approved',
  'Artist Rejected',
  'Admin Rejected',
];

function getStatusBadge(status) {
  switch (status) {
    case 'Artist Approved':
      return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30';
    case 'Pending Artist Review':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30';
    case 'Reverse Approved':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
    case 'Artist Rejected':
    case 'Admin Rejected':
      return 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30';
    default:
      return 'bg-slate-500/15 text-slate-600 border-slate-500/30';
  }
}

export default function ManageDisputesTab({
  darkMode,
  disputes = [],
  searchTerm,
  setSearchTerm,
  onApproveReverseOrder,
  onRejectReverseOrder,
}) {
  const [statusFilter, setStatusFilter] = useState('All');
  const [activeDecision, setActiveDecision] = useState(null); // { dispute, action: 'approve' | 'reject' }
  const [adminNote, setAdminNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const stats = useMemo(() => {
    const awaitingAdmin = disputes.filter((d) => d.status === 'Artist Approved').length;
    const reversed = disputes.filter((d) => d.status === 'Reverse Approved').length;
    const pendingArtist = disputes.filter((d) => d.status === 'Pending Artist Review').length;
    return {
      total: disputes.length,
      awaitingAdmin,
      pendingArtist,
      reversed,
    };
  }, [disputes]);

  const filtered = useMemo(() => {
    const q = (searchTerm || '').trim().toLowerCase();
    return disputes.filter((d) => {
      const matchesStatus = statusFilter === 'All' || d.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        String(d.order_id).includes(q) ||
        (d.artworkTitle || '').toLowerCase().includes(q) ||
        (d.artistName || '').toLowerCase().includes(q) ||
        (d.customerName || '').toLowerCase().includes(q) ||
        (d.reason || '').toLowerCase().includes(q) ||
        (d.artistResponse || '').toLowerCase().includes(q)
      );
    });
  }, [disputes, searchTerm, statusFilter]);

  const handleConfirmDecision = async (e) => {
    e.preventDefault();
    if (!activeDecision || isSubmitting) return;

    if (activeDecision.action === 'reject' && !adminNote.trim()) {
      return;
    }

    setIsSubmitting(true);
    try {
      if (activeDecision.action === 'approve') {
        await onApproveReverseOrder(activeDecision.dispute, adminNote.trim());
      } else {
        await onRejectReverseOrder(activeDecision.dispute, adminNote.trim());
      }
      setActiveDecision(null);
      setAdminNote('');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className={`p-4 rounded-xl border ${
            darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Total Disputes</span>
            <ShieldAlert className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold mt-2">{stats.total}</p>
        </div>

        <div
          className={`p-4 rounded-xl border ${
            darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Awaiting Admin Review</span>
            <CheckCircle className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-bold mt-2 text-blue-500">{stats.awaitingAdmin}</p>
        </div>

        <div
          className={`p-4 rounded-xl border ${
            darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Pending Artist</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold mt-2 text-amber-500">{stats.pendingArtist}</p>
        </div>

        <div
          className={`p-4 rounded-xl border ${
            darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Reversed Orders</span>
            <RotateCcw className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold mt-2 text-emerald-500">{stats.reversed}</p>
        </div>
      </div>

      {/* Main panel */}
      <div
        className={`p-6 rounded-xl border shadow-sm space-y-5 ${
          darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">Manage Artwork Disputes</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Review artist-approved disputes and authorize reverse orders for acceptable reasons.
            </p>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search order, artwork, artist..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`pl-9 pr-4 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                darkMode
                  ? 'bg-slate-800 border-slate-700 text-white'
                  : 'bg-slate-50 border-slate-300'
              }`}
            />
          </div>
        </div>

        {/* Status filters */}
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((filter) => {
            const active = statusFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition border cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : darkMode
                    ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {filter}
                {filter === 'Artist Approved' && stats.awaitingAdmin > 0
                  ? ` (${stats.awaitingAdmin})`
                  : ''}
              </button>
            );
          })}
        </div>

        {/* Disputes list */}
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-sm">
            No disputes match the current filter.
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((d) => {
              const readyForAdmin = d.status === 'Artist Approved';
              return (
                <div
                  key={d.id}
                  className={`p-4 rounded-xl border flex flex-col md:flex-row gap-4 ${
                    darkMode
                      ? 'bg-slate-800/40 border-slate-700'
                      : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <img
                    src={d.artworkImage || 'https://via.placeholder.com/160'}
                    alt={d.artworkTitle}
                    className="w-full md:w-28 h-28 object-cover rounded-lg shrink-0 bg-slate-200"
                  />

                  <div className="flex-1 space-y-2 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-sm">
                          {d.artworkTitle} &middot;{' '}
                          <span className="text-indigo-500">Order #{d.order_id}</span>
                        </h3>
                        <p className="text-xs text-slate-400">
                          Amount: {Number(d.amount || 0).toLocaleString()} LKR &middot;
                          Ordered: {d.orderDate} &middot; Disputed: {d.createdDate}
                        </p>
                      </div>

                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getStatusBadge(
                          d.status
                        )}`}
                      >
                        {d.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                      <div
                        className={`p-3 rounded-lg border ${
                          darkMode
                            ? 'bg-slate-900/60 border-slate-700'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Customer ({d.customerName})
                        </p>
                        <p className="text-slate-400 text-[11px]">{d.customerEmail}</p>
                        <p className="mt-1.5">{d.reason}</p>
                      </div>

                      <div
                        className={`p-3 rounded-lg border ${
                          darkMode
                            ? 'bg-slate-900/60 border-slate-700'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Artist ({d.artistName})
                        </p>
                        <p className="text-slate-400 text-[11px]">{d.artistEmail}</p>
                        <p className="mt-1.5">
                          {d.artistResponse || (
                            <span className="italic text-slate-400">
                              Awaiting artist response...
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    {d.adminResponse && (
                      <div
                        className={`p-2.5 rounded-lg border text-xs ${
                          darkMode
                            ? 'bg-slate-900/80 border-slate-700 text-slate-200'
                            : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                        }`}
                      >
                        <strong>Admin note:</strong> {d.adminResponse}
                      </div>
                    )}

                    {readyForAdmin && (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDecision({ dispute: d, action: 'approve' });
                            setAdminNote('');
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
                        >
                          <CheckCircle className="w-4 h-4" />
                          Approve Reverse Order
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDecision({ dispute: d, action: 'reject' });
                            setAdminNote('');
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          Reject Reverse Order
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Admin Decision Modal */}
      {activeDecision && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => {
            if (!isSubmitting) setActiveDecision(null);
          }}
        >
          <div
            className={`w-full max-w-md rounded-2xl border p-6 space-y-4 shadow-2xl ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold">
                  {activeDecision.action === 'approve'
                    ? 'Approve Reverse Order'
                    : 'Reject Reverse Order'}
                </h3>
                <p className="text-xs text-slate-400">
                  Order #{activeDecision.dispute.order_id} &middot;{' '}
                  {activeDecision.dispute.artworkTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDecision(null)}
                disabled={isSubmitting}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-800/30 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              className={`p-3 rounded-lg border text-xs ${
                darkMode
                  ? 'bg-slate-800 border-slate-700'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <p className="font-bold text-slate-400 uppercase text-[10px] mb-1">
                Artist&apos;s Reason
              </p>
              <p>{activeDecision.dispute.artistResponse || 'No reason provided.'}</p>
            </div>

            <form onSubmit={handleConfirmDecision} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-400 mb-1.5">
                  Admin Note{' '}
                  {activeDecision.action === 'reject' ? '(Required)' : '(Optional)'}
                </label>
                <textarea
                  rows={3}
                  required={activeDecision.action === 'reject'}
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder={
                    activeDecision.action === 'approve'
                      ? 'Optional note confirming the order reversal...'
                      : 'Explain why the artist reason is not acceptable for reversal...'
                  }
                  className={`w-full rounded-lg border p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-white'
                      : 'bg-white border-slate-300'
                  }`}
                />
              </div>

              {activeDecision.action === 'approve' && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  Approving will mark Order #{activeDecision.dispute.order_id} as{' '}
                  <strong>Reversed</strong> and re-list any Sold artwork back to{' '}
                  <strong>Approved</strong>.
                </p>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveDecision(null)}
                  disabled={isSubmitting}
                  className="flex-1 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    (activeDecision.action === 'reject' && !adminNote.trim())
                  }
                  className={`flex-1 py-2 rounded-lg text-white text-xs font-bold cursor-pointer disabled:opacity-50 ${
                    activeDecision.action === 'approve'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {isSubmitting
                    ? 'Saving...'
                    : activeDecision.action === 'approve'
                    ? 'Confirm Reversal'
                    : 'Confirm Reject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
