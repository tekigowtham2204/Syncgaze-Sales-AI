import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { Closer, Prospect, Setter } from '../types/crm';

interface LeadFinderViewProps {
  prospects: Prospect[];
  campaigns: Array<{
    id: string;
    city: string;
    vertical: string;
    target_offer: string;
    discovered_count: number;
    qualified_count: number;
    created_at: string;
  }>;
  setters: Setter[];
  closers: Closer[];
  onRunProspecting: (payload: {
    city: string;
    vertical: string;
    targetOffer: string;
    limit: number;
  }) => Promise<{ discoveredCount: number; qualifiedCount: number; city: string }>;
  onProfileUrl: (payload: {
    website_url: string;
    company_name?: string;
    city?: string;
    targetOffer?: string;
  }) => Promise<void>;
  onPushProspect: (
    id: string,
    payload: { setter_id?: string; closer_id?: string }
  ) => Promise<void>;
  onPushBatch: (payload: {
    prospectIds: string[];
    setter_id?: string;
    closer_id?: string;
  }) => Promise<{ pushed: number; skipped: number }>;
  onDeleteProspect: (id: string) => Promise<void>;
  onOpenKanban: () => void;
}

const INDIAN_CITIES = [
  'Bengaluru',
  'Hyderabad',
  'Mumbai',
  'Pune',
  'Delhi',
  'Chennai',
  'Jalandhar',
];

const VERTICAL_OPTIONS = [
  { id: 'it_software', label: 'IT, SaaS & Software Companies' },
  { id: 'agencies_consulting', label: 'Agencies, Consulting & B2B Services' },
  { id: 'clinics_healthcare', label: 'Clinics, Dental & Healthcare' },
  { id: 'education_institutes', label: 'Colleges, Coaching & EdTech Institutes' },
  { id: 'coworking_startups', label: 'Coworking Hubs & Startup Offices' },
  { id: 'real_estate_hospitality', label: 'Real Estate, Travel & Hospitality' },
];

const OFFER_OPTIONS = [
  { id: 'all', label: 'All SyncGaze Offerings (Auto-Match Best Fit)' },
  { id: 'workspace', label: 'SyncGaze Workspace Suite (Mail, Forms, Contacts)' },
  { id: 'saas', label: 'Custom SaaS, Dashboards & Web/Mobile Apps' },
  { id: 'ai', label: 'AI Agents & Workflow Automation' },
];

const SIGNAL_LABELS: Record<string, { label: string; tone: string }> = {
  FREE_EMAIL_ON_SITE: { label: 'Free email on site', tone: 'bg-blue-50 text-blue-700 border-blue-200' },
  RUNNING_GOOGLE_ADS: { label: 'Running Google Ads', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  RUNNING_META_ADS: { label: 'Running Meta Ads', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  NO_ONLINE_BOOKING: { label: 'No online booking', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  NO_INTAKE_FORMS: { label: 'No intake forms', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  NO_AI_OR_CHAT_WIDGET: { label: 'No chat / AI widget', tone: 'bg-slate-100 text-slate-700 border-slate-200' },
  LEGACY_CMS_SITE: { label: 'Legacy CMS builder', tone: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  ACTIVE_CAREERS_PAGE: { label: 'Hiring / active careers', tone: 'bg-purple-50 text-purple-700 border-purple-200' },
  STARTUP_GROWTH_SIGNAL: { label: 'Startup / funding signal', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  NO_SCHEMA_MARKUP: { label: 'No schema markup', tone: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const LeadFinderView: React.FC<LeadFinderViewProps> = ({
  prospects,
  campaigns,
  setters,
  closers,
  onRunProspecting,
  onProfileUrl,
  onPushProspect,
  onPushBatch,
  onDeleteProspect,
  onOpenKanban,
}) => {
  const [city, setCity] = useState('Bengaluru');
  const [vertical, setVertical] = useState('it_software');
  const [targetOffer, setTargetOffer] = useState('all');
  const [limit, setLimit] = useState(12);
  const [running, setRunning] = useState(false);
  const [runStatus, setRunStatus] = useState('');
  const [error, setError] = useState('');

  // Single URL profiler
  const [singleUrl, setSingleUrl] = useState('');
  const [singleCompany, setSingleCompany] = useState('');
  const [profilingSingle, setProfilingSingle] = useState(false);

  // Filters & Selection
  const [search, setSearch] = useState('');
  const [offerFilter, setOfferFilter] = useState('all');
  const [minScore, setMinScore] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [assignSetterId, setAssignSetterId] = useState(setters[0]?.id || '');
  const [assignCloserId, setAssignCloserId] = useState(closers[0]?.id || '');
  const [pushingId, setPushingId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  const filteredProspects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prospects.filter((p) => {
      if (offerFilter !== 'all' && p.recommended_offer !== offerFilter) return false;
      if (p.fit_score < minScore) return false;
      if (q) {
        const hay = `${p.company_name} ${p.domain} ${p.city} ${p.decision_maker_name} ${p.email} ${p.profile_summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [prospects, search, offerFilter, minScore]);

  const handleRunDiscovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setRunning(true);
    setRunStatus(`Querying OpenStreetMap for ${city} and profiling live websites...`);
    try {
      const res = await onRunProspecting({ city, vertical, targetOffer, limit });
      setRunStatus(
        `Discovered ${res.discoveredCount} businesses in ${res.city}; profiled and scored ${res.qualifiedCount} live prospects.`
      );
    } catch (err) {
      setError((err as Error).message || 'Discovery failed.');
      setRunStatus('');
    } finally {
      setRunning(false);
    }
  };

  const handleProfileSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleUrl.trim()) return;
    setError('');
    setProfilingSingle(true);
    try {
      await onProfileUrl({
        website_url: singleUrl.trim(),
        company_name: singleCompany.trim() || undefined,
        city: city || 'India',
        targetOffer,
      });
      setSingleUrl('');
      setSingleCompany('');
      setRunStatus('Website profiled and enriched.');
    } catch (err) {
      setError((err as Error).message || 'Could not profile website.');
    } finally {
      setProfilingSingle(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const unpushedVisible = filteredProspects.filter((p) => !p.pushed_lead_id);

  const toggleSelectAll = () => {
    if (selectedIds.size === unpushedVisible.length && unpushedVisible.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(unpushedVisible.map((p) => p.id)));
    }
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Discovery & Profiling Controls */}
      <div className="grid gap-4 lg:grid-cols-3">
        <form
          onSubmit={handleRunDiscovery}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Compass className="h-5 w-5 text-blue-600" /> Discover Indian Businesses & Buying Signals
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Uses OpenStreetMap + live website profiling + DNS/MX verification at zero API cost. No emails are sent automatically.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {INDIAN_CITIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCity(c)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  city.toLowerCase() === c.toLowerCase()
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Target City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                placeholder="e.g. Bengaluru"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Industry Vertical</label>
              <select
                value={vertical}
                onChange={(e) => setVertical(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {VERTICAL_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">SyncGaze Offer Match</label>
              <select
                value={targetOffer}
                onChange={(e) => setTargetOffer(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {OFFER_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Max Websites</label>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value={8}>8 companies</option>
                <option value={12}>12 companies</option>
                <option value={18}>18 companies</option>
                <option value={25}>25 companies</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              {runStatus && <span className="font-medium text-emerald-700">{runStatus}</span>}
              {error && <span className="font-medium text-red-600">{error}</span>}
            </div>
            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
            >
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Discovering & Profiling...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Find Qualified Leads
                </>
              )}
            </button>
          </div>
        </form>

        {/* Direct Company URL Profiler */}
        <form
          onSubmit={handleProfileSingle}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
        >
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Globe className="h-4 w-4 text-emerald-600" /> Profile Specific Website
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Scan any Indian company website directly for SyncGaze signals, decision-makers, and verified MX email.
            </p>
            <div className="mt-3 space-y-2.5">
              <input
                type="text"
                required
                value={singleUrl}
                onChange={(e) => setSingleUrl(e.target.value)}
                placeholder="https://company.in"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
              <input
                type="text"
                value={singleCompany}
                onChange={(e) => setSingleCompany(e.target.value)}
                placeholder="Company name (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={profilingSingle}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {profilingSingle ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Profiling...
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" /> Profile Website
              </>
            )}
          </button>
        </form>
      </div>

      {/* Prospect Filter & Batch Push Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter prospects, domains, contacts..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={offerFilter}
            onChange={(e) => setOfferFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Recommended Offers</option>
            <option value="SyncGaze Workspace Suite">SyncGaze Workspace Suite</option>
            <option value="Custom SaaS & Apps">Custom SaaS & Apps</option>
            <option value="AI Agents & Automation">AI Agents & Automation</option>
          </select>

          <select
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value={0}>Any Fit Score</option>
            <option value={50}>Fit Score 50+</option>
            <option value={70}>Fit Score 70+</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={assignSetterId}
            onChange={(e) => setAssignSetterId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="">Assign Setter...</option>
            {setters.map((s) => (
              <option key={s.id} value={s.id}>
                Setter: {s.name}
              </option>
            ))}
          </select>

          <select
            value={assignCloserId}
            onChange={(e) => setAssignCloserId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="">Assign Closer...</option>
            {closers.map((c) => (
              <option key={c.id} value={c.id}>
                Closer: {c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={selectedIds.size === 0 || batchBusy}
            onClick={async () => {
              setBatchBusy(true);
              try {
                const res = await onPushBatch({
                  prospectIds: Array.from(selectedIds),
                  setter_id: assignSetterId || undefined,
                  closer_id: assignCloserId || undefined,
                });
                setSelectedIds(new Set());
                setRunStatus(
                  `Pushed ${res.pushed} qualified leads to Kanban (${res.skipped} skipped as duplicates).`
                );
              } finally {
                setBatchBusy(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            Push Selected ({selectedIds.size}) to Kanban
          </button>
        </div>
      </div>

      {/* Prospect Results Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <span>
            <strong className="text-slate-900">{filteredProspects.length}</strong> real prospects profiled
            {campaigns.length > 0 && ` across ${campaigns.length} discovery runs`}
          </span>
          <button
            type="button"
            onClick={onOpenKanban}
            className="font-semibold text-blue-600 hover:underline"
          >
            View Pipeline Kanban
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-[980px] w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-900 text-slate-200">
              <tr>
                <th className="px-3 py-3">
                  <input
                    type="checkbox"
                    checked={unpushedVisible.length > 0 && selectedIds.size === unpushedVisible.length}
                    onChange={toggleSelectAll}
                    aria-label="Select all unpushed prospects"
                  />
                </th>
                <th className="px-3.5 py-3 font-semibold">Fit</th>
                <th className="px-3.5 py-3 font-semibold">Company & Website</th>
                <th className="px-3.5 py-3 font-semibold">Recommended SyncGaze Pitch</th>
                <th className="px-3.5 py-3 font-semibold">Detected Buying Signals</th>
                <th className="px-3.5 py-3 font-semibold">Decision Maker & Email</th>
                <th className="px-3.5 py-3 text-right font-semibold">Pipeline Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProspects.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-500">
                    No prospects yet. Choose an Indian city and vertical above and click <strong>Find Qualified Leads</strong>.
                  </td>
                </tr>
              ) : (
                filteredProspects.map((p) => {
                  const isPushed = Boolean(p.pushed_lead_id);
                  return (
                    <tr key={p.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          disabled={isPushed}
                          checked={selectedIds.has(p.id)}
                          onChange={() => toggleSelect(p.id)}
                        />
                      </td>
                      <td className="px-3.5 py-3">
                        <span
                          className={`inline-flex h-8 w-10 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                            p.fit_score >= 70
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.fit_score >= 50
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {p.fit_score}
                        </span>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="font-bold text-slate-900">{p.company_name}</div>
                        <a
                          href={p.website_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-0.5 inline-flex items-center gap-1 text-blue-600 hover:underline"
                        >
                          {p.domain}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {p.city || 'India'} · {p.category}
                          {p.phone ? ` · ${p.phone}` : ''}
                        </div>
                      </td>
                      <td className="px-3.5 py-3">
                        <span className="inline-block rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white">
                          {p.recommended_offer}
                        </span>
                        {p.tech_stack.length > 0 && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            Stack: {p.tech_stack.slice(0, 3).join(', ')}
                          </p>
                        )}
                      </td>
                      <td className="max-w-xs px-3.5 py-3">
                        <div className="flex flex-wrap gap-1">
                          {p.signals.slice(0, 5).map((sig) => {
                            const meta = SIGNAL_LABELS[sig] || {
                              label: sig,
                              tone: 'bg-slate-100 text-slate-700 border-slate-200',
                            };
                            return (
                              <span
                                key={sig}
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${meta.tone}`}
                              >
                                {meta.label}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-3.5 py-3">
                        {p.decision_maker_name ? (
                          <div className="flex items-center gap-1 font-semibold text-slate-900">
                            <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                            <span>{p.decision_maker_name}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Company Contact</span>
                        )}
                        {p.decision_maker_title && (
                          <p className="text-[11px] text-slate-500">{p.decision_maker_title}</p>
                        )}
                        {p.email && (
                          <div className="mt-1 flex items-center gap-1.5">
                            <Mail className="h-3 w-3 text-slate-400" />
                            <span className="font-mono text-[11px] text-slate-800">{p.email}</span>
                            <span
                              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                p.email_status === 'published'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : p.email_status === 'guess'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-red-50 text-red-700'
                              }`}
                            >
                              <ShieldCheck className="h-2.5 w-2.5" />
                              {p.email_status}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isPushed ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" /> In Pipeline
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={pushingId === p.id}
                              onClick={async () => {
                                setPushingId(p.id);
                                setError('');
                                try {
                                  await onPushProspect(p.id, {
                                    setter_id: assignSetterId || undefined,
                                    closer_id: assignCloserId || undefined,
                                  });
                                } catch (err) {
                                  setError((err as Error).message);
                                } finally {
                                  setPushingId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              <Send className="h-3 w-3" /> Push to Kanban
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteProspect(p.id)}
                            title="Remove prospect"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
