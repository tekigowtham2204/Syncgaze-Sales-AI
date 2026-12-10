import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  BarChart3,
  Bell,
  Compass,
  Kanban,
  Menu,
  Plus,
  Search,
  Table2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { api } from './lib/api';
import {
  computeFinancialMetrics,
  computeProjections,
  detectRevenueLeaks,
  enrichLeads,
  EnrichedLead,
  formatMoney,
  formatPct,
  todayDateKey,
} from './lib/calculations';
import {
  CrmState,
  ForecastSettings,
  Lead,
  LossReason,
  PipelineStatus,
} from './types/crm';
import { KanbanView } from './components/KanbanView';
import { LeadLogView } from './components/LeadLogView';
import { DashboardView } from './components/DashboardView';
import { ProjectionView } from './components/ProjectionView';
import { LeadFinderView } from './components/LeadFinderView';
import { LeadModal } from './components/LeadModal';
import { LossReasonModal } from './components/LossReasonModal';
import { TeamModal } from './components/TeamModal';

type NavSection = 'dashboard' | 'finder' | 'kanban' | 'log' | 'projections';
type SearchScope = 'all' | 'pipeline' | 'prospects';

const GENERAL_NAV: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: BarChart3 },
  { id: 'finder', label: 'Lead Finder', shortLabel: 'Finder', icon: Compass },
  { id: 'kanban', label: 'Sales Pipeline', shortLabel: 'Pipeline', icon: Kanban },
  { id: 'log', label: 'Lead Log', shortLabel: 'Leads', icon: Table2 },
];

const TOOLS_NAV: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'projections', label: 'Revenue Forecast', shortLabel: 'Forecast', icon: TrendingUp },
];

export default function App() {
  const [state, setState] = useState<CrmState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Top Command Search
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('all');
  const [searchFocused, setSearchFocused] = useState(false);

  // Modals
  const [leadModal, setLeadModal] = useState<{
    open: boolean;
    lead: Lead | null;
    initialStage?: PipelineStatus;
  }>({ open: false, lead: null });

  const [pendingLossMove, setPendingLossMove] = useState<{
    lead: EnrichedLead;
    targetStage: PipelineStatus;
  } | null>(null);

  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [toast, setToast] = useState<string>('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const loadData = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setState(data);
      setLoadError('');
    } catch (err) {
      setLoadError((err as Error).message || 'Unable to connect to CRM server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const enrichedLeads = useMemo(() => {
    if (!state) return [];
    return enrichLeads(state.leads, state.setters, state.closers);
  }, [state]);

  const leaks = useMemo(() => detectRevenueLeaks(enrichedLeads), [enrichedLeads]);

  const financial = useMemo(() => {
    if (!state) return null;
    return computeFinancialMetrics(state, enrichedLeads);
  }, [state, enrichedLeads]);

  const expectedProjection = useMemo(() => {
    if (!state) return null;
    return computeProjections(state, enrichedLeads, state.forecastSettings).scenarios.find(
      (s) => s.key === 'expected'
    )!;
  }, [state, enrichedLeads]);

  const searchMatches = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q || !state) return { leads: [], prospects: [] };
    const matchedLeads =
      searchScope === 'prospects'
        ? []
        : enrichedLeads
            .filter((l) =>
              `${l.lead_name} ${l.company} ${l.email} ${l.phone} ${l.pipeline_status}`
                .toLowerCase()
                .includes(q)
            )
            .slice(0, 5);
    const matchedProspects =
      searchScope === 'pipeline'
        ? []
        : (state.prospects || [])
            .filter((p) =>
              `${p.company_name} ${p.domain} ${p.city} ${p.email} ${p.decision_maker_name}`
                .toLowerCase()
                .includes(q)
            )
            .slice(0, 5);
    return { leads: matchedLeads, prospects: matchedProspects };
  }, [globalQuery, searchScope, enrichedLeads, state]);

  const handleSaveLead = async (payload: Partial<Lead>, existingId?: string) => {
    if (existingId) {
      const res = await api.updateLead(existingId, payload);
      setState(res.state);
      showToast('Lead updated.');
    } else {
      const res = await api.createLead(payload);
      setState(res.state);
      showToast('Lead added to pipeline.');
    }
  };

  const handleDeleteLead = async (id: string) => {
    const res = await api.deleteLead(id);
    setState(res.state);
    showToast('Lead removed.');
  };

  const handleMoveStage = async (lead: EnrichedLead, targetStage: PipelineStatus) => {
    if (targetStage === 'Lost' && !lead.loss_reason) {
      setPendingLossMove({ lead, targetStage });
      return;
    }
    const res = await api.moveLeadStage(lead.id, targetStage, lead.loss_reason);
    setState(res.state);
    showToast(`Moved ${lead.lead_name} to ${targetStage}.`);
  };

  const handleConfirmLoss = async (reason: LossReason, note?: string) => {
    if (!pendingLossMove) return;
    const { lead, targetStage } = pendingLossMove;
    const nextNotes = note
      ? lead.follow_up_notes
        ? `${lead.follow_up_notes}\n[Lost - ${reason}]: ${note}`
        : `[Lost - ${reason}]: ${note}`
      : lead.follow_up_notes;

    const res = await api.updateLead(lead.id, {
      pipeline_status: targetStage,
      loss_reason: reason,
      follow_up_notes: nextNotes,
    });
    setState(res.state);
    setPendingLossMove(null);
    showToast(`Marked ${lead.lead_name} Lost.`);
  };

  const handleQuickTouch = async (lead: EnrichedLead) => {
    const res = await api.updateLead(lead.id, {
      last_touch_date: todayDateKey(),
    });
    setState(res.state);
    showToast(`Touch logged for ${lead.lead_name}.`);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F4EE]">
        <div className="rounded-3xl bg-white px-8 py-6 text-center">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-3 border-[#141517] border-t-transparent" />
          <p className="mt-3 text-sm font-semibold text-[#141517]">Loading SyncGaze...</p>
        </div>
      </div>
    );
  }

  if (loadError || !state || !financial || !expectedProjection) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F4EE] p-4">
        <div className="max-w-md rounded-3xl bg-white p-6 text-center">
          <AlertOctagon className="mx-auto h-8 w-8 text-red-600" />
          <h2 className="mt-3 text-base font-bold text-[#141517]">Connection Error</h2>
          <p className="mt-1 text-xs text-[#6E6C65]">{loadError || 'Unable to load CRM database.'}</p>
          <button
            type="button"
            onClick={loadData}
            className="mt-4 rounded-full bg-[#141517] px-5 py-2 text-xs font-semibold text-white hover:bg-black"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const allNavItems = [...GENERAL_NAV, ...TOOLS_NAV];

  return (
    <div className="flex min-h-screen bg-[#141517] text-[#141517]">
      {/* Obsidian Left Navigation Rail */}
      <aside className="hidden w-56 shrink-0 flex-col justify-between px-4 py-6 text-white lg:flex">
        <div className="space-y-7">
          {/* Brand Wordmark */}
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F1B4DF] text-xs font-extrabold text-[#141517]">
                sg
              </div>
              <span className="text-lg font-bold tracking-tight text-white">syncgaze</span>
            </div>
          </div>

          {/* General Section */}
          <div>
            <p className="mb-2.5 px-3 text-[11px] font-medium text-neutral-500">General</p>
            <nav className="space-y-1">
              {GENERAL_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveNav(item.id)}
                    className={`flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#222428] text-white'
                        : 'text-neutral-400 hover:bg-[#1C1E22] hover:text-neutral-200'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`h-4 w-4 ${active ? 'text-[#F1B4DF]' : 'text-neutral-500'}`} />
                      {item.label}
                    </span>
                    {item.id === 'finder' && (state.prospects?.length || 0) > 0 && (
                      <span className="rounded-full bg-[#2B2D32] px-2 py-0.5 text-[10px] font-semibold text-neutral-300">
                        {state.prospects.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Tools Section */}
          <div>
            <p className="mb-2.5 px-3 text-[11px] font-medium text-neutral-500">Tools</p>
            <nav className="space-y-1">
              {TOOLS_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveNav(item.id)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#222428] text-white'
                        : 'text-neutral-400 hover:bg-[#1C1E22] hover:text-neutral-200'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-[#F1B4DF]' : 'text-neutral-500'}`} />
                    {item.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setTeamModalOpen(true)}
                className="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-sm font-medium text-neutral-400 transition-colors hover:bg-[#1C1E22] hover:text-neutral-200"
              >
                <span className="flex items-center gap-3">
                  <Users className="h-4 w-4 text-neutral-500" />
                  Team & Setup
                </span>
                <span className="text-[11px] text-neutral-500">
                  {state.setters.length}/{state.closers.length}
                </span>
              </button>
            </nav>
          </div>
        </div>

        {/* Bottom Goal Meter */}
        <div className="rounded-2xl bg-[#1E2024] p-3.5 text-xs">
          <div className="flex items-center justify-between text-neutral-400">
            <span>Monthly goal</span>
            <span className="font-semibold text-[#AEC574]">
              {formatPct(financial.goalCompletionPct)}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-800">
            <div
              className="h-full rounded-full bg-[#AEC574]"
              style={{
                width: `${Math.min(100, Math.max(4, financial.goalCompletionPct ?? 0))}%`,
              }}
            />
          </div>
          <p className="mt-2 tabular-nums text-[11px] font-medium text-neutral-300">
            {formatMoney(financial.revenueAchieved)} of {formatMoney(financial.revenueGoal)}
          </p>
        </div>
      </aside>

      {/* Main Warm Linen Workspace Sheet */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#F6F4EE] lg:my-2.5 lg:mr-2.5 lg:rounded-[28px] lg:overflow-hidden">
        {/* Top Command Search & Utility Bar */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 bg-[#F6F4EE]/95 px-4 pt-4 pb-3 backdrop-blur-sm sm:px-7 sm:pt-5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#141517] text-white lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Pill Search Bar with Scope Chips */}
            <div className="relative flex w-full max-w-2xl items-center rounded-full bg-[#ECE9E0] p-1.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F1B4DF] text-[#141517]">
                <Search className="h-4 w-4" />
              </div>
              <input
                type="text"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search leads, companies, emails..."
                className="min-w-0 flex-1 bg-transparent px-3 text-sm text-[#141517] placeholder:text-[#7B7870] focus:outline-none"
              />
              {globalQuery && (
                <button
                  type="button"
                  onClick={() => setGlobalQuery('')}
                  className="mr-1 rounded-full p-1 text-[#7B7870] hover:text-[#141517]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}

              <div className="hidden items-center gap-1 pr-1 sm:flex">
                <span className="mr-1 text-xs text-[#7B7870]">In:</span>
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'pipeline', label: 'Pipeline' },
                    { id: 'prospects', label: 'Prospects' },
                  ] as const
                ).map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSearchScope(sc.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      searchScope === sc.id
                        ? 'bg-[#141517] text-white'
                        : 'bg-[#F6F4EE] text-[#4C4A44] hover:bg-white'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>

              {/* Instant Search Results Dropdown */}
              {searchFocused &&
                globalQuery.trim().length > 0 &&
                (searchMatches.leads.length > 0 || searchMatches.prospects.length > 0) && (
                  <div className="absolute top-full right-0 left-0 z-50 mt-2 overflow-hidden rounded-2xl bg-white p-2 shadow-xl ring-1 ring-black/5">
                    {searchMatches.leads.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onMouseDown={() => {
                          setLeadModal({ open: true, lead: l });
                          setGlobalQuery('');
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs hover:bg-[#F6F4EE]"
                      >
                        <div>
                          <span className="font-semibold text-[#141517]">{l.lead_name}</span>
                          <span className="ml-2 text-[#6E6C65]">{l.company}</span>
                        </div>
                        <span className="rounded-full bg-[#ECE9E0] px-2.5 py-0.5 text-[11px] font-medium text-[#141517]">
                          {l.pipeline_status}
                        </span>
                      </button>
                    ))}
                    {searchMatches.prospects.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onMouseDown={() => {
                          setActiveNav('finder');
                          setGlobalQuery('');
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs hover:bg-[#F6F4EE]"
                      >
                        <div>
                          <span className="font-semibold text-[#141517]">{p.company_name}</span>
                          <span className="ml-2 text-[#6E6C65]">{p.domain}</span>
                        </div>
                        <span className="rounded-full bg-[#F2CE5B] px-2.5 py-0.5 text-[11px] font-semibold text-[#141517]">
                          Fit {p.fit_score}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
            </div>
          </div>

          {/* Right Utility Circles + Quick Add */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTeamModalOpen(true)}
              title="Team & Settings"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#141517] text-white transition-transform hover:scale-105"
            >
              <Users className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('dashboard')}
              title={`${leaks.length} Revenue Leaks`}
              className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#141517] text-white transition-transform hover:scale-105"
            >
              <Bell className="h-4 w-4" />
              {leaks.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F1B4DF] px-1 text-[10px] font-bold text-[#141517]">
                  {leaks.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLeadModal({ open: true, lead: null, initialStage: 'New' })}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#141517] px-4 text-xs font-semibold text-white transition-transform hover:scale-[1.02] hover:bg-black"
            >
              <Plus className="h-4 w-4 text-[#F2CE5B]" />
              <span className="hidden sm:inline">Add lead</span>
            </button>
          </div>
        </header>

        {/* Active View Content */}
        <main className="flex-1 overflow-x-hidden px-4 pt-2 pb-24 sm:px-7 lg:pb-7">
          {activeNav === 'dashboard' && (
            <DashboardView
              state={state}
              allEnrichedLeads={enrichedLeads}
              onOpenLead={(lead) => setLeadModal({ open: true, lead })}
              onOpenNewLead={() => setLeadModal({ open: true, lead: null, initialStage: 'New' })}
              onOpenKanban={() => setActiveNav('kanban')}
              onOpenFinder={() => setActiveNav('finder')}
              onQuickTouch={handleQuickTouch}
              onSaveDailyActivity={async (payload) => {
                const res = await api.saveDailyActivity(payload);
                setState(res.state);
                showToast('Daily activity saved.');
              }}
              onDeleteDailyActivity={async (id) => {
                const res = await api.deleteDailyActivity(id);
                setState(res.state);
                showToast('Activity removed.');
              }}
              onSaveGoal={async (monthKey, targetRevenue) => {
                const res = await api.saveRevenueGoal(monthKey, targetRevenue);
                setState(res.state);
                showToast('Monthly goal updated.');
              }}
            />
          )}

          {activeNav === 'finder' && (
            <LeadFinderView
              prospects={state.prospects || []}
              leads={state.leads}
              setters={state.setters}
              closers={state.closers}
              onRunProspecting={async (payload) => {
                const res = await api.runProspecting(payload);
                setState(res.state);
                showToast(`Profiled ${res.qualifiedCount} prospects in ${res.city}.`);
                return res;
              }}
              onProfileUrl={async (payload) => {
                const res = await api.profileSingleUrl(payload);
                setState(res.state);
                showToast('Website profiled.');
              }}
              onPushProspect={async (id, payload) => {
                const res = await api.pushProspect(id, payload);
                setState(res.state);
                showToast(`Added ${res.lead.lead_name} to pipeline.`);
              }}
              onPushBatch={async (payload) => {
                const res = await api.pushProspectsBatch(payload);
                setState(res.state);
                showToast(`Added ${res.pushed} leads to pipeline.`);
                return res;
              }}
              onDeleteProspect={async (id) => {
                const res = await api.deleteProspect(id);
                setState(res.state);
              }}
              onOpenLead={(lead) => setLeadModal({ open: true, lead })}
              onOpenKanban={() => setActiveNav('kanban')}
            />
          )}

          {activeNav === 'kanban' && (
            <KanbanView
              leads={enrichedLeads}
              setters={state.setters}
              closers={state.closers}
              onOpenNewLead={(stage) =>
                setLeadModal({ open: true, lead: null, initialStage: stage || 'New' })
              }
              onOpenLead={(lead) => setLeadModal({ open: true, lead })}
              onMoveStage={handleMoveStage}
              onQuickTouch={handleQuickTouch}
            />
          )}

          {activeNav === 'log' && (
            <LeadLogView
              leads={enrichedLeads}
              setters={state.setters}
              closers={state.closers}
              onOpenLead={(lead) => setLeadModal({ open: true, lead })}
              onOpenNewLead={() => setLeadModal({ open: true, lead: null, initialStage: 'New' })}
            />
          )}

          {activeNav === 'projections' && (
            <ProjectionView
              state={state}
              allEnrichedLeads={enrichedLeads}
              onSaveForecastSettings={async (settings: Partial<ForecastSettings>) => {
                const res = await api.saveForecastSettings(settings);
                setState(res.state);
                showToast('Forecast settings saved.');
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed right-0 bottom-0 left-0 z-30 flex border-t border-[#E0DDD4] bg-[#F6F4EE]/95 backdrop-blur-sm lg:hidden">
        {allNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(item.id)}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${
                active ? 'text-[#141517]' : 'text-[#7B7870]'
              }`}
            >
              <div
                className={`rounded-full px-3 py-0.5 ${
                  active ? 'bg-[#F1B4DF] text-[#141517]' : ''
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 flex-col justify-between bg-[#141517] p-5 text-white">
            <div>
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F1B4DF] text-xs font-extrabold text-[#141517]">
                    sg
                  </div>
                  <span className="text-base font-bold">syncgaze</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-full p-1.5 text-neutral-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-1">
                {allNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveNav(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium ${
                        active ? 'bg-[#222428] text-white' : 'text-neutral-400'
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${active ? 'text-[#F1B4DF]' : ''}`} />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setTeamModalOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-2xl bg-[#222428] px-4 py-3 text-xs font-semibold text-white"
            >
              <Users className="h-4 w-4 text-[#F1B4DF]" />
              Team & Setup
            </button>
          </div>
        </div>
      )}

      {/* Lead Create / Edit Modal */}
      {leadModal.open && (
        <LeadModal
          lead={leadModal.lead}
          allLeads={state.leads}
          setters={state.setters}
          closers={state.closers}
          payments={state.paymentRecords}
          initialStage={leadModal.initialStage}
          onClose={() => setLeadModal({ open: false, lead: null })}
          onSave={handleSaveLead}
          onDelete={handleDeleteLead}
          onAddPayment={async (leadId, payload) => {
            const res = await api.addPayment(leadId, payload);
            setState(res.state);
            showToast('Payment recorded.');
          }}
          onDeletePayment={async (paymentId) => {
            const res = await api.deletePayment(paymentId);
            setState(res.state);
            showToast('Payment removed.');
          }}
          onOpenExistingLead={(existingLead) =>
            setLeadModal({ open: true, lead: existingLead })
          }
        />
      )}

      {/* Loss Reason Interception Modal */}
      {pendingLossMove && (
        <LossReasonModal
          leadName={pendingLossMove.lead.lead_name}
          company={pendingLossMove.lead.company}
          initialReason={pendingLossMove.lead.loss_reason}
          onCancel={() => setPendingLossMove(null)}
          onConfirm={handleConfirmLoss}
        />
      )}

      {/* Team Modal */}
      {teamModalOpen && (
        <TeamModal
          setters={state.setters}
          closers={state.closers}
          onClose={() => setTeamModalOpen(false)}
          onAddSetter={async (payload) => {
            const res = await api.createSetter(payload);
            setState(res.state);
          }}
          onUpdateSetter={async (id, payload) => {
            const res = await api.updateSetter(id, payload);
            setState(res.state);
          }}
          onAddCloser={async (payload) => {
            const res = await api.createCloser(payload);
            setState(res.state);
          }}
          onUpdateCloser={async (id, payload) => {
            const res = await api.updateCloser(id, payload);
            setState(res.state);
          }}
          onClearAllData={async () => {
            const res = await api.resetDemo();
            setState(res.state);
            showToast('Workspace cleared.');
          }}
        />
      )}

      {/* Floating Toast */}
      {toast && (
        <div className="fixed right-5 bottom-16 z-50 rounded-full bg-[#141517] px-5 py-2.5 text-xs font-semibold text-white shadow-lg lg:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
