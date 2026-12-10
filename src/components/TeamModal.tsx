import React, { useState } from 'react';
import { Check, Edit2, Trash2, UserPlus, Users, X } from 'lucide-react';
import { Closer, Setter } from '../types/crm';

interface TeamModalProps {
  setters: Setter[];
  closers: Closer[];
  onClose: () => void;
  onAddSetter: (payload: { name: string; email: string }) => Promise<void>;
  onUpdateSetter: (id: string, payload: { name: string; email: string }) => Promise<void>;
  onAddCloser: (payload: { name: string; email: string; default_commission_pct: number }) => Promise<void>;
  onUpdateCloser: (
    id: string,
    payload: { name: string; email: string; default_commission_pct: number }
  ) => Promise<void>;
  onClearAllData: () => Promise<void>;
}

export const TeamModal: React.FC<TeamModalProps> = ({
  setters,
  closers,
  onClose,
  onAddSetter,
  onUpdateSetter,
  onAddCloser,
  onUpdateCloser,
  onClearAllData,
}) => {
  const [setterName, setSetterName] = useState('');
  const [setterEmail, setSetterEmail] = useState('');
  const [closerName, setCloserName] = useState('');
  const [closerEmail, setCloserEmail] = useState('');
  const [closerComm, setCloserComm] = useState('10');

  const [editingSetter, setEditingSetter] = useState<{ id: string; name: string; email: string } | null>(null);
  const [editingCloser, setEditingCloser] = useState<{
    id: string;
    name: string;
    email: string;
    pct: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const submitSetter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setterName.trim()) return;
    setBusy(true);
    try {
      await onAddSetter({ name: setterName.trim(), email: setterEmail.trim() });
      setSetterName('');
      setSetterEmail('');
      setMsg('Setter added to team.');
    } finally {
      setBusy(false);
    }
  };

  const submitCloser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closerName.trim()) return;
    setBusy(true);
    try {
      await onAddCloser({
        name: closerName.trim(),
        email: closerEmail.trim(),
        default_commission_pct: Number(closerComm) || 10,
      });
      setCloserName('');
      setCloserEmail('');
      setCloserComm('10');
      setMsg('Closer added to team.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">SyncGaze Team Roster</h3>
              <p className="text-xs text-slate-500">Add or rename your Setters, Closers, and default commission rates</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {msg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              {msg}
            </div>
          )}

          <div className="grid gap-6 md:grid-cols-2">
            {/* Setters */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <h4 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <UserPlus className="h-4 w-4 text-blue-600" /> Setters ({setters.length})
              </h4>
              <ul className="mb-4 max-h-48 space-y-1.5 overflow-y-auto">
                {setters.map((s) => (
                  <li
                    key={s.id}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    {editingSetter?.id === s.id ? (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={editingSetter.name}
                          onChange={(e) => setEditingSetter({ ...editingSetter, name: e.target.value })}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                        <input
                          type="email"
                          value={editingSetter.email}
                          onChange={(e) => setEditingSetter({ ...editingSetter, email: e.target.value })}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateSetter(s.id, {
                                name: editingSetter.name,
                                email: editingSetter.email,
                              });
                              setEditingSetter(null);
                              setMsg('Setter updated.');
                            }}
                            className="rounded bg-emerald-600 px-2 py-1 text-white"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSetter(null)}
                            className="rounded border border-slate-200 px-2 py-1"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800">{s.name}</p>
                          <p className="truncate text-[11px] text-slate-400">{s.email || '—'}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingSetter({ id: s.id, name: s.name, email: s.email })}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Edit setter"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <form onSubmit={submitSetter} className="space-y-2">
                <input
                  type="text"
                  required
                  placeholder="New setter name"
                  value={setterName}
                  onChange={(e) => setSetterName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={setterEmail}
                  onChange={(e) => setSetterEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Add Setter
                </button>
              </form>
            </div>

            {/* Closers */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <h4 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <UserPlus className="h-4 w-4 text-emerald-600" /> Closers ({closers.length})
              </h4>
              <ul className="mb-4 max-h-48 space-y-1.5 overflow-y-auto">
                {closers.map((c) => (
                  <li
                    key={c.id}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    {editingCloser?.id === c.id ? (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={editingCloser.name}
                          onChange={(e) => setEditingCloser({ ...editingCloser, name: e.target.value })}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="email"
                            value={editingCloser.email}
                            onChange={(e) => setEditingCloser({ ...editingCloser, email: e.target.value })}
                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                          />
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={editingCloser.pct}
                            onChange={(e) => setEditingCloser({ ...editingCloser, pct: e.target.value })}
                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                          />
                        </div>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateCloser(c.id, {
                                name: editingCloser.name,
                                email: editingCloser.email,
                                default_commission_pct: Number(editingCloser.pct) || 10,
                              });
                              setEditingCloser(null);
                              setMsg('Closer updated.');
                            }}
                            className="rounded bg-emerald-600 px-2 py-1 text-white"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCloser(null)}
                            className="rounded border border-slate-200 px-2 py-1"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800">{c.name}</p>
                          <p className="truncate text-[11px] text-slate-400">{c.email || '—'}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                            {c.default_commission_pct}%
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingCloser({
                                id: c.id,
                                name: c.name,
                                email: c.email,
                                pct: String(c.default_commission_pct),
                              })
                            }
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title="Edit closer"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <form onSubmit={submitCloser} className="space-y-2">
                <input
                  type="text"
                  required
                  placeholder="New closer name"
                  value={closerName}
                  onChange={(e) => setCloserName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="email"
                    placeholder="Email (optional)"
                    value={closerEmail}
                    onChange={(e) => setCloserEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    placeholder="Comm %"
                    value={closerComm}
                    onChange={(e) => setCloserComm(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Add Closer
                </button>
              </form>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/50 px-4 py-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">Clear Workspace Data</p>
              <p className="text-[11px] text-slate-500">
                Clears all leads, prospects, payments, and activity logs to a clean slate.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onClearAllData();
                  setMsg('Workspace cleared.');
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
