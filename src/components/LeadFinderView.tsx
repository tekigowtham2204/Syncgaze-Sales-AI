import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { Closer, Lead, Prospect, Setter } from '../types/crm';

interface LeadFinderViewProps {
  prospects: Prospect[];
  leads: Lead[];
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
  onOpenLead: (lead: Lead) => void;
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
  { id: 'it_software', label: 'IT, SaaS & Software' },
  { id: 'agencies_consulting', label: 'Agencies & Consulting' },
  { id: 'clinics_healthcare', label: 'Clinics & Healthcare' },
  { id: 'education_institutes', label: 'Colleges & Coaching' },
  { id: 'coworking_startups', label: 'Coworking & Startups' },
  { id: 'real_estate_hospitality', label: 'Real Estate & Hospitality' },
];

const OFFER_OPTIONS = [
  { id: 'all', label: 'Auto-Match Best SyncGaze Offer' },
  { id: 'workspace', label: 'SyncGaze Workspace Suite' },
  { id: 'saas', label: 'Custom SaaS, Dashboards & Apps' },
  { id: 'ai', label: 'AI Agents & Automation' },
];

const SIGNAL_LABELS: Record<string, string> = {
  FREE_EMAIL_ON_SITE: 'Uses free email on site',
  RUNNING_GOOGLE_ADS: 'Running Google Ads',
  RUNNING_META_ADS: 'Running Meta Ads',
  NO_ONLINE_BOOKING: 'No online booking',
  NO_INTAKE_FORMS: 'No intake forms',
  NO_AI_OR_CHAT_WIDGET: 'No live chat / AI widget',
  LEGACY_CMS_SITE: 'Legacy CMS site',
  ACTIVE_CAREERS_PAGE: 'Actively hiring',
  STARTUP_GROWTH_SIGNAL: 'Startup / funded',
  NO_SCHEMA_MARKUP: 'No schema markup',
};

export const LeadFinderView: React.FC<LeadFinderViewProps> = ({
  prospects,
  leads,
  setters,
  closers,
  onRunProspecting,
  onProfileUrl,
  onPushProspect,
  onPushBatch,
  onDeleteProspect,
  onOpenLead,
  onOpenKanban,
}) => {
  // Collapsible discovery / URL scan drawers (auto-open only if empty)
  const [activePanel, setActivePanel] = useState<'none' | 'discover' | 'url'>(
    prospects.length === 0 ? 'discover' : 'none'
  );

  // Discovery controls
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

  // Table Filters & Selection
  const [search, setSearch] = useState('');
  const [offerFilter, setOfferFilter] = useState('all');
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState<'fit_desc' | 'fit_asc' | 'name_asc'>('fit_desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [assignSetterId, setAssignSetterId] = useState(setters[0]?.id || '');
  const [assignCloserId, setAssignCloserId] = useState(closers[0]?.id || '');
  const [pushingId, setPushingId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  // Contact Detail Modal
  const [activeProspect, setActiveProspect] = useState<Prospect | null>(null);
  const [copiedField, setCopiedField] = useState<string>('');

  const filteredProspects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = prospects.filter((p) => {
      if (offerFilter !== 'all' && p.recommended_offer !== offerFilter) return false;
      if (p.fit_score < minScore) return false;
      if (q) {
        const hay = `${p.company_name} ${p.domain} ${p.city} ${p.decision_maker_name} ${p.email} ${p.phone} ${p.recommended_offer}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'fit_asc') return a.fit_score - b.fit_score;
      if (sortBy === 'name_asc') return a.company_name.localeCompare(b.company_name);
      return b.fit_score - a.fit_score;
    });
  }, [prospects, search, offerFilter, minScore, sortBy]);

  const handleRunDiscovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setRunning(true);
    setRunStatus(`Scanning ${city} businesses and profiling live sites...`);
    try {
      const res = await onRunProspecting({ city, vertical, targetOffer, limit });
      setRunStatus(`Found ${res.qualifiedCount} qualified prospects in ${res.city}.`);
      setActivePanel('none');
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
      setRunStatus('Website profiled and added to list.');
      setActivePanel('none');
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

  const handleCopy = (label: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(''), 1500);
  };

  const linkedLeadForActive = useMemo(() => {
    if (!activeProspect?.pushed_lead_id) return null;
    return leads.find((l) => l.id === activeProspect.pushed_lead_id) || null;
  }, [activeProspect, leads]);

  return (
    <div className="space-y-4 pb-8">
      {/* Compact Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, city, email, phone..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={offerFilter}
            onChange={(e) => setOfferFilter(e.target.value)}
            aria-label="Filter by recommended offer"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Offers</option>
            <option value="SyncGaze Workspace Suite">Workspace Suite</option>
            <option value="Custom SaaS & Apps">Custom SaaS & Apps</option>
            <option value="AI Agents & Automation">AI Agents & Automation</option>
          </select>

          <select
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
            aria-label="Filter by minimum fit score"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value={0}>Any Score</option>
            <option value={60}>Score 60+</option>
            <option value={80}>Score 80+</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === 'url' ? 'none' : 'url'))}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              activePanel === 'url'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Scan Website
          </button>

          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === 'discover' ? 'none' : 'discover'))}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activePanel === 'discover'
                ? 'bg-slate-900 text-white'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            Discover Leads
          </button>
        </div>
      </div>

      {/* Collapsible Discovery Panel */}
      {activePanel === 'discover' && (
        <form
          onSubmit={handleRunDiscovery}
          className="rounded-xl border border-blue-200 bg-white p-5 shadow-sm"
        >
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Find Indian Prospects</h3>
              <p className="text-xs text-slate-500">
                Scans public listings and websites to score SyncGaze fit. Nothing is emailed automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel('none')}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {INDIAN_CITIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCity(c)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  city.toLowerCase() === c.toLowerCase()
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">City</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Industry</label>
              <select
                value={vertical}
                onChange={(e) => setVertical(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {VERTICAL_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Target Offer</label>
              <select
                value={targetOffer}
                onChange={(e) => setTargetOffer(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {OFFER_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Batch Size</label>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={8}>8 companies</option>
                <option value={12}>12 companies</option>
                <option value={18}>18 companies</option>
                <option value={25}>25 companies</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setActivePanel('none')}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {running ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Scanning...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" /> Run Discovery
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Collapsible Single Website Scanner */}
      {activePanel === 'url' && (
        <form
          onSubmit={handleProfileSingle}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-slate-700">Website URL</label>
            <input
              type="text"
              required
              value={singleUrl}
              onChange={(e) => setSingleUrl(e.target.value)}
              placeholder="https://company.in"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Company Name (optional)
            </label>
            <input
              type="text"
              value={singleCompany}
              onChange={(e) => setSingleCompany(e.target.value)}
              placeholder="Acme India Pvt Ltd"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={profilingSingle}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {profilingSingle ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Profiling...
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" /> Profile Site
              </>
            )}
          </button>
        </form>
      )}

      {/* Status / Error Banner */}
      {(runStatus || error) && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            error
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <span>{error || runStatus}</span>
          <button
            type="button"
            onClick={() => {
              setRunStatus('');
              setError('');
            }}
            className="text-slate-400 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Contextual Batch Push Bar (appears only when rows are selected) */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5">
          <span className="text-xs font-semibold text-blue-950">
            {selectedIds.size} prospect{selectedIds.size > 1 ? 's' : ''} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={assignSetterId}
              onChange={(e) => setAssignSetterId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
              disabled={batchBusy}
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
                    `Added ${res.pushed} leads to Kanban (${res.skipped} skipped as duplicates).`
                  );
                } finally {
                  setBatchBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Send className="h-3.5 w-3.5" />
              Push Selected to Kanban
            </button>
          </div>
        </div>
      )}

      {/* Clean Prospect Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <span>
            <strong className="text-slate-900">{filteredProspects.length}</strong> prospects · Click any company to view full contact card
          </span>
          <button
            type="button"
            onClick={onOpenKanban}
            className="font-semibold text-blue-600 hover:underline"
          >
            Go to Pipeline
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="w-10 px-3 py-3">
                  <input
                    type="checkbox"
                    checked={unpushedVisible.length > 0 && selectedIds.size === unpushedVisible.length}
                    onChange={toggleSelectAll}
                    aria-label="Select all unpushed prospects"
                  />
                </th>
                <th
                  onClick={() => setSortBy((s) => (s === 'name_asc' ? 'fit_desc' : 'name_asc'))}
                  className="cursor-pointer select-none px-3.5 py-3 font-semibold hover:text-slate-900"
                >
                  Company
                </th>
                <th className="px-3.5 py-3 font-semibold">Contact Info</th>
                <th
                  onClick={() => setSortBy((s) => (s === 'fit_desc' ? 'fit_asc' : 'fit_desc'))}
                  className="cursor-pointer select-none px-3.5 py-3 font-semibold hover:text-slate-900"
                >
                  Fit & Recommended Pitch {sortBy === 'fit_desc' ? '↓' : sortBy === 'fit_asc' ? '↑' : ''}
                </th>
                <th className="px-3.5 py-3 text-right font-semibold">Pipeline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProspects.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-500">
                    No matching prospects. Click <strong>Discover Leads</strong> to pull real Indian companies.
                  </td>
                </tr>
              ) : (
                filteredProspects.map((p) => {
                  const isPushed = Boolean(p.pushed_lead_id);
                  const topSignals = p.signals.slice(0, 2).map((s) => SIGNAL_LABELS[s] || s);

                  return (
                    <tr
                      key={p.id}
                      onClick={() => setActiveProspect(p)}
                      className="cursor-pointer transition-colors hover:bg-blue-50/40"
                    >
                      <td className="px-3 py-3.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          disabled={isPushed}
                          checked={selectedIds.has(p.id)}
                          onChange={() => toggleSelect(p.id)}
                        />
                      </td>

                      {/* Company */}
                      <td className="px-3.5 py-3.5">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-0.5 inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                              p.fit_score >= 80
                                ? 'bg-emerald-100 text-emerald-800'
                                : p.fit_score >= 60
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {p.fit_score}
                          </span>
                          <div>
                            <div className="text-sm font-bold text-slate-900 hover:text-blue-600">
                              {p.company_name}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {p.city || 'India'} · {p.domain}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Contact Info */}
                      <td className="px-3.5 py-3.5">
                        {p.decision_maker_name && (
                          <div className="font-semibold text-slate-800">
                            {p.decision_maker_name}
                            {p.decision_maker_title && (
                              <span className="font-normal text-slate-500"> · {p.decision_maker_title}</span>
                            )}
                          </div>
                        )}
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                          {p.email && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Mail className="h-3 w-3 text-slate-400" />
                              {p.email}
                            </span>
                          )}
                          {p.phone && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Phone className="h-3 w-3 text-slate-400" />
                              {p.phone}
                            </span>
                          )}
                          {!p.email && !p.phone && <span className="text-slate-400">Click to view site</span>}
                        </div>
                      </td>

                      {/* Fit & Pitch */}
                      <td className="px-3.5 py-3.5">
                        <div className="font-semibold text-slate-900">{p.recommended_offer}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {topSignals.join(' · ')}
                          {p.signals.length > 2 && ` (+${p.signals.length - 2} more)`}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="px-3.5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          {isPushed ? (
                            <button
                              type="button"
                              onClick={() => {
                                const linked = leads.find((l) => l.id === p.pushed_lead_id);
                                if (linked) onOpenLead(linked);
                                else setActiveProspect(p);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> In Pipeline
                            </button>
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
                              <Send className="h-3 w-3" /> Add to Kanban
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

      {/* Company & Contact Card Modal (Matches Kanban Lead Card UX) */}
      {activeProspect && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setActiveProspect(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
              <div>
                <div className="flex items-center gap-2.5">
                  <Building2 className="h-5 w-5 text-blue-400" />
                  <h3 className="text-lg font-bold">{activeProspect.company_name}</h3>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                    Fit {activeProspect.fit_score}/100
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-2 text-xs text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {activeProspect.city || 'India'} · {activeProspect.category} ·{' '}
                  {activeProspect.discovery_source}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveProspect(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {/* Contact Information Block */}
              <div>
                <h4 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <UserCheck className="h-3.5 w-3.5 text-blue-600" /> Contact Information
                </h4>
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                  <div>
                    <span className="text-[11px] font-medium text-slate-500">Decision Maker</span>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {activeProspect.decision_maker_name || 'Not named on site'}
                    </p>
                    {activeProspect.decision_maker_title && (
                      <p className="text-xs text-slate-500">{activeProspect.decision_maker_title}</p>
                    )}
                  </div>

                  <div>
                    <span className="text-[11px] font-medium text-slate-500">Website</span>
                    <div className="mt-0.5">
                      <a
                        href={activeProspect.website_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:underline"
                      >
                        {activeProspect.domain}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] font-medium text-slate-500">Email Address</span>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900">
                        {activeProspect.email || 'Not found'}
                      </span>
                      {activeProspect.email && (
                        <>
                          <span
                            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              activeProspect.email_status === 'published'
                                ? 'bg-emerald-100 text-emerald-800'
                                : activeProspect.email_status === 'guess'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-red-100 text-red-800'
                            }`}
                          >
                            <ShieldCheck className="h-2.5 w-2.5" />
                            {activeProspect.email_status}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy('email', activeProspect.email)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                            title="Copy email"
                          >
                            {copiedField === 'email' ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] font-medium text-slate-500">Phone Number</span>
                    <div className="mt-0.5 flex items-center gap-2">
                      {activeProspect.phone ? (
                        <>
                          <a
                            href={`tel:${activeProspect.phone}`}
                            className="font-mono text-sm font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {activeProspect.phone}
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopy('phone', activeProspect.phone)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                            title="Copy phone"
                          >
                            {copiedField === 'phone' ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </>
                      ) : (
                        <span className="text-sm text-slate-400">Not listed</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* SyncGaze Pitch & Buying Signals */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Recommended SyncGaze Pitch
                    </span>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {activeProspect.recommended_offer}
                    </p>
                  </div>
                  {activeProspect.tech_stack.length > 0 && (
                    <div className="text-right">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Detected Stack
                      </span>
                      <p className="mt-0.5 text-xs font-medium text-slate-700">
                        {activeProspect.tech_stack.join(', ')}
                      </p>
                    </div>
                  )}
                </div>

                {activeProspect.profile_summary && (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                    {activeProspect.profile_summary}
                  </p>
                )}

                <div>
                  <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    All Buying Signals ({activeProspect.signals.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {activeProspect.signals.map((sig) => (
                      <span
                        key={sig}
                        className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800"
                      >
                        {SIGNAL_LABELS[sig] || sig}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              {linkedLeadForActive ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Active in CRM ({linkedLeadForActive.pipeline_status})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const target = linkedLeadForActive;
                      setActiveProspect(null);
                      onOpenLead(target);
                    }}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Open Full Lead Card
                  </button>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={assignSetterId}
                      onChange={(e) => setAssignSetterId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Assign Closer...</option>
                      {closers.map((c) => (
                        <option key={c.id} value={c.id}>
                          Closer: {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={pushingId === activeProspect.id}
                    onClick={async () => {
                      setPushingId(activeProspect.id);
                      try {
                        await onPushProspect(activeProspect.id, {
                          setter_id: assignSetterId || undefined,
                          closer_id: assignCloserId || undefined,
                        });
                        setActiveProspect(null);
                      } catch (err) {
                        setError((err as Error).message);
                      } finally {
                        setPushingId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Add to Kanban Pipeline
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
