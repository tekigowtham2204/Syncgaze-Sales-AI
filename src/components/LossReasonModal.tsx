import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { LOSS_REASONS, LossReason } from '../types/crm';

interface LossReasonModalProps {
  leadName: string;
  company: string;
  initialReason?: LossReason | null;
  onCancel: () => void;
  onConfirm: (reason: LossReason, note?: string) => Promise<void>;
}

export const LossReasonModal: React.FC<LossReasonModalProps> = ({
  leadName,
  company,
  initialReason,
  onCancel,
  onConfirm,
}) => {
  const [reason, setReason] = useState<LossReason | ''>(initialReason || '');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) {
      setError('Please select a Loss Reason before marking this lead Lost.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onConfirm(reason as LossReason, note.trim() || undefined);
    } catch (err) {
      setError((err as Error).message || 'Failed to mark lead as Lost.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Loss Reason Required</h3>
              <p className="text-xs text-slate-500">
                {leadName}
                {company ? ` · ${company}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <p className="text-sm text-slate-600">
            A lead cannot be moved to <span className="font-semibold text-red-600">Lost</span> without recording why the deal was lost.
          </p>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Loss Reason *
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as LossReason)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
              autoFocus
            >
              <option value="">Select a loss reason...</option>
              {LOSS_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Optional Closing Note
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add context for future win-back or coaching..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Confirm Lost Deal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
