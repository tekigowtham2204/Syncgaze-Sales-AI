import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  DollarSign,
  Filter,
  Hand,
  Mail,
  Phone,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  Closer,
  LEAD_SOURCES,
  Lead,
  PIPELINE_STAGES,
  PipelineStatus,
  Setter,
} from '../types/crm';
import {
  EnrichedLead,
  formatDays,
  formatMinutes,
  formatMoney,
  todayDateKey,
} from '../lib/calculations';

interface KanbanViewProps {
  leads: EnrichedLead[];
  setters: Setter[];
  closers: Closer[];
  onOpenNewLead: (stage?: PipelineStatus) => void;
  onOpenLead: (lead: Lead) => void;
  onMoveStage: (lead: EnrichedLead, targetStage: PipelineStatus) => void;
  onQuickTouch: (lead: EnrichedLead) => Promise<void>;
}

const STAGE_STYLES: Record<
  PipelineStatus,
  { dot: string; badge: string }
> = {
  New: {
    dot: 'bg-[#141517]',
    badge: 'bg-white text-[#141517]',
  },
  Proposal: {
    dot: 'bg-[#6F95D8]',
    badge: 'bg-[#B4CBEF] text-[#141517]',
  },
  Deposit: {
    dot: 'bg-[#D9A71B]',
    badge: 'bg-[#F2CE5B] text-[#141517]',
  },
  'Follow-Up Ongoing': {
    dot: 'bg-[#D275B8]',
    badge: 'bg-[#F1B4DF] text-[#141517]',
  },
  'Meeting Follow-Up': {
    dot: 'bg-[#6F95D8]',
    badge: 'bg-[#B4CBEF] text-[#141517]',
  },
  Won: {
    dot: 'bg-[#6A8E2B]',
    badge: 'bg-[#AEC574] text-[#141517]',
  },
  Lost: {
    dot: 'bg-red-600',
    badge: 'bg-red-100 text-red-800',
  },
};

export const KanbanView: React.FC<KanbanViewProps> = ({
  leads,
  setters,
  closers,
  onOpenNewLead,
  onOpenLead,
  onMoveStage,
  onQuickTouch,
}) => {
  const [search, setSearch] = useState('');
  const [setterFilter, setSetterFilter] = useState('all');
  const [closerFilter, setCloserFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [agingOnly, setAgingOnly] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<PipelineStatus | null>(null);
  const [touchingId, setTouchingId] = useState<string | null>(null);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (setterFilter !== 'all' && l.setter_id !== setterFilter) return false;
      if (closerFilter !== 'all' && l.closer_id !== closerFilter) return false;
      if (sourceFilter !== 'all' && l.lead_source !== sourceFilter) return false;
      if (agingOnly && !l.followUpAgingRed && !(l.daysSinceDeposit !== null && l.daysSinceDeposit >= 14 && !l.paidInFull)) {
        return false;
      }
      if (q) {
        const hay = `${l.lead_name} ${l.company} ${l.email} ${l.phone} ${l.setterName} ${l.closerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, search, setterFilter, closerFilter, sourceFilter, agingOnly]);

  const leadsByStage = useMemo(() => {
    const map = new Map<PipelineStatus, EnrichedLead[]>();
    for (const s of PIPELINE_STAGES) map.set(s, []);
    for (const l of filteredLeads) {
      map.get(l.pipeline_status)?.push(l);
    }
    return map;
  }, [filteredLeads]);

  const handleDrop = (stage: PipelineStatus) => {
    setDragOverStage(null);
    if (!draggingId) return;
    const lead = leads.find((l) => l.id === draggingId);
    setDraggingId(null);
    if (!lead || lead.pipeline_status === stage) return;
    onMoveStage(lead, stage);
  };

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Action & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] bg-[#ECE9E0] p-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6C65]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter pipeline leads..."
              className="w-full rounded-full bg-white py-2 pr-3 pl-9 text-xs text-[#141517] placeholder:text-[#7B7870] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="hidden h-3.5 w-3.5 text-[#6E6C65] sm:block" />
            <select
              value={setterFilter}
              onChange={(e) => setSetterFilter(e.target.value)}
              aria-label="Filter by setter"
              className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#141517] focus:outline-none"
            >
              <option value="all">All setters</option>
              {setters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={closerFilter}
              onChange={(e) => setCloserFilter(e.target.value)}
              aria-label="Filter by closer"
              className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#141517] focus:outline-none"
            >
              <option value="all">All closers</option>
              {closers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              aria-label="Filter by source"
              className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#141517] focus:outline-none"
            >
              <option value="all">All sources</option>
              {LEAD_SOURCES.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setAgingOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                agingOnly
                  ? 'bg-red-600 text-white'
                  : 'bg-white text-[#141517] hover:bg-[#F6F4EE]'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Aging only
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenNewLead('New')}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#141517] px-4 py-2 text-xs font-semibold text-white hover:bg-black"
        >
          <Plus className="h-3.5 w-3.5 text-[#F2CE5B]" />
          Add lead
        </button>
      </div>

      {/* Kanban Board */}
      <div className="flex flex-1 gap-3.5 overflow-x-auto pb-3">
        {PIPELINE_STAGES.map((stage) => {
          const cards = leadsByStage.get(stage) || [];
          const colValue = cards.reduce(
            (sum, l) => sum + (stage === 'Won' ? l.netCash : Number(l.total_deal_value) || 0),
            0
          );
          const style = STAGE_STYLES[stage];
          const isDropTarget = dragOverStage === stage;

          return (
            <div
              key={stage}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverStage !== stage) setDragOverStage(stage);
              }}
              onDragLeave={() => {
                if (dragOverStage === stage) setDragOverStage(null);
              }}
              onDrop={() => handleDrop(stage)}
              className={`flex w-[305px] shrink-0 flex-col rounded-[22px] p-2.5 transition-colors ${
                isDropTarget
                  ? 'bg-[#F1B4DF]/45 ring-2 ring-[#141517]'
                  : 'bg-[#ECE9E0]/85'
              }`}
            >
              {/* Column Header */}
              <div className="mb-2 flex items-center justify-between px-1.5 py-1.5">
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${style.dot}`} />
                  <h3 className="text-xs font-bold text-[#141517]">{stage}</h3>
                  <span className={`rounded-full px-2 py-0.5 tabular-nums text-[11px] font-bold ${style.badge}`}>
                    {cards.length}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="tabular-nums text-xs font-semibold text-[#5A5851]">
                    {formatMoney(colValue, true)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenNewLead(stage)}
                    title={`Add lead to ${stage}`}
                    className="rounded-full p-1 text-[#5A5851] hover:bg-white hover:text-[#141517]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Cards List */}
              <div className="flex-1 space-y-2.5 overflow-y-auto p-2.5">
                {cards.length === 0 ? (
                  <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white/40 text-xs text-slate-400">
                    Drop lead here
                  </div>
                ) : (
                  cards.map((l) => {
                    const isAgingRed = l.followUpAgingRed;
                    const isDepositOverdue =
                      l.deposit_amount > 0 &&
                      !l.paidInFull &&
                      l.pipeline_status !== 'Lost' &&
                      l.daysSinceDeposit !== null &&
                      l.daysSinceDeposit >= 14;
                    const isLagHigh = l.bookingLagDays !== null && l.bookingLagDays > 4;
                    const touchedToday = l.last_touch_date?.slice(0, 10) === todayDateKey();

                    return (
                      <div
                        key={l.id}
                        draggable
                        onDragStart={() => setDraggingId(l.id)}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverStage(null);
                        }}
                        onClick={() => onOpenLead(l)}
                        className={`group cursor-pointer rounded-2xl p-3.5 transition-all ${
                          isAgingRed
                            ? 'bg-red-50 ring-2 ring-red-400'
                            : 'bg-white hover:ring-2 hover:ring-[#141517]/15'
                        } ${draggingId === l.id ? 'opacity-50' : ''}`}
                      >
                        {/* Aging Warning Banner */}
                        {isAgingRed && (
                          <div className="mb-2 flex items-center justify-between rounded-md bg-red-600 px-2 py-1 text-[11px] font-bold text-white">
                            <span className="flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              Follow-Up Aging ({l.daysSinceLastTouch ?? '?'}d)
                            </span>
                            <span>Action Due</span>
                          </div>
                        )}

                        {isDepositOverdue && (
                          <div className="mb-2 flex items-center gap-1 rounded-md border border-red-200 bg-red-100 px-2 py-1 text-[11px] font-semibold text-red-800">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            Unpaid Deposit {l.daysSinceDeposit}d · {formatMoney(l.outstandingBalance)} due
                          </div>
                        )}

                        {/* Title + Value */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="truncate text-sm font-bold text-slate-900 group-hover:text-blue-600">
                              {l.lead_name}
                            </h4>
                            <p className="truncate text-xs text-slate-500">
                              {l.company || 'No company'} ·{' '}
                              <span className="text-slate-600">{l.lead_source}</span>
                            </p>
                          </div>
                          {l.total_deal_value > 0 && (
                            <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-900">
                              {formatMoney(l.total_deal_value)}
                            </span>
                          )}
                        </div>

                        {/* Contact Quick Row */}
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          {l.email && (
                            <span className="inline-flex max-w-[145px] items-center gap-1 truncate">
                              <Mail className="h-3 w-3 shrink-0 text-slate-400" />
                              <span className="truncate">{l.email}</span>
                            </span>
                          )}
                          {l.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                              {l.phone}
                            </span>
                          )}
                        </div>

                        {/* Ownership */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className={`rounded px-1.5 py-0.5 font-medium ${
                              l.setter_id
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            S: {l.setterName}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-medium ${
                              l.closer_id
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            C: {l.closerName}
                          </span>
                          {l.meeting_status && (
                            <span
                              className={`rounded px-1.5 py-0.5 font-semibold ${
                                l.meeting_status === 'Show'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : l.meeting_status === 'No-Show' || l.meeting_status === 'DQ'
                                    ? 'bg-red-50 text-red-700'
                                    : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {l.meeting_status}
                            </span>
                          )}
                          {l.sale_type && (
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 font-semibold text-blue-700">
                              {l.sale_type}
                            </span>
                          )}
                          {l.loss_reason && (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-800">
                              Lost: {l.loss_reason}
                            </span>
                          )}
                        </div>

                        {/* Timeline & Financials */}
                        <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
                          <div className="flex items-center gap-1 text-slate-600">
                            <Clock className="h-3 w-3 text-slate-400" />
                            <span>STL:</span>
                            <span className="font-mono font-semibold text-slate-800">
                              {formatMinutes(l.speedToLeadMin)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-600">
                            <Calendar className="h-3 w-3 text-slate-400" />
                            <span>Lag:</span>
                            <span
                              className={`font-mono font-semibold ${
                                isLagHigh ? 'text-red-600' : 'text-slate-800'
                              }`}
                            >
                              {formatDays(l.bookingLagDays)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-600">
                            <DollarSign className="h-3 w-3 text-emerald-600" />
                            <span>Cash:</span>
                            <span className="font-mono font-semibold text-emerald-700">
                              {formatMoney(l.cash_collected)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-600">
                            <Sparkles className="h-3 w-3 text-blue-500" />
                            <span>Earn:</span>
                            <span className="font-mono font-semibold text-slate-900">
                              {formatMoney(l.earnings)}
                            </span>
                          </div>
                        </div>

                        {l.follow_up_notes && (
                          <p className="mt-2 line-clamp-2 text-[11px] text-slate-500">
                            {l.follow_up_notes}
                          </p>
                        )}

                        {/* Card Footer: Touch + Mobile Stage Move */}
                        <div
                          className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={touchingId === l.id || touchedToday}
                            onClick={async () => {
                              setTouchingId(l.id);
                              try {
                                await onQuickTouch(l);
                              } finally {
                                setTouchingId(null);
                              }
                            }}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                              touchedToday
                                ? 'bg-emerald-50 text-emerald-700'
                                : isAgingRed
                                  ? 'bg-red-600 text-white hover:bg-red-700'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            <Hand className="h-3 w-3" />
                            {touchedToday
                              ? 'Touched today'
                              : l.daysSinceLastTouch !== null
                                ? `Touch (${l.daysSinceLastTouch}d)`
                                : 'Log Touch'}
                          </button>

                          <select
                            aria-label={`Move ${l.lead_name} stage`}
                            value={l.pipeline_status}
                            onChange={(e) => onMoveStage(l, e.target.value as PipelineStatus)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                          >
                            {PIPELINE_STAGES.map((st) => (
                              <option key={st} value={st}>
                                → {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
