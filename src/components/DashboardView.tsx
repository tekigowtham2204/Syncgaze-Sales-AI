import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpDown,
  Award,
  Check,
  Clock,
  DollarSign,
  Edit2,
  ExternalLink,
  Filter,
  Flame,
  PhoneCall,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  CrmState,
  DashboardFilters,
  LEAD_SOURCES,
  Lead,
  LOSS_REASONS,
} from '../types/crm';
import {
  computeCloserMetrics,
  computeFinancialMetrics,
  computeFollowUpMetrics,
  computeProjections,
  computeSetterMetrics,
  currentMonthKey,
  detectRevenueLeaks,
  EnrichedLead,
  filterActivity,
  filterLeads,
  formatDays,
  formatMinutes,
  formatMoney,
  formatPct,
  todayDateKey,
} from '../lib/calculations';

interface DashboardViewProps {
  state: CrmState;
  allEnrichedLeads: EnrichedLead[];
  onOpenLead: (lead: Lead) => void;
  onSaveDailyActivity: (payload: {
    setter_id: string;
    activity_date: string;
    dials_dms_sent: number;
    conversations_started: number;
    meetings_booked: number;
    notes?: string;
  }) => Promise<void>;
  onDeleteDailyActivity: (id: string) => Promise<void>;
  onSaveGoal: (monthKey: string, targetRevenue: number) => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  allEnrichedLeads,
  onOpenLead,
  onSaveDailyActivity,
  onDeleteDailyActivity,
  onSaveGoal,
}) => {
  const [filters, setFilters] = useState<DashboardFilters>({
    setterId: 'all',
    closerId: 'all',
    leadSource: 'all',
    dateFrom: '',
    dateTo: '',
  });
  const [repFocusMode, setRepFocusMode] = useState<'team' | 'setter' | 'closer'>('team');

  // Editable Monthly Goal
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  // Daily Activity Input Form
  const [actSetterId, setActSetterId] = useState(state.setters[0]?.id || '');
  const [actDate, setActDate] = useState(todayDateKey());
  const [actDials, setActDials] = useState('');
  const [actConvos, setActConvos] = useState('');
  const [actBooked, setActBooked] = useState('');
  const [actNotes, setActNotes] = useState('');
  const [actSaving, setActSaving] = useState(false);
  const [actMsg, setActMsg] = useState('');

  // Table Sorting
  const [setterSortKey, setSetterSortKey] = useState<'activityMeetingsBooked' | 'showUpRatePct' | 'dialsDms'>('activityMeetingsBooked');
  const [setterSortDir, setSetterSortDir] = useState<'asc' | 'desc'>('desc');
  const [closerSortKey, setCloserSortKey] = useState<'revenueGenerated' | 'closeRatePct' | 'totalSales'>('revenueGenerated');
  const [closerSortDir, setCloserSortDir] = useState<'asc' | 'desc'>('desc');

  // Follow-up drilldown drawer
  const [followUpDrawer, setFollowUpDrawer] = useState<{
    title: string;
    leads: EnrichedLead[];
  } | null>(null);

  const filteredLeads = useMemo(() => filterLeads(allEnrichedLeads, filters), [allEnrichedLeads, filters]);
  const filteredActivity = useMemo(
    () => filterActivity(state.dailyActivity, filters),
    [state.dailyActivity, filters]
  );

  const leaks = useMemo(() => detectRevenueLeaks(filteredLeads), [filteredLeads]);
  const setterMetrics = useMemo(
    () => computeSetterMetrics(state.setters, filteredLeads, filteredActivity),
    [state.setters, filteredLeads, filteredActivity]
  );
  const closerMetrics = useMemo(
    () => computeCloserMetrics(state.closers, filteredLeads),
    [state.closers, filteredLeads]
  );
  const followUp = useMemo(
    () => computeFollowUpMetrics(state.closers, filteredLeads),
    [state.closers, filteredLeads]
  );
  const financial = useMemo(
    () => computeFinancialMetrics(state, filteredLeads),
    [state, filteredLeads]
  );
  const projection = useMemo(
    () => computeProjections(state, allEnrichedLeads, state.forecastSettings),
    [state, allEnrichedLeads]
  );
  const expectedProjection = projection.scenarios.find((s) => s.key === 'expected')!;

  const sortedSetterRows = useMemo(() => {
    return [...setterMetrics.rows].sort((a, b) => {
      const av = a[setterSortKey] ?? -1;
      const bv = b[setterSortKey] ?? -1;
      return setterSortDir === 'asc' ? av - bv : bv - av;
    });
  }, [setterMetrics.rows, setterSortKey, setterSortDir]);

  const sortedCloserRows = useMemo(() => {
    return [...closerMetrics.rows].sort((a, b) => {
      const av = a[closerSortKey] ?? -1;
      const bv = b[closerSortKey] ?? -1;
      return closerSortDir === 'asc' ? av - bv : bv - av;
    });
  }, [closerMetrics.rows, closerSortKey, closerSortDir]);

  // Monthly Revenue Trend Chart Data
  const revenueTrendData = useMemo(() => {
    const byDate = new Map<string, { date: string; cash: number; booked: number }>();
    for (const l of filteredLeads) {
      const d = (l.date_paid_in_full || l.deposit_date || l.date_created).slice(0, 10);
      if (!byDate.has(d)) byDate.set(d, { date: d, cash: 0, booked: 0 });
      const entry = byDate.get(d)!;
      entry.cash += l.netCash;
      if (l.pipeline_status === 'Won') entry.booked += l.total_deal_value;
    }
    const sorted = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    let cumCash = 0;
    let cumBooked = 0;
    return sorted.map((item) => {
      cumCash += item.cash;
      cumBooked += item.booked;
      return {
        date: item.date.slice(5),
        dailyCash: item.cash,
        cumCash,
        cumBooked,
      };
    });
  }, [filteredLeads]);

  // Closer Chart Data
  const closerChartData = useMemo(
    () =>
      closerMetrics.rows.map((r) => ({
        name: r.closerName.split(' ')[0],
        Revenue: r.revenueGenerated,
        Cash: r.netRevenue,
        CloseRate: r.closeRatePct !== null ? Number(r.closeRatePct.toFixed(1)) : 0,
      })),
    [closerMetrics.rows]
  );

  // Loss Reason Chart Data
  const lossReasonData = useMemo(
    () =>
      LOSS_REASONS.map((reason) => ({
        reason,
        count: closerMetrics.totals.lossBreakdown[reason] || 0,
      })),
    [closerMetrics.totals.lossBreakdown]
  );

  const handleSaveGoal = async () => {
    const val = Number(goalInput);
    if (!Number.isFinite(val) || val < 0) return;
    setSavingGoal(true);
    try {
      await onSaveGoal(currentMonthKey(), val);
      setEditingGoal(false);
    } finally {
      setSavingGoal(false);
    }
  };

  const handleActivitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actSetterId || !actDate) return;
    setActSaving(true);
    setActMsg('');
    try {
      await onSaveDailyActivity({
        setter_id: actSetterId,
        activity_date: actDate,
        dials_dms_sent: parseInt(actDials, 10) || 0,
        conversations_started: parseInt(actConvos, 10) || 0,
        meetings_booked: parseInt(actBooked, 10) || 0,
        notes: actNotes.trim(),
      });
      setActDials('');
      setActConvos('');
      setActBooked('');
      setActNotes('');
      setActMsg('Daily activity saved.');
    } finally {
      setActSaving(false);
    }
  };

  const goalPct = financial.goalCompletionPct ?? 0;

  return (
    <div className="space-y-6 pb-8">
      {/* Executive Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-blue-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Dashboard Scope
            </span>
            <div className="ml-2 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setRepFocusMode('team');
                  setFilters((f) => ({ ...f, setterId: 'all', closerId: 'all' }));
                }}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  repFocusMode === 'team' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Entire Team
              </button>
              <button
                type="button"
                onClick={() => setRepFocusMode('setter')}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  repFocusMode === 'setter' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Individual Setter
              </button>
              <button
                type="button"
                onClick={() => setRepFocusMode('closer')}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  repFocusMode === 'closer' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Individual Closer
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setRepFocusMode('team');
              setFilters({ setterId: 'all', closerId: 'all', leadSource: 'all', dateFrom: '', dateTo: '' });
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
          </button>
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={filters.setterId}
            onChange={(e) => setFilters((f) => ({ ...f, setterId: e.target.value }))}
            aria-label="Filter dashboard by setter"
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              repFocusMode === 'setter' ? 'border-blue-400 bg-blue-50/40' : 'border-slate-200 bg-white'
            }`}
          >
            <option value="all">All Setters</option>
            {state.setters.map((s) => (
              <option key={s.id} value={s.id}>
                Setter: {s.name}
              </option>
            ))}
          </select>

          <select
            value={filters.closerId}
            onChange={(e) => setFilters((f) => ({ ...f, closerId: e.target.value }))}
            aria-label="Filter dashboard by closer"
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              repFocusMode === 'closer' ? 'border-blue-400 bg-blue-50/40' : 'border-slate-200 bg-white'
            }`}
          >
            <option value="all">All Closers</option>
            {state.closers.map((c) => (
              <option key={c.id} value={c.id}>
                Closer: {c.name}
              </option>
            ))}
          </select>

          <select
            value={filters.leadSource}
            onChange={(e) => setFilters((f) => ({ ...f, leadSource: e.target.value }))}
            aria-label="Filter dashboard by source"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
          >
            <option value="all">All Lead Sources</option>
            {LEAD_SOURCES.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
            aria-label="Date range start"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
          />
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
            aria-label="Date range end"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* SECTION D: FINANCIAL PERFORMANCE & REVENUE GOAL TRACKING */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <DollarSign className="h-5 w-5 text-emerald-600" /> Financial Performance & Monthly Goal
          </h2>
          <span className="text-xs text-slate-500">
            Auto-calculated from {filteredLeads.length} filtered leads
          </span>
        </div>

        {/* Revenue Goal Banner */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-blue-600" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Monthly Revenue Goal ({currentMonthKey()})
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-3">
                <span className="font-mono text-3xl font-extrabold text-slate-900">
                  {formatMoney(financial.revenueAchieved)}
                </span>
                <span className="text-sm text-slate-500">
                  achieved of{' '}
                  {editingGoal ? (
                    <span className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={goalInput}
                        onChange={(e) => setGoalInput(e.target.value)}
                        className="w-32 rounded-lg border border-blue-400 px-2 py-1 font-mono text-sm font-bold text-slate-900 focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        disabled={savingGoal}
                        onClick={handleSaveGoal}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingGoal(false)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setGoalInput(String(financial.revenueGoal));
                        setEditingGoal(true);
                      }}
                      className="inline-flex items-center gap-1 font-mono font-bold text-slate-800 underline decoration-dashed underline-offset-4 hover:text-blue-600"
                      title="Click to edit monthly goal"
                    >
                      {formatMoney(financial.revenueGoal)}
                      <Edit2 className="h-3 w-3" />
                    </button>
                  )}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500">Goal Completion</p>
                <p className="font-mono text-lg font-bold text-emerald-700">
                  {formatPct(financial.goalCompletionPct)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500">Remaining</p>
                <p className="font-mono text-lg font-bold text-slate-900">
                  {formatMoney(financial.remainingToGoal)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500">Projected EOM</p>
                <p className="font-mono text-lg font-bold text-blue-700">
                  {formatMoney(expectedProjection.projectedMonthEndRevenue)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500">Proj. Completion</p>
                <p className="font-mono text-lg font-bold text-blue-700">
                  {formatPct(expectedProjection.projectedGoalCompletionPct)}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4">
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, goalPct))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Financial KPI Grid */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          {[
            { label: 'Net Revenue', value: formatMoney(financial.netRevenue), tone: 'text-emerald-700' },
            { label: 'Cash Collected', value: formatMoney(financial.cashCollected), tone: 'text-slate-900' },
            { label: 'Revenue Generated (Won)', value: formatMoney(financial.revenueGenerated), tone: 'text-slate-900' },
            { label: 'Total Booked Deal Value', value: formatMoney(financial.totalBookedDealValue), tone: 'text-slate-900' },
            { label: 'Total Deposits', value: formatMoney(financial.totalDeposits), tone: 'text-amber-700' },
            { label: 'Outstanding Balances', value: formatMoney(financial.outstandingBalances), tone: 'text-amber-700' },
            { label: 'Refunds / Clawbacks', value: formatMoney(financial.refundsClawbacks), tone: 'text-red-600' },
            { label: 'Total Sales (Won)', value: String(financial.totalSales), tone: 'text-slate-900' },
            { label: 'Deposit → Paid Full %', value: formatPct(financial.depositConversionPct), tone: 'text-blue-700' },
            { label: 'Avg Days to Collect', value: formatDays(financial.avgDaysToCollect), tone: 'text-slate-900' },
            { label: 'Total Commissions', value: formatMoney(financial.totalCommissionsEarned), tone: 'text-emerald-700' },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{kpi.label}</p>
              <p className={`mt-1 font-mono text-xl font-bold ${kpi.tone}`}>{kpi.value}</p>
            </div>
          ))}
        </div>

        {/* Trend Chart + Commissions per Rep */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <TrendingUp className="h-4 w-4 text-emerald-600" /> Cumulative Cash Collected vs Booked Value
              </h3>
              <span className="text-xs text-slate-400">Cash basis vs contracted Won deals</span>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(val: number) => formatMoney(val)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="cumBooked"
                    name="Booked Won Value"
                    stroke="#2563eb"
                    fill="#2563eb"
                    fillOpacity={0.12}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="cumCash"
                    name="Net Cash Collected"
                    stroke="#059669"
                    fill="#059669"
                    fillOpacity={0.2}
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Award className="h-4 w-4 text-emerald-600" /> Commissions Earned Per Rep
            </h3>
            <div className="space-y-2.5">
              {financial.commissionsPerRep.map((rep) => (
                <div
                  key={rep.closerId}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900">{rep.closerName}</p>
                    <p className="text-[11px] text-slate-500">
                      Net cash base: {formatMoney(rep.netCash)}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-emerald-700">
                    {formatMoney(rep.earnings)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: AUTOMATIC REVENUE LEAK DETECTION */}
      <section className="rounded-xl border border-red-200 bg-white p-5 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-100 text-red-600">
              <AlertOctagon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Automatic Revenue Leaks ({leaks.length})
              </h2>
              <p className="text-xs text-slate-500">
                Real-time detection across booking lag, aging follow-ups, unpaid deposits, and missing data. Click any alert to fix.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-red-50 px-3 py-1 font-mono text-xs font-bold text-red-700">
            {formatMoney(leaks.reduce((s, x) => s + x.atRiskValue, 0))} flagged deal value
          </span>
        </div>

        {leaks.length === 0 ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-6 text-center text-sm font-medium text-emerald-800">
            Zero revenue leaks detected across the filtered pipeline.
          </div>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {leaks.map((leak) => {
              const leadObj = allEnrichedLeads.find((l) => l.id === leak.leadId);
              return (
                <button
                  key={leak.id}
                  type="button"
                  onClick={() => leadObj && onOpenLead(leadObj)}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all hover:shadow-md ${
                    leak.severity === 'critical'
                      ? 'border-red-300 bg-red-50/75 hover:border-red-400'
                      : 'border-amber-200 bg-amber-50/60 hover:border-amber-300'
                  }`}
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        leak.severity === 'critical'
                          ? 'bg-red-600 text-white'
                          : 'bg-amber-500 text-white'
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {leak.category}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </div>
                  <div className="mt-2">
                    <p className="text-sm font-bold text-slate-900">
                      {leak.leadName}{' '}
                      {leak.company && <span className="font-normal text-slate-600">· {leak.company}</span>}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-red-800">{leak.detail}</p>
                  </div>
                  <div className="mt-2 flex w-full items-center justify-between text-[11px] text-slate-500">
                    <span>{leak.ownerSummary}</span>
                    {leak.atRiskValue > 0 && (
                      <span className="font-mono font-semibold text-slate-800">
                        {formatMoney(leak.atRiskValue)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION C: FOLLOW-UP MANAGEMENT PANEL */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Clock className="h-5 w-5 text-amber-600" /> Follow-Up Management
            </h2>
            <p className="text-xs text-slate-500">
              Click any metric card or closer row to inspect the matching lead list.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() =>
              setFollowUpDrawer({
                title: 'All Follow-Up Ongoing Deals',
                leads: filteredLeads.filter((l) => l.pipeline_status === 'Follow-Up Ongoing'),
              })
            }
            className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40"
          >
            <p className="text-[11px] font-semibold uppercase text-slate-500">Total Follow-Up Ongoing</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900">{followUp.totalOngoingDeals}</p>
          </button>

          <button
            type="button"
            onClick={() =>
              setFollowUpDrawer({
                title: 'Follow-Ups Due (Not Touched Today)',
                leads: filteredLeads.filter(
                  (l) =>
                    l.pipeline_status === 'Follow-Up Ongoing' &&
                    (!l.last_touch_date || l.last_touch_date.slice(0, 10) < todayDateKey())
                ),
              })
            }
            className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-left transition-colors hover:border-amber-400"
          >
            <p className="text-[11px] font-semibold uppercase text-amber-800">Follow-Ups Due</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-900">{followUp.followUpsDueCount}</p>
          </button>

          <button
            type="button"
            onClick={() =>
              setFollowUpDrawer({
                title: 'Deals Untouched 7+ Days (Red Alert)',
                leads: followUp.overdueDeals,
              })
            }
            className="rounded-xl border border-red-300 bg-red-50 p-4 text-left transition-colors hover:border-red-500"
          >
            <p className="text-[11px] font-semibold uppercase text-red-700">Untouched 7+ Days</p>
            <p className="mt-1 font-mono text-2xl font-bold text-red-700">{followUp.untouched7PlusCount}</p>
          </button>

          <button
            type="button"
            onClick={() =>
              setFollowUpDrawer({
                title: 'Follow-Up Deal Value at Risk (7+ Days)',
                leads: followUp.overdueDeals,
              })
            }
            className="rounded-xl border border-red-200 bg-red-50/50 p-4 text-left transition-colors hover:border-red-400"
          >
            <p className="text-[11px] font-semibold uppercase text-red-700">Deal Value at Risk</p>
            <p className="mt-1 font-mono text-2xl font-bold text-red-700">
              {formatMoney(followUp.valueAtRisk)}
            </p>
          </button>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              Follow-Up Deals by Closer
            </h3>
            <div className="space-y-2">
              {followUp.byCloser.map((row) => (
                <button
                  key={row.closerId}
                  type="button"
                  onClick={() =>
                    setFollowUpDrawer({
                      title: `Follow-Up Deals — ${row.closerName}`,
                      leads: filteredLeads.filter(
                        (l) =>
                          l.pipeline_status === 'Follow-Up Ongoing' &&
                          (row.closerId === 'unassigned' ? !l.closer_id : l.closer_id === row.closerId)
                      ),
                    })
                  }
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left text-xs hover:bg-slate-50"
                >
                  <span className="font-semibold text-slate-900">{row.closerName}</span>
                  <div className="flex items-center gap-3 font-mono">
                    <span className="text-slate-700">{row.count} deals</span>
                    {row.agingCount > 0 && (
                      <span className="rounded bg-red-100 px-2 py-0.5 font-bold text-red-700">
                        {row.agingCount} aging
                      </span>
                    )}
                    <span className="font-semibold text-slate-900">{formatMoney(row.value)}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-red-600">
              Overdue Follow-Up Deals (7+ Days)
            </h3>
            {followUp.overdueDeals.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                No overdue Follow-Up Ongoing deals.
              </p>
            ) : (
              <div className="space-y-2">
                {followUp.overdueDeals.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => onOpenLead(l)}
                    className="flex w-full items-center justify-between rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-left text-xs hover:bg-red-100/70"
                  >
                    <div>
                      <p className="font-bold text-red-950">
                        {l.lead_name} · {l.company}
                      </p>
                      <p className="text-[11px] text-red-700">
                        Closer: {l.closerName} · Last touch: {l.daysSinceLastTouch ?? '?'} days ago
                      </p>
                    </div>
                    <span className="font-mono font-bold text-red-800">
                      {formatMoney(l.total_deal_value)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION A: SETTER PERFORMANCE & DAILY ACTIVITY LOGGING */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <PhoneCall className="h-5 w-5 text-blue-600" /> Setter Performance & Daily Activity
            </h2>
            <p className="text-xs text-slate-500">
              Daily activity is logged per setter and date, retained historically, and combined with CRM lead efficiency.
            </p>
          </div>
        </div>

        {/* Daily Activity Input Form */}
        <form
          onSubmit={handleActivitySubmit}
          className="rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Log Daily Setter Activity
            </h3>
            {actMsg && <span className="text-xs font-semibold text-emerald-700">{actMsg}</span>}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <select
              value={actSetterId}
              onChange={(e) => setActSetterId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
            >
              {state.setters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={actDate}
              onChange={(e) => setActDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
            <input
              type="number"
              min="0"
              placeholder="Dials / DMs Sent"
              value={actDials}
              onChange={(e) => setActDials(e.target.value)}
              required
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs"
            />
            <input
              type="number"
              min="0"
              placeholder="Conversations"
              value={actConvos}
              onChange={(e) => setActConvos(e.target.value)}
              required
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs"
            />
            <input
              type="number"
              min="0"
              placeholder="Meetings Booked"
              value={actBooked}
              onChange={(e) => setActBooked(e.target.value)}
              required
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs"
            />
            <button
              type="submit"
              disabled={actSaving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> Save Activity
            </button>
          </div>
          <input
            type="text"
            placeholder="Optional daily note (e.g. outbound campaign focus, follow-up block)"
            value={actNotes}
            onChange={(e) => setActNotes(e.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
          />
        </form>

        {/* Setter Performance Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-max w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-100 text-slate-700">
              <tr>
                <th className="px-3 py-2.5 font-bold">Setter</th>
                <th
                  onClick={() => {
                    setSetterSortKey('dialsDms');
                    setSetterSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                  }}
                  className="cursor-pointer px-3 py-2.5 text-right font-bold"
                >
                  <span className="inline-flex items-center gap-1">
                    Dials/DMs <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th className="px-3 py-2.5 text-right font-bold">Convos</th>
                <th
                  onClick={() => {
                    setSetterSortKey('activityMeetingsBooked');
                    setSetterSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                  }}
                  className="cursor-pointer px-3 py-2.5 text-right font-bold"
                >
                  <span className="inline-flex items-center gap-1">
                    Booked <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th className="px-3 py-2.5 text-right font-bold">Conv→Booked %</th>
                <th className="px-3 py-2.5 text-right font-bold">Avg Speed</th>
                <th className="px-3 py-2.5 text-right font-bold">Avg Lag</th>
                <th className="px-3 py-2.5 text-right font-bold">Scheduled</th>
                <th className="px-3 py-2.5 text-right font-bold">Taken</th>
                <th className="px-3 py-2.5 text-right font-bold">Show-Ups</th>
                <th className="px-3 py-2.5 text-right font-bold">No-Shows</th>
                <th className="px-3 py-2.5 text-right font-bold">Cancels</th>
                <th className="px-3 py-2.5 text-right font-bold">Declines</th>
                <th className="px-3 py-2.5 text-right font-bold">DQ</th>
                <th
                  onClick={() => {
                    setSetterSortKey('showUpRatePct');
                    setSetterSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                  }}
                  className="cursor-pointer px-3 py-2.5 text-right font-bold"
                >
                  <span className="inline-flex items-center gap-1">
                    Show Rate % <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th className="px-3 py-2.5 text-right font-bold">DQ Rate %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {sortedSetterRows.map((r) => (
                <tr key={r.setterId} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-sans font-semibold text-slate-900">{r.setterName}</td>
                  <td className="px-3 py-2.5 text-right">{r.dialsDms}</td>
                  <td className="px-3 py-2.5 text-right">{r.conversations}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-blue-700">{r.activityMeetingsBooked}</td>
                  <td className="px-3 py-2.5 text-right">{formatPct(r.convoToBookedPct)}</td>
                  <td className="px-3 py-2.5 text-right">{formatMinutes(r.avgSpeedToLeadMin)}</td>
                  <td className="px-3 py-2.5 text-right">{formatDays(r.avgBookingLagDays)}</td>
                  <td className="px-3 py-2.5 text-right">{r.callsScheduled}</td>
                  <td className="px-3 py-2.5 text-right">{r.callsTaken}</td>
                  <td className="px-3 py-2.5 text-right text-emerald-700">{r.showUps}</td>
                  <td className="px-3 py-2.5 text-right text-red-600">{r.noShows}</td>
                  <td className="px-3 py-2.5 text-right text-amber-700">{r.cancels}</td>
                  <td className="px-3 py-2.5 text-right text-amber-700">{r.declines}</td>
                  <td className="px-3 py-2.5 text-right text-red-600">{r.dqMeetings}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-700">
                    {formatPct(r.showUpRatePct)}
                  </td>
                  <td className="px-3 py-2.5 text-right">{formatPct(r.dqRatePct)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                <td className="px-3 py-2.5 font-sans text-slate-900">{setterMetrics.totals.setterName}</td>
                <td className="px-3 py-2.5 text-right">{setterMetrics.totals.dialsDms}</td>
                <td className="px-3 py-2.5 text-right">{setterMetrics.totals.conversations}</td>
                <td className="px-3 py-2.5 text-right text-blue-700">{setterMetrics.totals.activityMeetingsBooked}</td>
                <td className="px-3 py-2.5 text-right">{formatPct(setterMetrics.totals.convoToBookedPct)}</td>
                <td className="px-3 py-2.5 text-right">{formatMinutes(setterMetrics.totals.avgSpeedToLeadMin)}</td>
                <td className="px-3 py-2.5 text-right">{formatDays(setterMetrics.totals.avgBookingLagDays)}</td>
                <td className="px-3 py-2.5 text-right">{setterMetrics.totals.callsScheduled}</td>
                <td className="px-3 py-2.5 text-right">{setterMetrics.totals.callsTaken}</td>
                <td className="px-3 py-2.5 text-right text-emerald-700">{setterMetrics.totals.showUps}</td>
                <td className="px-3 py-2.5 text-right text-red-600">{setterMetrics.totals.noShows}</td>
                <td className="px-3 py-2.5 text-right text-amber-700">{setterMetrics.totals.cancels}</td>
                <td className="px-3 py-2.5 text-right text-amber-700">{setterMetrics.totals.declines}</td>
                <td className="px-3 py-2.5 text-right text-red-600">{setterMetrics.totals.dqMeetings}</td>
                <td className="px-3 py-2.5 text-right text-emerald-700">
                  {formatPct(setterMetrics.totals.showUpRatePct)}
                </td>
                <td className="px-3 py-2.5 text-right">{formatPct(setterMetrics.totals.dqRatePct)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Historical Daily Activity Records */}
        <details className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
          <summary className="cursor-pointer text-xs font-bold text-slate-700">
            Historical Daily Activity Log ({filteredActivity.length} entries)
          </summary>
          <div className="mt-3 max-h-56 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-1.5 pr-3">Date</th>
                  <th className="py-1.5 pr-3">Setter</th>
                  <th className="py-1.5 pr-3 text-right">Dials/DMs</th>
                  <th className="py-1.5 pr-3 text-right">Convos</th>
                  <th className="py-1.5 pr-3 text-right">Booked</th>
                  <th className="py-1.5 pr-3">Notes</th>
                  <th className="py-1.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredActivity.map((a) => {
                  const sName = state.setters.find((s) => s.id === a.setter_id)?.name || 'Unknown';
                  return (
                    <tr key={a.id}>
                      <td className="py-1.5 pr-3 font-mono">{a.activity_date}</td>
                      <td className="py-1.5 pr-3 font-medium">{sName}</td>
                      <td className="py-1.5 pr-3 text-right font-mono">{a.dials_dms_sent}</td>
                      <td className="py-1.5 pr-3 text-right font-mono">{a.conversations_started}</td>
                      <td className="py-1.5 pr-3 text-right font-mono font-semibold">{a.meetings_booked}</td>
                      <td className="py-1.5 pr-3 text-slate-500">{a.notes || '—'}</td>
                      <td className="py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteDailyActivity(a.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      {/* SECTION B: CLOSER PERFORMANCE */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Users className="h-5 w-5 text-emerald-600" /> Closer Performance & Loss Intelligence
            </h2>
            <p className="text-xs text-slate-500">
              Calls taken, offer conversion, 1-call vs follow-up closes, RPC, and loss diagnostics.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-max w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-100 text-slate-700">
              <tr>
                <th className="px-3 py-2.5 font-bold">Closer</th>
                <th className="px-3 py-2.5 text-right font-bold">Calls Taken</th>
                <th className="px-3 py-2.5 text-right font-bold">Offers Made</th>
                <th className="px-3 py-2.5 text-right font-bold">Offer Rate %</th>
                <th
                  onClick={() => {
                    setCloserSortKey('totalSales');
                    setCloserSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                  }}
                  className="cursor-pointer px-3 py-2.5 text-right font-bold"
                >
                  <span className="inline-flex items-center gap-1">
                    Sales <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th
                  onClick={() => {
                    setCloserSortKey('closeRatePct');
                    setCloserSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                  }}
                  className="cursor-pointer px-3 py-2.5 text-right font-bold"
                >
                  <span className="inline-flex items-center gap-1">
                    Close Rate % <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th className="px-3 py-2.5 text-right font-bold">Close on Offers %</th>
                <th className="px-3 py-2.5 text-right font-bold">1-Call</th>
                <th className="px-3 py-2.5 text-right font-bold">Follow-Up</th>
                <th className="px-3 py-2.5 text-right font-bold">Avg Deal</th>
                <th
                  onClick={() => {
                    setCloserSortKey('revenueGenerated');
                    setCloserSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                  }}
                  className="cursor-pointer px-3 py-2.5 text-right font-bold"
                >
                  <span className="inline-flex items-center gap-1">
                    Rev Generated <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th className="px-3 py-2.5 text-right font-bold">RPC</th>
                <th className="px-3 py-2.5 text-right font-bold">Earnings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {sortedCloserRows.map((r) => (
                <tr key={r.closerId} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-sans font-semibold text-slate-900">{r.closerName}</td>
                  <td className="px-3 py-2.5 text-right">{r.callsTaken}</td>
                  <td className="px-3 py-2.5 text-right">{r.offersMade}</td>
                  <td className="px-3 py-2.5 text-right">{formatPct(r.offerRatePct)}</td>
                  <td className="px-3 py-2.5 text-right font-bold">{r.totalSales}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-700">
                    {formatPct(r.closeRatePct)}
                  </td>
                  <td className="px-3 py-2.5 text-right">{formatPct(r.closeRateOnOffersPct)}</td>
                  <td className="px-3 py-2.5 text-right">{r.oneCallSales}</td>
                  <td className="px-3 py-2.5 text-right">{r.followUpSales}</td>
                  <td className="px-3 py-2.5 text-right">{formatMoney(r.avgDealSize)}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-slate-900">
                    {formatMoney(r.revenueGenerated)}
                  </td>
                  <td className="px-3 py-2.5 text-right">{formatMoney(r.rpc)}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-700">
                    {formatMoney(r.commissionsEarned)}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                <td className="px-3 py-2.5 font-sans text-slate-900">{closerMetrics.totals.closerName}</td>
                <td className="px-3 py-2.5 text-right">{closerMetrics.totals.callsTaken}</td>
                <td className="px-3 py-2.5 text-right">{closerMetrics.totals.offersMade}</td>
                <td className="px-3 py-2.5 text-right">{formatPct(closerMetrics.totals.offerRatePct)}</td>
                <td className="px-3 py-2.5 text-right">{closerMetrics.totals.totalSales}</td>
                <td className="px-3 py-2.5 text-right text-emerald-700">
                  {formatPct(closerMetrics.totals.closeRatePct)}
                </td>
                <td className="px-3 py-2.5 text-right">{formatPct(closerMetrics.totals.closeRateOnOffersPct)}</td>
                <td className="px-3 py-2.5 text-right">{closerMetrics.totals.oneCallSales}</td>
                <td className="px-3 py-2.5 text-right">{closerMetrics.totals.followUpSales}</td>
                <td className="px-3 py-2.5 text-right">{formatMoney(closerMetrics.totals.avgDealSize)}</td>
                <td className="px-3 py-2.5 text-right">{formatMoney(closerMetrics.totals.revenueGenerated)}</td>
                <td className="px-3 py-2.5 text-right">{formatMoney(closerMetrics.totals.rpc)}</td>
                <td className="px-3 py-2.5 text-right text-emerald-700">
                  {formatMoney(closerMetrics.totals.commissionsEarned)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Closer Comparison & Loss Reason Charts */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-600">
              Closer Booked Revenue vs Net Cash
            </h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={closerChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(val: number) => formatMoney(val)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Revenue" name="Booked Won Value" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Cash" name="Net Cash Collected" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
              <Flame className="h-3.5 w-3.5 text-red-600" /> Loss Reason Breakdown
            </h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={lossReasonData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis type="category" dataKey="reason" width={110} tick={{ fontSize: 11, fill: '#334155' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Lost Deals" radius={[0, 4, 4, 0]}>
                    {lossReasonData.map((entry, idx) => (
                      <Cell key={entry.reason} fill={idx % 2 === 0 ? '#dc2626' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* Follow-Up Drilldown Modal */}
      {followUpDrawer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">
                {followUpDrawer.title} ({followUpDrawer.leads.length})
              </h3>
              <button
                type="button"
                onClick={() => setFollowUpDrawer(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto p-3">
              {followUpDrawer.leads.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">No leads in this bucket.</p>
              ) : (
                followUpDrawer.leads.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setFollowUpDrawer(null);
                      onOpenLead(l);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-3 text-left text-xs hover:bg-slate-50 ${
                      l.followUpAgingRed ? 'bg-red-50/70' : ''
                    }`}
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {l.lead_name} · {l.company}
                      </p>
                      <p className="text-slate-500">
                        Closer: {l.closerName} · Last touch:{' '}
                        {l.daysSinceLastTouch !== null ? `${l.daysSinceLastTouch}d ago` : 'N/A'}
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <p className="font-bold text-slate-900">{formatMoney(l.total_deal_value)}</p>
                      {l.followUpAgingRed && (
                        <span className="text-[11px] font-bold text-red-600">Aging 7+ days</span>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
