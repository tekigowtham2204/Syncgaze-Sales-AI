import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarClock,
  CheckCircle2,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { CrmState, ForecastSettings } from '../types/crm';
import {
  computeProjections,
  EnrichedLead,
  formatMoney,
  formatPct,
  getDaysRemainingInMonth,
} from '../lib/calculations';

interface ProjectionViewProps {
  state: CrmState;
  allEnrichedLeads: EnrichedLead[];
  onSaveForecastSettings: (settings: Partial<ForecastSettings>) => Promise<void>;
}

export const ProjectionView: React.FC<ProjectionViewProps> = ({
  state,
  allEnrichedLeads,
  onSaveForecastSettings,
}) => {
  const [draft, setDraft] = useState<ForecastSettings>(state.forecastSettings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(state.forecastSettings);
  }, [state.forecastSettings]);

  const projection = useMemo(
    () => computeProjections(state, allEnrichedLeads, draft),
    [state, allEnrichedLeads, draft]
  );

  const persistSettings = async (next: ForecastSettings) => {
    setDraft(next);
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveForecastSettings(next);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const chartData = useMemo(
    () =>
      projection.scenarios.map((sc) => ({
        scenario: sc.label,
        'Current Net Cash': projection.currentNetRevenue,
        'Projected Cash Collected': sc.projectedCashCollected,
        'Projected Booked Deal Value': sc.projectedBookedDealValue,
      })),
    [projection]
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <TrendingUp className="h-5 w-5 text-blue-600" /> Dynamic Revenue Projection Engine
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Forecasts month-end booked revenue vs. actual cash collected from active pipeline, scheduled calls, and unpaid balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Saved
            </span>
          )}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => persistSettings({ ...draft, mode: 'historical' })}
              className={`rounded-lg px-3.5 py-1.5 font-semibold transition-colors ${
                draft.mode === 'historical'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Historical Rates
            </button>
            <button
              type="button"
              onClick={() => persistSettings({ ...draft, mode: 'manual' })}
              className={`rounded-lg px-3.5 py-1.5 font-semibold transition-colors ${
                draft.mode === 'manual'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Manual Assumptions
            </button>
          </div>
        </div>
      </div>

      {/* Live Pipeline Base Inputs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Current Meetings Scheduled</p>
          <p className="mt-1 font-mono text-2xl font-bold text-blue-700">
            {projection.currentMeetingsScheduled}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Upcoming unresolved calls</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Current Deposits</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-700">
            {formatMoney(projection.currentDeposits)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Active Deposit stage</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Outstanding Deal Balances</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
            {formatMoney(projection.outstandingBalances)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Uncollected on Won & Deposits</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Current Net Cash Collected</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700">
            {formatMoney(projection.currentNetRevenue)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            vs {formatMoney(projection.currentBookedDealValue)} booked
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase text-slate-500">Days Left in Month</p>
            <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <div className="mt-1 flex items-center gap-2">
            <input
              type="number"
              min="0"
              max="31"
              value={draft.days_remaining_override ?? getDaysRemainingInMonth()}
              onChange={(e) => {
                const v = e.target.value === '' ? null : Math.max(0, parseInt(e.target.value, 10) || 0);
                setDraft((d) => ({ ...d, days_remaining_override: v }));
              }}
              className="w-20 rounded-lg border border-slate-200 px-2 py-1 font-mono text-xl font-bold text-slate-900"
            />
            <button
              type="button"
              onClick={() => persistSettings(draft)}
              disabled={saving}
              className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
            >
              Apply
            </button>
          </div>
        </div>
      </div>

      {/* Assumptions Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sliders className="h-4 w-4 text-blue-600" />
            {draft.mode === 'historical'
              ? 'Live Historical Conversion Inputs (Read-Only Baseline)'
              : 'Adjustable Forecast Assumptions (Saved to Database)'}
          </h3>
          {draft.mode === 'manual' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => persistSettings(draft)}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {saving ? 'Saving...' : 'Save Assumptions'}
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Show-Up Rate (%)
            </label>
            {draft.mode === 'historical' ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900">
                {formatPct(projection.historicalShowRatePct)}
              </div>
            ) : (
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={draft.manual_show_rate}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, manual_show_rate: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
              />
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Offer Rate (%)</label>
            {draft.mode === 'historical' ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900">
                {formatPct(projection.historicalOfferRatePct)}
              </div>
            ) : (
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={draft.manual_offer_rate}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, manual_offer_rate: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
              />
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Close Rate on Offers (%)
            </label>
            {draft.mode === 'historical' ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900">
                {formatPct(projection.historicalCloseRatePct)}
              </div>
            ) : (
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={draft.manual_close_rate}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, manual_close_rate: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
              />
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Average Deal Size ($)
            </label>
            {draft.mode === 'historical' ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900">
                {formatMoney(projection.historicalAvgDealSize)}
              </div>
            ) : (
              <input
                type="number"
                min="0"
                step="500"
                value={draft.manual_avg_deal_size}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, manual_avg_deal_size: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
              />
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Collection Rate (%)
            </label>
            {draft.mode === 'historical' ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900">
                {formatPct(projection.historicalCollectionRatePct)}
              </div>
            ) : (
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={draft.manual_collection_rate}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, manual_collection_rate: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
              />
            )}
          </div>
        </div>

        {/* Manual Worst / Best Scenario Overrides */}
        {draft.mode === 'manual' && (
          <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
            <div className="rounded-lg border border-red-200 bg-red-50/40 p-3">
              <p className="mb-2 text-xs font-bold uppercase text-red-700">Worst Case Assumptions (%)</p>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <div>
                  <span className="text-[11px] text-slate-600">Show</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={draft.worst_show_rate}
                    onChange={(e) => setDraft((d) => ({ ...d, worst_show_rate: Number(e.target.value) || 0 }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-slate-600">Offer</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={draft.worst_offer_rate}
                    onChange={(e) => setDraft((d) => ({ ...d, worst_offer_rate: Number(e.target.value) || 0 }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-slate-600">Close</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={draft.worst_close_rate}
                    onChange={(e) => setDraft((d) => ({ ...d, worst_close_rate: Number(e.target.value) || 0 }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-slate-600">Collect</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={draft.worst_collection_rate}
                    onChange={(e) => setDraft((d) => ({ ...d, worst_collection_rate: Number(e.target.value) || 0 }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
              <p className="mb-2 text-xs font-bold uppercase text-emerald-700">Best Case Assumptions (%)</p>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <div>
                  <span className="text-[11px] text-slate-600">Show</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={draft.best_show_rate}
                    onChange={(e) => setDraft((d) => ({ ...d, best_show_rate: Number(e.target.value) || 0 }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-slate-600">Offer</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={draft.best_offer_rate}
                    onChange={(e) => setDraft((d) => ({ ...d, best_offer_rate: Number(e.target.value) || 0 }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-slate-600">Close</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={draft.best_close_rate}
                    onChange={(e) => setDraft((d) => ({ ...d, best_close_rate: Number(e.target.value) || 0 }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-slate-600">Collect</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={draft.best_collection_rate}
                    onChange={(e) => setDraft((d) => ({ ...d, best_collection_rate: Number(e.target.value) || 0 }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3 Scenario Comparison Cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        {projection.scenarios.map((sc) => {
          const isExpected = sc.key === 'expected';
          const isBest = sc.key === 'best';
          return (
            <div
              key={sc.key}
              className={`rounded-2xl border p-5 shadow-2xs ${
                isExpected
                  ? 'border-blue-300 bg-white ring-2 ring-blue-600/10'
                  : isBest
                    ? 'border-emerald-200 bg-white'
                    : 'border-amber-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                    isExpected
                      ? 'bg-blue-50 text-blue-700'
                      : isBest
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {sc.label}
                </span>
                <span className="font-mono text-xs text-slate-500">
                  {sc.showRatePct.toFixed(0)}% Show · {sc.offerRatePct.toFixed(0)}% Offer · {sc.closeRatePct.toFixed(0)}% Close
                </span>
              </div>

              <div className="mt-4 border-b border-slate-100 pb-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Projected Month-End Net Revenue (Cash)
                </p>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="font-mono text-3xl font-extrabold text-slate-900">
                    {formatMoney(sc.projectedMonthEndRevenue)}
                  </span>
                  <span
                    className={`font-mono text-sm font-bold ${
                      (sc.projectedGoalCompletionPct ?? 0) >= 100 ? 'text-emerald-600' : 'text-blue-600'
                    }`}
                  >
                    {formatPct(sc.projectedGoalCompletionPct)} of Goal
                  </span>
                </div>
              </div>

              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Projected Total Sales (New)</dt>
                  <dd className="font-mono font-bold text-slate-900">
                    {sc.projectedTotalSales} (+{sc.projectedAdditionalSales})
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Projected Booked Deal Value</dt>
                  <dd className="font-mono font-semibold text-blue-700">
                    {formatMoney(sc.projectedBookedDealValue)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Projected Cash Collected</dt>
                  <dd className="font-mono font-semibold text-emerald-700">
                    {formatMoney(sc.projectedCashCollected)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Projected Net Revenue</dt>
                  <dd className="font-mono font-bold text-slate-900">
                    {formatMoney(sc.projectedNetRevenue)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Projected Commission Payout</dt>
                  <dd className="font-mono font-semibold text-slate-700">
                    {formatMoney(sc.projectedCommissionPayout)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Assumed Collection Rate</dt>
                  <dd className="font-mono text-slate-700">{sc.collectionRatePct.toFixed(1)}%</dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>

      {/* Revenue Projection Comparison Graph */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Booked Value vs. Cash Collected by Scenario
            </h3>
            <p className="text-xs text-slate-500">
              Dashed reference line indicates Monthly Revenue Goal ({formatMoney(projection.revenueGoal)}).
            </p>
          </div>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 16, right: 20, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="scenario" tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(val: number) => formatMoney(val)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {projection.revenueGoal > 0 && (
                <ReferenceLine
                  y={projection.revenueGoal}
                  stroke="#dc2626"
                  strokeDasharray="6 4"
                  strokeWidth={2}
                  label={{
                    value: `Goal: ${formatMoney(projection.revenueGoal)}`,
                    position: 'insideTopRight',
                    fill: '#dc2626',
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                />
              )}
              <Bar dataKey="Current Net Cash" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Projected Cash Collected" fill="#059669" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Projected Booked Deal Value" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
