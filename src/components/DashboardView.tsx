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
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  DollarSign,
  Edit2,
  ExternalLink,
  Filter,
  Hand,
  Kanban,
  Mail,
  Phone,
  PhoneCall,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CrmState,
  DashboardFilters,
  LEAD_SOURCES,
  Lead,
  LOSS_REASONS,
  PIPELINE_STAGES,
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
  onOpenNewLead: () => void;
  onOpenKanban: () => void;
  onOpenFinder: () => void;
  onQuickTouch: (lead: EnrichedLead) => Promise<void>;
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

type DashSection = 'overview' | 'financial' | 'setters' | 'closers';

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  allEnrichedLeads,
  onOpenLead,
  onOpenNewLead,
  onOpenKanban,
  onOpenFinder,
  onQuickTouch,
  onSaveDailyActivity,
  onDeleteDailyActivity,
  onSaveGoal,
}) => {
  const [section, setSection] = useState<DashSection>('overview');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<DashboardFilters>({
    setterId: 'all',
    closerId: 'all',
    leadSource: 'all',
    dateFrom: '',
    dateTo: '',
  });

  // Master-detail lead selector in Overview
  const [listMode, setListMode] = useState<'all' | 'leaks' | 'followup'>('all');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(
    allEnrichedLeads[0]?.id || null
  );

  // Calendar state
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayDateKey());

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
  const [setterSortKey, setSetterSortKey] = useState<
    'activityMeetingsBooked' | 'showUpRatePct' | 'dialsDms'
  >('activityMeetingsBooked');
  const [setterSortDir, setSetterSortDir] = useState<'asc' | 'desc'>('desc');
  const [closerSortKey, setCloserSortKey] = useState<
    'revenueGenerated' | 'closeRatePct' | 'totalSales'
  >('revenueGenerated');
  const [closerSortDir, setCloserSortDir] = useState<'asc' | 'desc'>('desc');

  // Follow-up drilldown modal
  const [followUpDrawer, setFollowUpDrawer] = useState<{
    title: string;
    leads: EnrichedLead[];
  } | null>(null);

  const filteredLeads = useMemo(
    () => filterLeads(allEnrichedLeads, filters),
    [allEnrichedLeads, filters]
  );
  const filteredActivity = useMemo(
    () => filterActivity(state.dailyActivity, filters),
    [state.dailyActivity, filters]
  );

  const leaks = useMemo(() => detectRevenueLeaks(filteredLeads), [filteredLeads]);
  const leakLeadIds = useMemo(() => new Set(leaks.map((l) => l.leadId)), [leaks]);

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

  const masterListLeads = useMemo(() => {
    if (listMode === 'leaks') return filteredLeads.filter((l) => leakLeadIds.has(l.id));
    if (listMode === 'followup')
      return filteredLeads.filter((l) => l.pipeline_status === 'Follow-Up Ongoing');
    return filteredLeads;
  }, [filteredLeads, listMode, leakLeadIds]);

  const activeDetailLead = useMemo(() => {
    return (
      masterListLeads.find((l) => l.id === selectedLeadId) ||
      masterListLeads[0] ||
      null
    );
  }, [masterListLeads, selectedLeadId]);

  // Calendar grid generation
  const calendarDays = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday start
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateKey: string }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ day: null, dateKey: '' });
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateKey: key });
    }
    return cells;
  }, [calYear, calMonth]);

  const monthLabel = new Date(calYear, calMonth, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const meetingDateSet = useMemo(() => {
    const s = new Set<string>();
    for (const l of filteredLeads) {
      if (l.meeting_date) s.add(l.meeting_date.slice(0, 10));
    }
    return s;
  }, [filteredLeads]);

  // Right-rail timeline items (scheduled meetings on selectedDate + critical leaks)
  const timelineItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      sub: string;
      tag: string;
      tone: 'pink' | 'yellow' | 'sky' | 'oat';
      lead: EnrichedLead;
    }> = [];

    for (const l of filteredLeads) {
      if (l.meeting_date && l.meeting_date.slice(0, 10) === selectedDate) {
        items.push({
          id: `mtg-${l.id}`,
          title: l.lead_name,
          sub: `${l.company || 'Call'} · ${l.closerName}`,
          tag: l.meeting_status || 'Scheduled',
          tone: 'pink',
          lead: l,
        });
      }
    }

    for (const leak of leaks.slice(0, 4)) {
      const leadObj = filteredLeads.find((x) => x.id === leak.leadId);
      if (leadObj && !items.some((i) => i.lead.id === leadObj.id)) {
        items.push({
          id: leak.id,
          title: leak.leadName,
          sub: leak.detail,
          tag: leak.category,
          tone: leak.severity === 'critical' ? 'yellow' : 'oat',
          lead: leadObj,
        });
      }
    }

    if (items.length === 0) {
      for (const l of filteredLeads.slice(0, 4)) {
        items.push({
          id: `rec-${l.id}`,
          title: l.lead_name,
          sub: `${l.company || 'Lead'} · ${l.pipeline_status}`,
          tag: l.lead_source,
          tone: 'sky',
          lead: l,
        });
      }
    }

    return items.slice(0, 5);
  }, [filteredLeads, leaks, selectedDate]);

  // Pipeline stage bar proportions for Solar Bento Tile
  const stageBars = useMemo(() => {
    const counts = PIPELINE_STAGES.map((st) => ({
      stage: st,
      count: filteredLeads.filter((l) => l.pipeline_status === st).length,
    }));
    const max = Math.max(1, ...counts.map((c) => c.count));
    return counts.map((c) => ({
      ...c,
      pct: Math.max(12, Math.round((c.count / max) * 100)),
    }));
  }, [filteredLeads]);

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
      return { date: item.date.slice(5), cumCash, cumBooked };
    });
  }, [filteredLeads]);

  const closerChartData = useMemo(
    () =>
      closerMetrics.rows.map((r) => ({
        name: r.closerName,
        Revenue: r.revenueGenerated,
        Cash: r.netRevenue,
      })),
    [closerMetrics.rows]
  );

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
      setActMsg('Saved');
    } finally {
      setActSaving(false);
    }
  };

  const healthyDealsCount = Math.max(
    0,
    filteredLeads.length - leaks.length - followUp.untouched7PlusCount
  );

  return (
    <div className="space-y-5 pb-6">
      {/* Sub-Navigation Pills & Filter Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-[#ECE9E0] p-1">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'financial', label: `Revenue & Leaks (${leaks.length})` },
              { id: 'setters', label: 'Setters & Daily Log' },
              { id: 'closers', label: 'Closers & Follow-Ups' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                section === t.id
                  ? 'bg-[#141517] text-white'
                  : 'text-[#5A5851] hover:text-[#141517]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            showFilters ||
            filters.setterId !== 'all' ||
            filters.closerId !== 'all' ||
            filters.leadSource !== 'all' ||
            filters.dateFrom ||
            filters.dateTo
              ? 'bg-[#141517] text-white'
              : 'bg-[#ECE9E0] text-[#141517] hover:bg-[#E2DFD5]'
          }`}
        >
          <Filter className="h-3.5 w-3.5" />
          Filter scope
        </button>
      </div>

      {/* Collapsible Filter Bar */}
      {showFilters && (
        <div className="grid gap-2.5 rounded-2xl bg-[#ECE9E0] p-3.5 sm:grid-cols-2 lg:grid-cols-6">
          <select
            value={filters.setterId}
            onChange={(e) => setFilters((f) => ({ ...f, setterId: e.target.value }))}
            className="rounded-xl bg-white px-3 py-2 text-xs font-medium text-[#141517]"
          >
            <option value="all">All Setters</option>
            {state.setters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={filters.closerId}
            onChange={(e) => setFilters((f) => ({ ...f, closerId: e.target.value }))}
            className="rounded-xl bg-white px-3 py-2 text-xs font-medium text-[#141517]"
          >
            <option value="all">All Closers</option>
            {state.closers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={filters.leadSource}
            onChange={(e) => setFilters((f) => ({ ...f, leadSource: e.target.value }))}
            className="rounded-xl bg-white px-3 py-2 text-xs font-medium text-[#141517]"
          >
            <option value="all">All Sources</option>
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
            className="rounded-xl bg-white px-3 py-2 text-xs"
          />
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
            className="rounded-xl bg-white px-3 py-2 text-xs"
          />

          <button
            type="button"
            onClick={() =>
              setFilters({
                setterId: 'all',
                closerId: 'all',
                leadSource: 'all',
                dateFrom: '',
                dateTo: '',
              })
            }
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#141517] px-3 py-2 text-xs font-semibold text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      )}

      {/* TAB 1: STUDIO OVERVIEW (Inspiration Bento + Master-Detail + Calendar Rail) */}
      {section === 'overview' && (
        <div className="grid gap-6 xl:grid-cols-[1fr_305px]">
          {/* Center Column */}
          <div className="min-w-0 space-y-6">
            {/* Editorial Greeting */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#141517] sm:text-[28px]">
                  {getGreeting()}, SyncGaze
                </h1>
                <p className="mt-1 text-sm text-[#6E6C65]">
                  {filteredLeads.length} leads active in pipeline, {state.prospects?.length || 0} qualified prospects ready, and{' '}
                  <button
                    type="button"
                    onClick={() => setSection('financial')}
                    className="font-semibold text-[#141517] underline decoration-[#F1B4DF] decoration-2 underline-offset-4"
                  >
                    {leaks.length} items needing attention
                  </button>
                  .
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenKanban}
                className="text-xs font-semibold text-[#6E6C65] hover:text-[#141517]"
              >
                Open board →
              </button>
            </div>

            {/* 2x2 Expressive Color-Blocked Bento Grid */}
            <div className="grid gap-4 md:grid-cols-2">
              {/* Bento 1: Solar Amber — Pipeline Volume */}
              <div
                onClick={onOpenKanban}
                className="relative cursor-pointer overflow-hidden rounded-[24px] bg-[#F2CE5B] p-5 transition-transform hover:-translate-y-0.5"
              >
                {/* Subtle geometric cross motif */}
                <div className="pointer-events-none absolute -top-4 -right-4 h-24 w-24 rotate-12 rounded-2xl bg-black/[0.06]" />
                <div className="relative flex items-start justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#141517]">Pipeline leads</p>
                    <div className="mt-2.5 flex flex-wrap gap-5 tabular-nums">
                      <div>
                        <p className="text-xl font-bold text-[#141517]">{filteredLeads.length}</p>
                        <p className="text-[11px] font-medium text-[#141517]/70">Active</p>
                      </div>
                      <div>
                        <p className="text-xl font-bold text-[#141517]">{financial.totalSales}</p>
                        <p className="text-[11px] font-medium text-[#141517]/70">Won</p>
                      </div>
                      <div>
                        <p className="text-xl font-bold text-[#141517]">
                          {state.prospects?.length || 0}
                        </p>
                        <p className="text-[11px] font-medium text-[#141517]/70">Found</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Vertical Pill Stage Bars */}
                <div className="relative mt-5 flex h-16 items-end justify-between gap-2">
                  {stageBars.map((b) => (
                    <div key={b.stage} className="flex flex-1 flex-col items-center gap-1">
                      <div className="flex h-12 w-full items-end justify-center">
                        <div
                          className="w-2.5 rounded-full bg-[#141517]"
                          style={{ height: `${b.pct}%` }}
                          title={`${b.stage}: ${b.count}`}
                        />
                      </div>
                      <span className="truncate text-[9px] font-semibold text-[#141517]/70">
                        {b.stage.split(' ')[0]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bento 2: Orchid Pink — Revenue & Goal Summary */}
              <div
                onClick={() => setSection('financial')}
                className="relative cursor-pointer overflow-hidden rounded-[24px] bg-[#F1B4DF] p-5 transition-transform hover:-translate-y-0.5"
              >
                <div className="pointer-events-none absolute -top-5 -right-3 h-24 w-24 rounded-full bg-black/[0.06]" />
                <div className="relative">
                  <p className="text-sm font-semibold text-[#141517]">Revenue summary</p>
                  <div className="mt-2.5 flex flex-wrap gap-5 tabular-nums">
                    <div>
                      <p className="text-xl font-bold text-[#141517]">
                        {formatMoney(financial.netRevenue, true)}
                      </p>
                      <p className="text-[11px] font-medium text-[#141517]/70">Collected</p>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-[#141517]">
                        {formatMoney(expectedProjection.projectedMonthEndRevenue, true)}
                      </p>
                      <p className="text-[11px] font-medium text-[#141517]/70">Projected</p>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-[#141517]">
                        {formatMoney(financial.revenueGoal, true)}
                      </p>
                      <p className="text-[11px] font-medium text-[#141517]/70">Goal</p>
                    </div>
                  </div>
                </div>

                {/* Smooth Wave Sparkline SVG */}
                <div className="relative mt-4 h-16 w-full">
                  <svg viewBox="0 0 260 56" className="h-full w-full overflow-visible">
                    <path
                      d="M4,42 C32,38 45,22 72,28 C98,34 110,16 138,24 C166,32 184,10 212,14 C232,17 244,24 256,18"
                      fill="none"
                      stroke="#141517"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <line
                      x1="196"
                      y1="14"
                      x2="196"
                      y2="52"
                      stroke="#141517"
                      strokeDasharray="3 3"
                      strokeOpacity="0.45"
                    />
                    <circle cx="196" cy="14" r="4" fill="#141517" />
                  </svg>
                </div>
              </div>

              {/* Bento 3: Sage Olive — Deal Health */}
              <div
                onClick={() => setSection('financial')}
                className="relative cursor-pointer overflow-hidden rounded-[24px] bg-[#AEC574] p-5 transition-transform hover:-translate-y-0.5"
              >
                <div className="pointer-events-none absolute -right-4 -bottom-4 h-24 w-24 rotate-45 rounded-xl bg-black/[0.06]" />
                <p className="text-sm font-semibold text-[#141517]">Pipeline health</p>
                <div className="mt-3 flex flex-wrap gap-6 tabular-nums">
                  <div>
                    <p className="text-xl font-bold text-[#141517]">{healthyDealsCount}</p>
                    <p className="text-[11px] font-medium text-[#141517]/70">On track</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold text-[#141517]">{followUp.followUpsDueCount}</p>
                    <p className="text-[11px] font-medium text-[#141517]/70">Due today</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold text-[#141517]">{leaks.length}</p>
                    <p className="text-[11px] font-medium text-[#141517]/70">Leaks</p>
                  </div>
                </div>
              </div>

              {/* Bento 4: Periwinkle Sky — Setter & Closer Calls */}
              <div
                onClick={() => setSection('setters')}
                className="relative cursor-pointer overflow-hidden rounded-[24px] bg-[#B4CBEF] p-5 transition-transform hover:-translate-y-0.5"
              >
                <div className="pointer-events-none absolute -top-3 -right-3 h-20 w-20 rounded-2xl rotate-12 bg-black/[0.06]" />
                <p className="text-sm font-semibold text-[#141517]">Outreach & calls</p>
                <div className="mt-3 flex flex-wrap gap-6 tabular-nums">
                  <div>
                    <p className="text-xl font-bold text-[#141517]">
                      {setterMetrics.totals.dialsDms}
                    </p>
                    <p className="text-[11px] font-medium text-[#141517]/70">Dials / DMs</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold text-[#141517]">
                      {setterMetrics.totals.callsTaken}
                    </p>
                    <p className="text-[11px] font-medium text-[#141517]/70">Calls taken</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold text-[#141517]">
                      {formatPct(setterMetrics.totals.showUpRatePct)}
                    </p>
                    <p className="text-[11px] font-medium text-[#141517]/70">Show rate</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Master-Detail Lead & Contact Inspector (Matches Inspiration Bottom Split) */}
            <div className="grid gap-5 lg:grid-cols-2">
              {/* Left: Active Lead Pill List */}
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#141517]">Active leads</h2>
                  <div className="inline-flex rounded-full bg-[#ECE9E0] p-0.5 text-[11px] font-semibold">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'leaks', label: 'Leaks' },
                        { id: 'followup', label: 'Follow-up' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setListMode(m.id)}
                        className={`rounded-full px-3 py-1 transition-colors ${
                          listMode === m.id
                            ? 'bg-[#141517] text-white'
                            : 'text-[#6E6C65] hover:text-[#141517]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
                  {masterListLeads.length === 0 ? (
                    <div className="rounded-3xl bg-[#ECE9E0] p-6 text-center text-xs text-[#6E6C65]">
                      No leads in this view yet.{' '}
                      <button
                        type="button"
                        onClick={onOpenFinder}
                        className="font-semibold text-[#141517] underline"
                      >
                        Find prospects
                      </button>
                    </div>
                  ) : (
                    masterListLeads.slice(0, 12).map((l, idx) => {
                      const isSelected = activeDetailLead?.id === l.id;
                      const iconBg =
                        idx % 3 === 0
                          ? 'bg-[#F1B4DF]'
                          : idx % 3 === 1
                            ? 'bg-[#B4CBEF]'
                            : 'bg-[#AEC574]';

                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => setSelectedLeadId(l.id)}
                          className={`flex w-full items-center justify-between rounded-full p-2 pr-3.5 text-left transition-colors ${
                            isSelected
                              ? 'bg-[#F1B4DF]'
                              : 'bg-[#ECE9E0] hover:bg-[#E4E0D5]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-[#141517] ${
                                isSelected ? 'bg-white' : iconBg
                              }`}
                            >
                              {l.lead_name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#141517]">
                                {l.lead_name}
                              </p>
                              <p className="truncate text-xs text-[#5E5C55]">
                                {l.company || l.lead_source}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
                              l.followUpAgingRed
                                ? 'bg-red-600 text-white'
                                : isSelected
                                  ? 'bg-[#141517] text-white'
                                  : 'bg-[#F6F4EE] text-[#141517]'
                            }`}
                          >
                            {l.pipeline_status}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right: Selected Lead / Contact Detail Card */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-[#141517]">Lead details</h2>
                  {activeDetailLead && (
                    <button
                      type="button"
                      onClick={() => onOpenLead(activeDetailLead)}
                      className="text-xs font-semibold text-[#6E6C65] hover:text-[#141517]"
                    >
                      Edit record →
                    </button>
                  )}
                </div>

                {!activeDetailLead ? (
                  <div className="flex h-[260px] items-center justify-center rounded-[24px] bg-[#ECE9E0] p-6 text-center text-xs text-[#6E6C65]">
                    Select a lead from the list to inspect contact details, signals, and financials.
                  </div>
                ) : (
                  <div className="rounded-[24px] bg-[#F1B4DF] p-5 text-[#141517]">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold">{activeDetailLead.lead_name}</h3>
                        <p className="text-xs text-[#141517]/75">
                          {activeDetailLead.company || 'No company'} · {activeDetailLead.lead_source}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#F6F4EE] px-3 py-1 font-mono text-[11px] font-semibold text-[#141517]">
                        {formatMoney(activeDetailLead.total_deal_value)}
                      </span>
                    </div>

                    {/* Attribute Chips */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold">
                        {activeDetailLead.pipeline_status}
                      </span>
                      <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold">
                        Setter: {activeDetailLead.setterName}
                      </span>
                      <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold">
                        Closer: {activeDetailLead.closerName}
                      </span>
                      {activeDetailLead.meeting_status && (
                        <span className="rounded-full bg-[#141517] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          {activeDetailLead.meeting_status}
                        </span>
                      )}
                    </div>

                    {/* Contact + Notes */}
                    <dl className="mt-4 space-y-2 text-xs">
                      <div className="flex items-start gap-3">
                        <dt className="w-24 shrink-0 font-medium text-[#141517]/70">Email</dt>
                        <dd className="flex items-center gap-1.5 font-mono font-semibold">
                          <Mail className="h-3.5 w-3.5" />
                          {activeDetailLead.email || '—'}
                        </dd>
                      </div>
                      <div className="flex items-start gap-3">
                        <dt className="w-24 shrink-0 font-medium text-[#141517]/70">Phone</dt>
                        <dd className="flex items-center gap-1.5 font-mono font-semibold">
                          <Phone className="h-3.5 w-3.5" />
                          {activeDetailLead.phone || '—'}
                        </dd>
                      </div>
                      <div className="flex items-start gap-3">
                        <dt className="w-24 shrink-0 font-medium text-[#141517]/70">Cash / Earn</dt>
                        <dd className="font-mono font-semibold">
                          {formatMoney(activeDetailLead.cash_collected)} collected ·{' '}
                          {formatMoney(activeDetailLead.earnings)} commission
                        </dd>
                      </div>
                      <div className="flex items-start gap-3">
                        <dt className="w-24 shrink-0 font-medium text-[#141517]/70">Notes</dt>
                        <dd className="line-clamp-3 text-[#141517]/85">
                          {activeDetailLead.follow_up_notes || 'No follow-up notes yet.'}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onQuickTouch(activeDetailLead)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141517] hover:bg-[#F6F4EE]"
                      >
                        <Hand className="h-3.5 w-3.5" />
                        Touch today
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenLead(activeDetailLead)}
                        className="rounded-full bg-[#141517] px-4 py-1.5 text-xs font-semibold text-white hover:bg-black"
                      >
                        Open full card
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Rail: Interactive Month Calendar + Today's Action Timeline */}
          <aside className="space-y-5 rounded-[24px] bg-[#ECE9E0]/65 p-4">
            {/* Calendar Header */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalMonth(11);
                      setCalYear((y) => y - 1);
                    } else {
                      setCalMonth((m) => m - 1);
                    }
                  }}
                  className="rounded-full p-1 text-[#5A5851] hover:bg-[#E2DFD5]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="rounded-full bg-[#F1B4DF] px-4 py-1 text-xs font-bold text-[#141517]">
                  {monthLabel}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalMonth(0);
                      setCalYear((y) => y + 1);
                    } else {
                      setCalMonth((m) => m + 1);
                    }
                  }}
                  className="rounded-full p-1 text-[#5A5851] hover:bg-[#E2DFD5]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#7B7870]">
                {['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
                {calendarDays.map((cell, idx) => {
                  if (!cell.day) return <div key={`empty-${idx}`} />;
                  const isSelected = cell.dateKey === selectedDate;
                  const hasMeeting = meetingDateSet.has(cell.dateKey);
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => setSelectedDate(cell.dateKey)}
                      className={`relative mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium transition-colors ${
                        isSelected
                          ? 'bg-[#F1B4DF] font-bold text-[#141517]'
                          : 'text-[#141517] hover:bg-[#E2DFD5]'
                      }`}
                    >
                      {cell.day}
                      {hasMeeting && !isSelected && (
                        <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#141517]" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenNewLead}
                  className="flex-1 rounded-full bg-[#141517] py-2.5 text-xs font-semibold text-white hover:bg-black"
                >
                  Add new lead
                </button>
                <button
                  type="button"
                  onClick={onOpenFinder}
                  title="Lead Finder"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#141517] hover:bg-[#F2CE5B]"
                >
                  <Compass className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenKanban}
                  title="Kanban Board"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#141517] hover:bg-[#B4CBEF]"
                >
                  <Kanban className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Action Timeline */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <p className="text-base font-bold text-[#141517]">
                    {selectedDate === todayDateKey() ? 'Today' : selectedDate}
                  </p>
                  <p className="text-[11px] text-[#6E6C65]">Meetings & priority actions</p>
                </div>
                <CalendarIcon className="h-4 w-4 text-[#6E6C65]" />
              </div>

              <div className="space-y-2.5">
                {timelineItems.map((item) => {
                  const bg =
                    item.tone === 'yellow'
                      ? 'bg-[#F2CE5B]'
                      : item.tone === 'pink'
                        ? 'bg-[#F1B4DF]'
                        : item.tone === 'sky'
                          ? 'bg-[#B4CBEF]'
                          : 'bg-white';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenLead(item.lead)}
                      className={`flex w-full items-start gap-2.5 rounded-2xl p-3 text-left transition-transform hover:scale-[1.01] ${bg}`}
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#141517]">
                        <Clock className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#141517]">{item.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-[#141517]/75">
                          {item.sub}
                        </p>
                        <span className="mt-1 inline-block rounded-full bg-black/10 px-2 py-0.5 text-[10px] font-semibold">
                          {item.tag}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onOpenKanban}
                className="mt-4 w-full rounded-full bg-[#141517] py-2.5 text-xs font-semibold text-white hover:bg-black"
              >
                View all in pipeline
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: REVENUE & AUTOMATIC LEAKS */}
      {section === 'financial' && (
        <div className="space-y-5">
          {/* Monthly Goal Banner */}
          <div className="rounded-[24px] bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#6E6C65]">
                  <Target className="h-4 w-4 text-[#141517]" />
                  Monthly revenue goal ({currentMonthKey()})
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-3">
                  <span className="tabular-nums text-3xl font-extrabold text-[#141517]">
                    {formatMoney(financial.revenueAchieved)}
                  </span>
                  <span className="text-sm text-[#6E6C65]">
                    of{' '}
                    {editingGoal ? (
                      <span className="inline-flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0"
                          step="1000"
                          value={goalInput}
                          onChange={(e) => setGoalInput(e.target.value)}
                          className="w-32 rounded-xl border border-[#141517] px-2.5 py-1 font-mono text-sm font-bold text-[#141517]"
                          autoFocus
                        />
                        <button
                          type="button"
                          disabled={savingGoal}
                          onClick={handleSaveGoal}
                          className="rounded-full bg-[#141517] p-1.5 text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingGoal(false)}
                          className="rounded-full bg-[#ECE9E0] p-1.5 text-[#141517]"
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
                        className="inline-flex items-center gap-1 font-semibold text-[#141517] underline decoration-[#F1B4DF] decoration-2 underline-offset-4"
                      >
                        {formatMoney(financial.revenueGoal)}
                        <Edit2 className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-5 sm:grid-cols-4 tabular-nums">
                <div>
                  <p className="text-xs text-[#6E6C65]">Completion</p>
                  <p className="text-lg font-bold text-[#15803D]">
                    {formatPct(financial.goalCompletionPct)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6E6C65]">Remaining</p>
                  <p className="text-lg font-bold text-[#141517]">
                    {formatMoney(financial.remainingToGoal)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6E6C65]">Projected EOM</p>
                  <p className="text-lg font-bold text-[#141517]">
                    {formatMoney(expectedProjection.projectedMonthEndRevenue)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6E6C65]">Proj. Goal %</p>
                  <p className="text-lg font-bold text-[#141517]">
                    {formatPct(expectedProjection.projectedGoalCompletionPct)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#ECE9E0]">
              <div
                className="h-full rounded-full bg-[#AEC574] transition-all"
                style={{
                  width: `${Math.min(100, Math.max(0, financial.goalCompletionPct ?? 0))}%`,
                }}
              />
            </div>
          </div>

          {/* Financial KPI Tiles */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
            {[
              { label: 'Net revenue', value: formatMoney(financial.netRevenue), bg: 'bg-[#AEC574]' },
              { label: 'Cash collected', value: formatMoney(financial.cashCollected), bg: 'bg-white' },
              { label: 'Won deal value', value: formatMoney(financial.revenueGenerated), bg: 'bg-white' },
              { label: 'Booked value', value: formatMoney(financial.totalBookedDealValue), bg: 'bg-white' },
              { label: 'Total deposits', value: formatMoney(financial.totalDeposits), bg: 'bg-[#F2CE5B]' },
              { label: 'Outstanding', value: formatMoney(financial.outstandingBalances), bg: 'bg-white' },
              { label: 'Refunds', value: formatMoney(financial.refundsClawbacks), bg: 'bg-white' },
              { label: 'Total sales', value: String(financial.totalSales), bg: 'bg-white' },
              { label: 'Deposit → Full %', value: formatPct(financial.depositConversionPct), bg: 'bg-[#B4CBEF]' },
              { label: 'Avg days to collect', value: formatDays(financial.avgDaysToCollect), bg: 'bg-white' },
              { label: 'Commissions', value: formatMoney(financial.totalCommissionsEarned), bg: 'bg-[#F1B4DF]' },
            ].map((kpi) => (
              <div key={kpi.label} className={`rounded-2xl p-4 ${kpi.bg}`}>
                <p className="text-xs font-medium text-[#141517]/70">{kpi.label}</p>
                <p className="mt-1 tabular-nums text-xl font-bold text-[#141517]">{kpi.value}</p>
              </div>
            ))}
          </div>

          {/* Trend Chart + Commissions */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-[24px] bg-white p-5 lg:col-span-2">
              <h3 className="mb-3 text-sm font-bold text-[#141517]">
                Cumulative cash collected vs. booked deals
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenueTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#6E6C65' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#6E6C65' }}
                      tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip formatter={(val: number) => formatMoney(val)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area
                      type="monotone"
                      dataKey="cumBooked"
                      name="Booked Won Value"
                      stroke="#141517"
                      fill="#B4CBEF"
                      fillOpacity={0.35}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumCash"
                      name="Net Cash Collected"
                      stroke="#15803D"
                      fill="#AEC574"
                      fillOpacity={0.45}
                      strokeWidth={2.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-[24px] bg-white p-5">
              <h3 className="mb-3 text-sm font-bold text-[#141517]">Commissions per closer</h3>
              <div className="space-y-2.5">
                {financial.commissionsPerRep.map((rep) => (
                  <div
                    key={rep.closerId}
                    className="flex items-center justify-between rounded-2xl bg-[#F6F4EE] px-4 py-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#141517]">{rep.closerName}</p>
                      <p className="text-[11px] text-[#6E6C65]">
                        Net cash: {formatMoney(rep.netCash)}
                      </p>
                    </div>
                    <span className="tabular-nums text-sm font-bold text-[#15803D]">
                      {formatMoney(rep.earnings)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Automatic Revenue Leak Detection Panel */}
          <div className="rounded-[24px] bg-white p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-red-100 text-red-600">
                  <AlertOctagon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#141517]">
                    Automatic revenue leaks ({leaks.length})
                  </h3>
                  <p className="text-xs text-[#6E6C65]">
                    Click any alert to open and fix the affected lead immediately.
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-red-50 px-3.5 py-1 tabular-nums text-xs font-bold text-red-700">
                {formatMoney(leaks.reduce((s, x) => s + x.atRiskValue, 0))} flagged
              </span>
            </div>

            {leaks.length === 0 ? (
              <div className="rounded-2xl bg-[#AEC574]/30 px-4 py-6 text-center text-sm font-semibold text-[#141517]">
                Zero revenue leaks detected across your pipeline.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {leaks.map((leak) => {
                  const leadObj = allEnrichedLeads.find((l) => l.id === leak.leadId);
                  return (
                    <button
                      key={leak.id}
                      type="button"
                      onClick={() => leadObj && onOpenLead(leadObj)}
                      className={`flex flex-col justify-between rounded-2xl p-4 text-left transition-transform hover:-translate-y-0.5 ${
                        leak.severity === 'critical'
                          ? 'bg-red-50 ring-1 ring-red-200'
                          : 'bg-[#F2CE5B]/35 ring-1 ring-[#F2CE5B]'
                      }`}
                    >
                      <div className="flex w-full items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            leak.severity === 'critical'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#141517] text-white'
                          }`}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          {leak.category}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 text-[#6E6C65]" />
                      </div>
                      <div className="mt-2.5">
                        <p className="text-sm font-bold text-[#141517]">
                          {leak.leadName}{' '}
                          {leak.company && (
                            <span className="font-normal text-[#6E6C65]">· {leak.company}</span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-red-700">{leak.detail}</p>
                      </div>
                      <div className="mt-2.5 flex w-full items-center justify-between text-[11px] text-[#6E6C65]">
                        <span>{leak.ownerSummary}</span>
                        {leak.atRiskValue > 0 && (
                          <span className="tabular-nums font-bold text-[#141517]">
                            {formatMoney(leak.atRiskValue)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SETTERS & DAILY ACTIVITY */}
      {section === 'setters' && (
        <div className="space-y-5">
          {/* Daily Activity Logger */}
          <form onSubmit={handleActivitySubmit} className="rounded-[24px] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-[#141517]">
                  <PhoneCall className="h-4 w-4 text-[#141517]" /> Log daily setter activity
                </h3>
                <p className="text-xs text-[#6E6C65]">
                  Historical daily dials, conversations, and bookings retained per setter.
                </p>
              </div>
              {actMsg && (
                <span className="rounded-full bg-[#AEC574] px-3 py-1 text-xs font-bold text-[#141517]">
                  {actMsg}
                </span>
              )}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
              <select
                value={actSetterId}
                onChange={(e) => setActSetterId(e.target.value)}
                className="rounded-xl bg-[#F6F4EE] px-3 py-2 text-xs font-medium"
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
                className="rounded-xl bg-[#F6F4EE] px-3 py-2 text-xs"
              />
              <input
                type="number"
                min="0"
                placeholder="Dials / DMs sent"
                value={actDials}
                onChange={(e) => setActDials(e.target.value)}
                required
                className="rounded-xl bg-[#F6F4EE] px-3 py-2 font-mono text-xs"
              />
              <input
                type="number"
                min="0"
                placeholder="Conversations"
                value={actConvos}
                onChange={(e) => setActConvos(e.target.value)}
                required
                className="rounded-xl bg-[#F6F4EE] px-3 py-2 font-mono text-xs"
              />
              <input
                type="number"
                min="0"
                placeholder="Meetings booked"
                value={actBooked}
                onChange={(e) => setActBooked(e.target.value)}
                required
                className="rounded-xl bg-[#F6F4EE] px-3 py-2 font-mono text-xs"
              />
              <button
                type="submit"
                disabled={actSaving}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#141517] px-4 py-2 text-xs font-semibold text-white hover:bg-black disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5 text-[#F2CE5B]" /> Save activity
              </button>
            </div>
            <input
              type="text"
              placeholder="Optional daily note..."
              value={actNotes}
              onChange={(e) => setActNotes(e.target.value)}
              className="mt-2.5 w-full rounded-xl bg-[#F6F4EE] px-3 py-2 text-xs"
            />
          </form>

          {/* Setter Performance Table */}
          <div className="overflow-hidden rounded-[24px] bg-white p-5">
            <h3 className="mb-3 text-base font-bold text-[#141517]">Setter performance</h3>
            <div className="overflow-x-auto">
              <table className="min-w-max w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#ECE9E0] text-[#6E6C65]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Setter</th>
                    <th
                      onClick={() => {
                        setSetterSortKey('dialsDms');
                        setSetterSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                      }}
                      className="cursor-pointer px-3 py-2.5 text-right font-semibold"
                    >
                      <span className="inline-flex items-center gap-1">
                        Dials/DMs <ArrowUpDown className="h-3 w-3" />
                      </span>
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">Convos</th>
                    <th
                      onClick={() => {
                        setSetterSortKey('activityMeetingsBooked');
                        setSetterSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                      }}
                      className="cursor-pointer px-3 py-2.5 text-right font-semibold"
                    >
                      <span className="inline-flex items-center gap-1">
                        Booked <ArrowUpDown className="h-3 w-3" />
                      </span>
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">Conv→Booked %</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Avg speed</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Avg lag</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Scheduled</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Taken</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Shows</th>
                    <th className="px-3 py-2.5 text-right font-semibold">No-shows</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Cancels</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Declines</th>
                    <th className="px-3 py-2.5 text-right font-semibold">DQ</th>
                    <th
                      onClick={() => {
                        setSetterSortKey('showUpRatePct');
                        setSetterSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                      }}
                      className="cursor-pointer px-3 py-2.5 text-right font-semibold"
                    >
                      <span className="inline-flex items-center gap-1">
                        Show % <ArrowUpDown className="h-3 w-3" />
                      </span>
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">DQ %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F6F4EE] tabular-nums">
                  {sortedSetterRows.map((r) => (
                    <tr key={r.setterId} className="hover:bg-[#F6F4EE]/60">
                      <td className="px-3 py-2.5 font-semibold text-[#141517]">{r.setterName}</td>
                      <td className="px-3 py-2.5 text-right">{r.dialsDms}</td>
                      <td className="px-3 py-2.5 text-right">{r.conversations}</td>
                      <td className="px-3 py-2.5 text-right font-bold">{r.activityMeetingsBooked}</td>
                      <td className="px-3 py-2.5 text-right">{formatPct(r.convoToBookedPct)}</td>
                      <td className="px-3 py-2.5 text-right">{formatMinutes(r.avgSpeedToLeadMin)}</td>
                      <td className="px-3 py-2.5 text-right">{formatDays(r.avgBookingLagDays)}</td>
                      <td className="px-3 py-2.5 text-right">{r.callsScheduled}</td>
                      <td className="px-3 py-2.5 text-right">{r.callsTaken}</td>
                      <td className="px-3 py-2.5 text-right text-[#15803D]">{r.showUps}</td>
                      <td className="px-3 py-2.5 text-right text-red-600">{r.noShows}</td>
                      <td className="px-3 py-2.5 text-right text-amber-700">{r.cancels}</td>
                      <td className="px-3 py-2.5 text-right text-amber-700">{r.declines}</td>
                      <td className="px-3 py-2.5 text-right text-red-600">{r.dqMeetings}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#15803D]">
                        {formatPct(r.showUpRatePct)}
                      </td>
                      <td className="px-3 py-2.5 text-right">{formatPct(r.dqRatePct)}</td>
                    </tr>
                  ))}
                  <tr className="bg-[#ECE9E0]/60 font-bold">
                    <td className="px-3 py-2.5">{setterMetrics.totals.setterName}</td>
                    <td className="px-3 py-2.5 text-right">{setterMetrics.totals.dialsDms}</td>
                    <td className="px-3 py-2.5 text-right">{setterMetrics.totals.conversations}</td>
                    <td className="px-3 py-2.5 text-right">
                      {setterMetrics.totals.activityMeetingsBooked}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatPct(setterMetrics.totals.convoToBookedPct)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatMinutes(setterMetrics.totals.avgSpeedToLeadMin)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatDays(setterMetrics.totals.avgBookingLagDays)}
                    </td>
                    <td className="px-3 py-2.5 text-right">{setterMetrics.totals.callsScheduled}</td>
                    <td className="px-3 py-2.5 text-right">{setterMetrics.totals.callsTaken}</td>
                    <td className="px-3 py-2.5 text-right">{setterMetrics.totals.showUps}</td>
                    <td className="px-3 py-2.5 text-right">{setterMetrics.totals.noShows}</td>
                    <td className="px-3 py-2.5 text-right">{setterMetrics.totals.cancels}</td>
                    <td className="px-3 py-2.5 text-right">{setterMetrics.totals.declines}</td>
                    <td className="px-3 py-2.5 text-right">{setterMetrics.totals.dqMeetings}</td>
                    <td className="px-3 py-2.5 text-right">
                      {formatPct(setterMetrics.totals.showUpRatePct)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatPct(setterMetrics.totals.dqRatePct)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {filteredActivity.length > 0 && (
              <details className="mt-4 rounded-2xl bg-[#F6F4EE] p-3.5">
                <summary className="cursor-pointer text-xs font-bold text-[#141517]">
                  Historical daily activity entries ({filteredActivity.length})
                </summary>
                <div className="mt-3 max-h-52 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E0DDD4] text-[#6E6C65]">
                      <tr>
                        <th className="py-1.5 pr-3">Date</th>
                        <th className="py-1.5 pr-3">Setter</th>
                        <th className="py-1.5 pr-3 text-right">Dials</th>
                        <th className="py-1.5 pr-3 text-right">Convos</th>
                        <th className="py-1.5 pr-3 text-right">Booked</th>
                        <th className="py-1.5 text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECE9E0]">
                      {filteredActivity.map((a) => {
                        const sName =
                          state.setters.find((s) => s.id === a.setter_id)?.name || 'Unknown';
                        return (
                          <tr key={a.id}>
                            <td className="py-1.5 pr-3 font-mono">{a.activity_date}</td>
                            <td className="py-1.5 pr-3 font-medium">{sName}</td>
                            <td className="py-1.5 pr-3 text-right font-mono">{a.dials_dms_sent}</td>
                            <td className="py-1.5 pr-3 text-right font-mono">
                              {a.conversations_started}
                            </td>
                            <td className="py-1.5 pr-3 text-right font-mono font-bold">
                              {a.meetings_booked}
                            </td>
                            <td className="py-1.5 text-right">
                              <button
                                type="button"
                                onClick={() => onDeleteDailyActivity(a.id)}
                                className="rounded p-1 text-[#6E6C65] hover:text-red-600"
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
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CLOSERS & FOLLOW-UP MANAGEMENT */}
      {section === 'closers' && (
        <div className="space-y-5">
          {/* Closer Table */}
          <div className="overflow-hidden rounded-[24px] bg-white p-5">
            <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-[#141517]">
              <Users className="h-4 w-4" /> Closer performance
            </h3>
            <div className="overflow-x-auto">
              <table className="min-w-max w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#ECE9E0] text-[#6E6C65]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Closer</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Calls taken</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Offers</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Offer %</th>
                    <th
                      onClick={() => {
                        setCloserSortKey('totalSales');
                        setCloserSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                      }}
                      className="cursor-pointer px-3 py-2.5 text-right font-semibold"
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
                      className="cursor-pointer px-3 py-2.5 text-right font-semibold"
                    >
                      <span className="inline-flex items-center gap-1">
                        Close % <ArrowUpDown className="h-3 w-3" />
                      </span>
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">Close on offers %</th>
                    <th className="px-3 py-2.5 text-right font-semibold">1-Call</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Follow-up</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Avg deal</th>
                    <th
                      onClick={() => {
                        setCloserSortKey('revenueGenerated');
                        setCloserSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                      }}
                      className="cursor-pointer px-3 py-2.5 text-right font-semibold"
                    >
                      <span className="inline-flex items-center gap-1">
                        Rev generated <ArrowUpDown className="h-3 w-3" />
                      </span>
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">RPC</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Earnings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F6F4EE] tabular-nums">
                  {sortedCloserRows.map((r) => (
                    <tr key={r.closerId} className="hover:bg-[#F6F4EE]/60">
                      <td className="px-3 py-2.5 font-semibold text-[#141517]">{r.closerName}</td>
                      <td className="px-3 py-2.5 text-right">{r.callsTaken}</td>
                      <td className="px-3 py-2.5 text-right">{r.offersMade}</td>
                      <td className="px-3 py-2.5 text-right">{formatPct(r.offerRatePct)}</td>
                      <td className="px-3 py-2.5 text-right font-bold">{r.totalSales}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#15803D]">
                        {formatPct(r.closeRatePct)}
                      </td>
                      <td className="px-3 py-2.5 text-right">{formatPct(r.closeRateOnOffersPct)}</td>
                      <td className="px-3 py-2.5 text-right">{r.oneCallSales}</td>
                      <td className="px-3 py-2.5 text-right">{r.followUpSales}</td>
                      <td className="px-3 py-2.5 text-right">{formatMoney(r.avgDealSize)}</td>
                      <td className="px-3 py-2.5 text-right font-bold">
                        {formatMoney(r.revenueGenerated)}
                      </td>
                      <td className="px-3 py-2.5 text-right">{formatMoney(r.rpc)}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#15803D]">
                        {formatMoney(r.commissionsEarned)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#ECE9E0]/60 font-bold">
                    <td className="px-3 py-2.5">{closerMetrics.totals.closerName}</td>
                    <td className="px-3 py-2.5 text-right">{closerMetrics.totals.callsTaken}</td>
                    <td className="px-3 py-2.5 text-right">{closerMetrics.totals.offersMade}</td>
                    <td className="px-3 py-2.5 text-right">
                      {formatPct(closerMetrics.totals.offerRatePct)}
                    </td>
                    <td className="px-3 py-2.5 text-right">{closerMetrics.totals.totalSales}</td>
                    <td className="px-3 py-2.5 text-right text-[#15803D]">
                      {formatPct(closerMetrics.totals.closeRatePct)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatPct(closerMetrics.totals.closeRateOnOffersPct)}
                    </td>
                    <td className="px-3 py-2.5 text-right">{closerMetrics.totals.oneCallSales}</td>
                    <td className="px-3 py-2.5 text-right">{closerMetrics.totals.followUpSales}</td>
                    <td className="px-3 py-2.5 text-right">
                      {formatMoney(closerMetrics.totals.avgDealSize)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatMoney(closerMetrics.totals.revenueGenerated)}
                    </td>
                    <td className="px-3 py-2.5 text-right">{formatMoney(closerMetrics.totals.rpc)}</td>
                    <td className="px-3 py-2.5 text-right text-[#15803D]">
                      {formatMoney(closerMetrics.totals.commissionsEarned)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Closer Charts */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-[24px] bg-white p-5">
              <h3 className="mb-3 text-sm font-bold text-[#141517]">
                Booked revenue vs. net cash by closer
              </h3>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={closerChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#6E6C65' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#6E6C65' }}
                      tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip formatter={(val: number) => formatMoney(val)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Revenue" name="Booked Won" fill="#141517" radius={[8, 8, 0, 0]} />
                    <Bar dataKey="Cash" name="Net Cash" fill="#AEC574" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-[24px] bg-white p-5">
              <h3 className="mb-3 text-sm font-bold text-[#141517]">Loss reason breakdown</h3>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={lossReasonData} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#6E6C65' }} />
                    <YAxis type="category" dataKey="reason" width={110} tick={{ fontSize: 11, fill: '#141517' }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Lost deals" radius={[0, 8, 8, 0]}>
                      {lossReasonData.map((entry, idx) => (
                        <Cell key={entry.reason} fill={idx % 2 === 0 ? '#141517' : '#F1B4DF'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Follow-Up Visibility Panel */}
          <div className="rounded-[24px] bg-white p-5">
            <h3 className="mb-3 text-base font-bold text-[#141517]">Follow-up management</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <button
                type="button"
                onClick={() =>
                  setFollowUpDrawer({
                    title: 'Follow-Up Ongoing Deals',
                    leads: filteredLeads.filter((l) => l.pipeline_status === 'Follow-Up Ongoing'),
                  })
                }
                className="rounded-2xl bg-[#ECE9E0] p-4 text-left hover:bg-[#E2DFD5]"
              >
                <p className="text-xs text-[#6E6C65]">Total follow-up ongoing</p>
                <p className="mt-1 tabular-nums text-2xl font-bold">{followUp.totalOngoingDeals}</p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFollowUpDrawer({
                    title: 'Follow-Ups Due Today',
                    leads: filteredLeads.filter(
                      (l) =>
                        l.pipeline_status === 'Follow-Up Ongoing' &&
                        (!l.last_touch_date || l.last_touch_date.slice(0, 10) < todayDateKey())
                    ),
                  })
                }
                className="rounded-2xl bg-[#F2CE5B] p-4 text-left"
              >
                <p className="text-xs text-[#141517]/75">Follow-ups due</p>
                <p className="mt-1 tabular-nums text-2xl font-bold">{followUp.followUpsDueCount}</p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFollowUpDrawer({
                    title: 'Untouched 7+ Days',
                    leads: followUp.overdueDeals,
                  })
                }
                className="rounded-2xl bg-red-100 p-4 text-left text-red-900"
              >
                <p className="text-xs text-red-700">Untouched 7+ days</p>
                <p className="mt-1 tabular-nums text-2xl font-bold">{followUp.untouched7PlusCount}</p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFollowUpDrawer({
                    title: 'Follow-Up Value at Risk',
                    leads: followUp.overdueDeals,
                  })
                }
                className="rounded-2xl bg-red-50 p-4 text-left text-red-900"
              >
                <p className="text-xs text-red-700">Deal value at risk</p>
                <p className="mt-1 tabular-nums text-2xl font-bold">
                  {formatMoney(followUp.valueAtRisk)}
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Follow-Up Drilldown Modal */}
      {followUpDrawer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#141517] px-5 py-4 text-white">
              <h3 className="text-sm font-bold">
                {followUpDrawer.title} ({followUpDrawer.leads.length})
              </h3>
              <button
                type="button"
                onClick={() => setFollowUpDrawer(null)}
                className="rounded-full p-1 text-neutral-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[70vh] space-y-2 overflow-y-auto p-4">
              {followUpDrawer.leads.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#6E6C65]">No matching leads.</p>
              ) : (
                followUpDrawer.leads.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setFollowUpDrawer(null);
                      onOpenLead(l);
                    }}
                    className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-xs ${
                      l.followUpAgingRed
                        ? 'bg-red-50 ring-1 ring-red-200'
                        : 'bg-[#F6F4EE] hover:bg-[#ECE9E0]'
                    }`}
                  >
                    <div>
                      <p className="font-bold text-[#141517]">
                        {l.lead_name} · {l.company}
                      </p>
                      <p className="text-[#6E6C65]">
                        Closer: {l.closerName} · Last touch:{' '}
                        {l.daysSinceLastTouch !== null ? `${l.daysSinceLastTouch}d ago` : 'N/A'}
                      </p>
                    </div>
                    <span className="tabular-nums font-bold text-[#141517]">
                      {formatMoney(l.total_deal_value)}
                    </span>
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
