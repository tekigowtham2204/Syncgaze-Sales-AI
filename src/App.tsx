import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  BarChart3,
  Compass,
  Kanban,
  Menu,
  Plus,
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

type NavSection = 'kanban' | 'log' | 'dashboard' | 'projections' | 'finder';

const NAV_ITEMS: Array<{ id: NavSection; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'finder', label: 'Lead Finder', shortLabel: 'Finder', icon: Compass },
  { id: 'kanban', label: 'Kanban Pipeline', shortLabel: 'Pipeline', icon: Kanban },
  { id: 'log', label: 'Lead Log', shortLabel: 'Leads', icon: Table2 },
  { id: 'dashboard', label: 'Sales Visibility', shortLabel: 'Dashboard', icon: BarChart3 },
  { id: 'projections', label: 'Revenue Projections', shortLabel: 'Forecast', icon: TrendingUp },
];

export default function App() {
  const [state, setState] = useState<CrmState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeNav, setActiveNav] = useState<NavSection>('kanban');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  const handleSaveLead = async (payload: Partial<Lead>, existingId?: string) => {
    if (existingId) {
      const res = await api.updateLead(existingId, payload);
      setState(res.state);
      showToast('Lead updated across CRM.');
    } else {
      const res = await api.createLead(payload);
      setState(res.state);
      showToast('New lead added to database.');
    }
  };

  const handleDeleteLead = async (id: string) => {
    const res = await api.deleteLead(id);
    setState(res.state);
    showToast('Lead deleted.');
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
    showToast(`Marked ${lead.lead_name} Lost (${reason}).`);
  };

  const handleQuickTouch = async (lead: EnrichedLead) => {
    const res = await api.updateLead(lead.id, {
      last_touch_date: todayDateKey(),
    });
    setState(res.state);
    showToast(`Logged touch today for ${lead.lead_name}.`);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9]">
        <div className="rounded-xl border border-slate-200 bg-white px-8 py-6 text-center shadow-sm">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-3 border-blue-600 border-t-transparent" />
          <p className="mt-3 text-sm font-semibold text-slate-700">Loading SyncGaze Revenue OS...</p>
        </div>
      </div>
    );
  }

  if (loadError || !state || !financial || !expectedProjection) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] p-4">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <AlertOctagon className="mx-auto h-8 w-8 text-red-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900">CRM Connection Error</h2>
          <p className="mt-1 text-xs text-slate-600">{loadError || 'Database failed to initialize.'}</p>
          <button
            type="button"
            onClick={loadData}
            className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeNav)!;

  return (
    <div className="flex min-h-screen bg-[#F4F6F9] text-slate-900">
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col justify-between bg-[#0B1220] text-slate-200 lg:flex">
        <div>
          <div className="border-b border-slate-800/80 px-5 py-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 font-display text-sm font-extrabold text-white shadow-sm">
                SG
              </div>
              <div>
                <h1 className="font-display text-sm font-bold tracking-tight text-white">
                  SyncGaze OS
                </h1>
                <p className="text-[11px] text-slate-400">Sales & Revenue CRM</p>
              </div>
            </div>
          </div>

          <nav className="space-y-1 p-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveNav(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-[#162033] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.id === 'dashboard' && leaks.length > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        active ? 'bg-white text-red-600' : 'bg-red-600 text-white'
                      }`}
                    >
                      {leaks.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-slate-800/80 p-4">
          <div className="rounded-xl bg-[#162033] p-3 text-xs">
            <div className="flex items-center justify-between text-slate-400">
              <span>Goal Progress</span>
              <span className="font-mono font-bold text-emerald-400">
                {formatPct(financial.goalCompletionPct)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${Math.min(100, Math.max(0, financial.goalCompletionPct ?? 0))}%` }}
              />
            </div>
            <p className="mt-1.5 font-mono text-[11px] text-slate-300">
              {formatMoney(financial.revenueAchieved)} / {formatMoney(financial.revenueGoal)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setTeamModalOpen(true)}
            className="flex w-full items-center justify-between rounded-xl border border-slate-700/80 bg-[#111A2E] px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#162033]"
          >
            <span className="flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-400" />
              Team & Settings
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {state.setters.length}S / {state.closers.length}C
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Telemetry Bar */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg">
                {activeNavMeta.label}
              </h2>
              <p className="hidden text-xs text-slate-500 sm:block">
                {state.leads.length} active pipeline leads · {state.prospects?.length || 0} discovered prospects
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs xl:flex">
              <div>
                <span className="text-slate-500">Net Cash: </span>
                <span className="font-mono font-bold text-emerald-700">
                  {formatMoney(financial.netRevenue)}
                </span>
              </div>
              <div className="h-3.5 w-px bg-slate-300" />
              <div>
                <span className="text-slate-500">Proj. EOM: </span>
                <span className="font-mono font-bold text-blue-700">
                  {formatMoney(expectedProjection.projectedMonthEndRevenue)}
                </span>
              </div>
            </div>

            {leaks.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveNav('dashboard')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
              >
                <AlertOctagon className="h-3.5 w-3.5" />
                <span>{leaks.length} Leaks</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setTeamModalOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              title="Team & Settings"
            >
              <Users className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setLeadModal({ open: true, lead: null, initialStage: 'New' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add Lead</span>
              <span className="sm:hidden">Add</span>
            </button>
          </div>
        </header>

        {/* Active View Area */}
        <main className="flex-1 overflow-x-hidden p-4 pb-20 sm:p-6 lg:pb-6">
          {activeNav === 'finder' && (
            <LeadFinderView
              prospects={state.prospects || []}
              leads={state.leads}
              setters={state.setters}
              closers={state.closers}
              onRunProspecting={async (payload) => {
                const res = await api.runProspecting(payload);
                setState(res.state);
                showToast(`Profiled ${res.qualifiedCount} qualified prospects in ${res.city}.`);
                return res;
              }}
              onProfileUrl={async (payload) => {
                const res = await api.profileSingleUrl(payload);
                setState(res.state);
                showToast('Website profiled and enriched.');
              }}
              onPushProspect={async (id, payload) => {
                const res = await api.pushProspect(id, payload);
                setState(res.state);
                showToast(`Added ${res.lead.lead_name} to Kanban New column.`);
              }}
              onPushBatch={async (payload) => {
                const res = await api.pushProspectsBatch(payload);
                setState(res.state);
                showToast(`Pushed ${res.pushed} leads to Kanban.`);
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

          {activeNav === 'dashboard' && (
            <DashboardView
              state={state}
              allEnrichedLeads={enrichedLeads}
              onOpenLead={(lead) => setLeadModal({ open: true, lead })}
              onSaveDailyActivity={async (payload) => {
                const res = await api.saveDailyActivity(payload);
                setState(res.state);
                showToast('Daily activity saved.');
              }}
              onDeleteDailyActivity={async (id) => {
                const res = await api.deleteDailyActivity(id);
                setState(res.state);
                showToast('Activity entry deleted.');
              }}
              onSaveGoal={async (monthKey, targetRevenue) => {
                const res = await api.saveRevenueGoal(monthKey, targetRevenue);
                setState(res.state);
                showToast('Monthly revenue goal updated.');
              }}
            />
          )}

          {activeNav === 'projections' && (
            <ProjectionView
              state={state}
              allEnrichedLeads={enrichedLeads}
              onSaveForecastSettings={async (settings: Partial<ForecastSettings>) => {
                const res = await api.saveForecastSettings(settings);
                setState(res.state);
                showToast('Forecast assumptions updated.');
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed right-0 bottom-0 left-0 z-30 flex border-t border-slate-200 bg-white lg:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(item.id)}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${
                active ? 'text-blue-600' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Out Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 flex-col justify-between bg-[#0B1220] p-4 text-white">
            <div>
              <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="font-display text-sm font-bold">SyncGaze Revenue OS</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-1">
                {NAV_ITEMS.map((item) => {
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
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                        active ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-[#162033]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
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
              className="flex w-full items-center gap-2 rounded-xl border border-slate-700 bg-[#162033] px-3.5 py-2.5 text-xs font-semibold text-white"
            >
              <Users className="h-4 w-4 text-blue-400" />
              Team Roster & Reset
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
            showToast('Payment logged.');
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

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed right-5 bottom-16 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg lg:bottom-5">
          {toast}
        </div>
      )}
    </div>
  );
}
