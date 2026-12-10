import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowUpDown,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  Closer,
  LEAD_SOURCES,
  Lead,
  LOSS_REASONS,
  MEETING_STATUSES,
  PIPELINE_STAGES,
  Setter,
} from '../types/crm';
import { EnrichedLead, formatMoney } from '../lib/calculations';

interface LeadLogViewProps {
  leads: EnrichedLead[];
  setters: Setter[];
  closers: Closer[];
  onOpenLead: (lead: Lead) => void;
  onOpenNewLead: () => void;
}

type SortKey =
  | 'lead_name'
  | 'company'
  | 'email'
  | 'phone'
  | 'lead_source'
  | 'setterName'
  | 'closerName'
  | 'date_created'
  | 'first_contact_at'
  | 'date_meeting_booked'
  | 'meeting_date'
  | 'meeting_status'
  | 'pipeline_status'
  | 'offer_made'
  | 'sale_type'
  | 'total_deal_value'
  | 'deposit_amount'
  | 'cash_collected'
  | 'date_paid_in_full'
  | 'refund_amount'
  | 'commission_pct'
  | 'earnings'
  | 'loss_reason'
  | 'last_touch_date'
  | 'daysSinceLastTouch';

const COLUMNS: Array<{ key: SortKey; label: string; numeric?: boolean }> = [
  { key: 'lead_name', label: 'Lead Name' },
  { key: 'company', label: 'Company' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'lead_source', label: 'Source' },
  { key: 'setterName', label: 'Setter' },
  { key: 'closerName', label: 'Closer' },
  { key: 'date_created', label: 'Date Created' },
  { key: 'first_contact_at', label: 'First Contact' },
  { key: 'date_meeting_booked', label: 'Meeting Booked' },
  { key: 'meeting_date', label: 'Meeting Date' },
  { key: 'meeting_status', label: 'Meeting Status' },
  { key: 'pipeline_status', label: 'Pipeline Status' },
  { key: 'offer_made', label: 'Offer Made' },
  { key: 'sale_type', label: 'Sale Type' },
  { key: 'total_deal_value', label: 'Deal Value', numeric: true },
  { key: 'deposit_amount', label: 'Deposit', numeric: true },
  { key: 'cash_collected', label: 'Cash Collected', numeric: true },
  { key: 'date_paid_in_full', label: 'Paid in Full Date' },
  { key: 'refund_amount', label: 'Refund / Clawback', numeric: true },
  { key: 'commission_pct', label: 'Commission %', numeric: true },
  { key: 'earnings', label: 'Earnings', numeric: true },
  { key: 'loss_reason', label: 'Loss Reason' },
  { key: 'last_touch_date', label: 'Last Touch' },
  { key: 'daysSinceLastTouch', label: 'Follow-Up Aging', numeric: true },
];

export const LeadLogView: React.FC<LeadLogViewProps> = ({
  leads,
  setters,
  closers,
  onOpenLead,
  onOpenNewLead,
}) => {
  const [search, setSearch] = useState('');
  const [setterFilter, setSetterFilter] = useState('all');
  const [closerFilter, setCloserFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [meetingStatusFilter, setMeetingStatusFilter] = useState('all');
  const [lossReasonFilter, setLossReasonFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date_created');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = leads.filter((l) => {
      if (setterFilter !== 'all' && l.setter_id !== setterFilter) return false;
      if (closerFilter !== 'all' && l.closer_id !== closerFilter) return false;
      if (sourceFilter !== 'all' && l.lead_source !== sourceFilter) return false;
      if (stageFilter !== 'all' && l.pipeline_status !== stageFilter) return false;
      if (meetingStatusFilter !== 'all') {
        if (meetingStatusFilter === 'none' && l.meeting_status) return false;
        if (meetingStatusFilter !== 'none' && l.meeting_status !== meetingStatusFilter) return false;
      }
      if (lossReasonFilter !== 'all' && l.loss_reason !== lossReasonFilter) return false;
      const createdDay = l.date_created.slice(0, 10);
      if (dateFrom && createdDay < dateFrom) return false;
      if (dateTo && createdDay > dateTo) return false;
      if (q) {
        const hay = `${l.lead_name} ${l.company} ${l.email} ${l.phone} ${l.lead_source} ${l.setterName} ${l.closerName} ${l.follow_up_notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === null || av === undefined || av === '') return 1;
      if (bv === null || bv === undefined || bv === '') return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      const cmp = String(av).localeCompare(String(bv));
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    leads,
    search,
    setterFilter,
    closerFilter,
    sourceFilter,
    stageFilter,
    meetingStatusFilter,
    lossReasonFilter,
    dateFrom,
    dateTo,
    sortKey,
    sortDir,
  ]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setSetterFilter('all');
    setCloserFilter('all');
    setSourceFilter('all');
    setStageFilter('all');
    setMeetingStatusFilter('all');
    setLossReasonFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  const buildExportRows = () =>
    filteredAndSorted.map((l) => ({
      'Lead Name': l.lead_name,
      Company: l.company,
      Email: l.email,
      Phone: l.phone,
      Source: l.lead_source,
      Setter: l.setterName,
      Closer: l.closerName,
      'Date Created': l.date_created.slice(0, 10),
      'First Contact': l.first_contact_at ? l.first_contact_at.replace('T', ' ').slice(0, 16) : '',
      'Meeting Booked': l.date_meeting_booked ? l.date_meeting_booked.slice(0, 10) : '',
      'Meeting Date': l.meeting_date ? l.meeting_date.slice(0, 10) : '',
      'Meeting Status': l.meeting_status || '',
      'Pipeline Status': l.pipeline_status,
      'Offer Made': l.offer_made || '',
      'Sale Type': l.sale_type || '',
      'Deal Value': l.total_deal_value,
      Deposit: l.deposit_amount,
      'Cash Collected': l.cash_collected,
      'Paid in Full Date': l.date_paid_in_full ? l.date_paid_in_full.slice(0, 10) : '',
      'Refund / Clawback': l.refund_amount,
      'Commission %': l.commission_pct,
      Earnings: l.earnings,
      'Loss Reason': l.loss_reason || '',
      'Last Touch': l.last_touch_date ? l.last_touch_date.slice(0, 10) : '',
      'Follow-Up Aging (Days)': l.daysSinceLastTouch ?? '',
    }));

  const exportCsv = () => {
    const rows = buildExportRows();
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `syncgaze-lead-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = () => {
    const rows = buildExportRows();
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Lead Log');
    XLSX.writeFile(wb, `syncgaze-lead-log-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Filter & Export Controls */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Global search across name, company, email, phone, notes..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={exportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
            </button>
            <button
              type="button"
              onClick={onOpenNewLead}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Lead
            </button>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-8">
          <select
            value={setterFilter}
            onChange={(e) => setSetterFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Setters</option>
            {setters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={closerFilter}
            onChange={(e) => setCloserFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Closers</option>
            {closers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Sources</option>
            {LEAD_SOURCES.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Stages</option>
            {PIPELINE_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={meetingStatusFilter}
            onChange={(e) => setMeetingStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Meeting Status</option>
            <option value="none">Unrecorded</option>
            {MEETING_STATUSES.map((ms) => (
              <option key={ms} value={ms}>
                {ms}
              </option>
            ))}
          </select>

          <select
            value={lossReasonFilter}
            onChange={(e) => setLossReasonFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Loss Reasons</option>
            {LOSS_REASONS.map((lr) => (
              <option key={lr} value={lr}>
                {lr}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Created From"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Created To"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
          />
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing <strong className="text-slate-900">{filteredAndSorted.length}</strong> of{' '}
            {leads.length} leads from the central database · Click any row to open full Lead Card
          </span>
        </div>
      </div>

      {/* Scrollable Table with Sticky Header */}
      <div className="flex-1 overflow-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
        <table className="min-w-max border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-900 text-slate-200">
            <tr>
              <th className="sticky left-0 z-20 bg-slate-900 px-3 py-3 font-semibold">Edit</th>
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  onClick={() => toggleSort(col.key)}
                  className={`cursor-pointer select-none whitespace-nowrap px-3.5 py-3 font-semibold hover:bg-slate-800 ${
                    col.numeric ? 'text-right' : 'text-left'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.label}
                    <ArrowUpDown
                      className={`h-3 w-3 ${
                        sortKey === col.key ? 'text-blue-400' : 'text-slate-500'
                      }`}
                    />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS.length + 1} className="px-6 py-12 text-center text-sm text-slate-400">
                  No leads match the current filters.
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((l) => (
                <tr
                  key={l.id}
                  onClick={() => onOpenLead(l)}
                  className={`cursor-pointer transition-colors hover:bg-blue-50/50 ${
                    l.followUpAgingRed ? 'bg-red-50/60' : ''
                  }`}
                >
                  <td
                    className={`sticky left-0 z-10 border-r border-slate-100 px-3 py-2.5 ${
                      l.followUpAgingRed ? 'bg-red-50' : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenLead(l);
                      }}
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                      title="Quick Edit Lead"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-semibold text-slate-900">
                    {l.lead_name}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-700">
                    {l.company || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-600">
                    {l.email || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-slate-600">
                    {l.phone || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                      {l.lead_source}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-700">{l.setterName}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-700">{l.closerName}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-slate-600">
                    {l.date_created.slice(0, 10)}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-slate-600">
                    {l.first_contact_at
                      ? new Date(l.first_contact_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-slate-600">
                    {l.date_meeting_booked ? l.date_meeting_booked.slice(0, 10) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-slate-600">
                    {l.meeting_date ? l.meeting_date.slice(0, 10) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5">
                    {l.meeting_status ? (
                      <span
                        className={`rounded px-2 py-0.5 font-semibold ${
                          l.meeting_status === 'Show'
                            ? 'bg-emerald-50 text-emerald-700'
                            : l.meeting_status === 'No-Show' || l.meeting_status === 'DQ'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {l.meeting_status}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        l.pipeline_status === 'Won'
                          ? 'bg-emerald-100 text-emerald-800'
                          : l.pipeline_status === 'Lost'
                            ? 'bg-red-100 text-red-800'
                            : l.pipeline_status === 'Deposit'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      {l.pipeline_status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-700">
                    {l.offer_made || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-700">
                    {l.sale_type || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-semibold text-slate-900">
                    {formatMoney(l.total_deal_value)}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-700">
                    {formatMoney(l.deposit_amount)}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-semibold text-emerald-700">
                    {formatMoney(l.cash_collected)}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-slate-600">
                    {l.date_paid_in_full ? l.date_paid_in_full.slice(0, 10) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-red-600">
                    {l.refund_amount > 0 ? formatMoney(l.refund_amount) : '$0'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-700">
                    {l.commission_pct}%
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-bold text-emerald-700">
                    {formatMoney(l.earnings)}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-700">
                    {l.loss_reason ? (
                      <span className="rounded bg-red-50 px-2 py-0.5 font-medium text-red-700">
                        {l.loss_reason}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-slate-600">
                    {l.last_touch_date ? l.last_touch_date.slice(0, 10) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono">
                    {l.daysSinceLastTouch !== null ? (
                      <span
                        className={`rounded px-2 py-0.5 font-semibold ${
                          l.followUpAgingRed
                            ? 'bg-red-600 text-white'
                            : l.daysSinceLastTouch >= 7
                              ? 'bg-amber-100 text-amber-800'
                              : 'text-slate-700'
                        }`}
                      >
                        {l.daysSinceLastTouch}d
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
