import {
  Closer,
  CrmState,
  DailyRepActivity,
  DashboardFilters,
  ForecastSettings,
  Lead,
  LOSS_REASONS,
  LossReason,
  Setter,
} from '../types/crm';

export function todayDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function currentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getDaysRemainingInMonth(): number {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.max(0, lastDay - now.getDate());
}

export function parseLocalDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  const datePart = dateStr.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function diffCalendarDays(fromStr: string | null | undefined, toStr?: string | null): number | null {
  const from = parseLocalDate(fromStr);
  const to = toStr ? parseLocalDate(toStr) : parseLocalDate(todayDateKey());
  if (!from || !to) return null;
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / 86400000);
}

export function computeSpeedToLeadMinutes(lead: Lead): number | null {
  if (!lead.first_contact_at || !lead.date_created) return null;
  const created = new Date(lead.date_created).getTime();
  const first = new Date(lead.first_contact_at).getTime();
  if (Number.isNaN(created) || Number.isNaN(first) || first < created) return null;
  return Math.round(((first - created) / 60000) * 10) / 10;
}

export function computeBookingLagDays(lead: Lead): number | null {
  return diffCalendarDays(lead.date_meeting_booked, lead.meeting_date);
}

export function computeDaysSinceLastTouch(lead: Lead): number | null {
  if (!lead.last_touch_date) return null;
  return diffCalendarDays(lead.last_touch_date);
}

export function computeDaysSinceCreated(lead: Lead): number {
  return Math.max(0, diffCalendarDays(lead.date_created) ?? 0);
}

export function isPaidInFull(lead: Lead): boolean {
  if (lead.date_paid_in_full) return true;
  if (lead.total_deal_value > 0 && lead.cash_collected >= lead.total_deal_value) return true;
  return false;
}

export function computeDaysSinceDeposit(lead: Lead): number | null {
  if ((Number(lead.deposit_amount) || 0) <= 0) return null;
  const baseDate = lead.deposit_date || lead.date_meeting_booked || lead.date_created;
  return diffCalendarDays(baseDate);
}

export function computeEarnings(lead: Lead): number {
  const net = (Number(lead.cash_collected) || 0) - (Number(lead.refund_amount) || 0);
  return Math.round(net * ((Number(lead.commission_pct) || 0) / 100) * 100) / 100;
}

export function computeOutstandingBalance(lead: Lead): number {
  if (lead.pipeline_status === 'Lost') return 0;
  return Math.max(0, (Number(lead.total_deal_value) || 0) - (Number(lead.cash_collected) || 0));
}

export function isFollowUpAgingRed(lead: Lead): boolean {
  if (lead.pipeline_status !== 'Follow-Up Ongoing') return false;
  const days = computeDaysSinceLastTouch(lead);
  if (days !== null) return days >= 7;
  return computeDaysSinceCreated(lead) >= 7;
}

export function safeRate(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(denominator) || denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

export function safeDiv(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(denominator) || denominator <= 0) return null;
  return numerator / denominator;
}

export function formatPct(val: number | null, decimals = 1): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  return `${val.toFixed(decimals)}%`;
}

export function formatMoney(val: number | null, compact = false): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  if (compact) {
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1).replace(/\.0$/, '')}Cr`;
    if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1).replace(/\.0$/, '')}L`;
    if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val);
}

export function formatMinutes(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  if (val < 60) return `${Math.round(val)} min`;
  const hrs = Math.floor(val / 60);
  const mins = Math.round(val % 60);
  return `${hrs}h ${mins}m`;
}

export function formatDays(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  return `${val.toFixed(1)}d`;
}

export interface EnrichedLead extends Lead {
  setterName: string;
  closerName: string;
  speedToLeadMin: number | null;
  bookingLagDays: number | null;
  daysSinceLastTouch: number | null;
  daysSinceDeposit: number | null;
  earnings: number;
  outstandingBalance: number;
  netCash: number;
  paidInFull: boolean;
  followUpAgingRed: boolean;
}

export function enrichLeads(leads: Lead[], setters: Setter[], closers: Closer[]): EnrichedLead[] {
  const setterMap = new Map(setters.map((s) => [s.id, s.name]));
  const closerMap = new Map(closers.map((c) => [c.id, c.name]));
  return leads.map((l) => ({
    ...l,
    setterName: l.setter_id ? setterMap.get(l.setter_id) || 'Unknown' : 'Unassigned',
    closerName: l.closer_id ? closerMap.get(l.closer_id) || 'Unknown' : 'Unassigned',
    speedToLeadMin: computeSpeedToLeadMinutes(l),
    bookingLagDays: computeBookingLagDays(l),
    daysSinceLastTouch: computeDaysSinceLastTouch(l),
    daysSinceDeposit: computeDaysSinceDeposit(l),
    earnings: computeEarnings(l),
    outstandingBalance: computeOutstandingBalance(l),
    netCash: (Number(l.cash_collected) || 0) - (Number(l.refund_amount) || 0),
    paidInFull: isPaidInFull(l),
    followUpAgingRed: isFollowUpAgingRed(l),
  }));
}

export function filterLeads(leads: EnrichedLead[], filters: DashboardFilters): EnrichedLead[] {
  return leads.filter((l) => {
    if (filters.setterId && filters.setterId !== 'all' && l.setter_id !== filters.setterId) return false;
    if (filters.closerId && filters.closerId !== 'all' && l.closer_id !== filters.closerId) return false;
    if (filters.leadSource && filters.leadSource !== 'all' && l.lead_source !== filters.leadSource) return false;
    const createdDay = l.date_created.slice(0, 10);
    if (filters.dateFrom && createdDay < filters.dateFrom) return false;
    if (filters.dateTo && createdDay > filters.dateTo) return false;
    return true;
  });
}

export function filterActivity(
  activity: DailyRepActivity[],
  filters: DashboardFilters
): DailyRepActivity[] {
  return activity.filter((a) => {
    if (filters.setterId && filters.setterId !== 'all' && a.setter_id !== filters.setterId) return false;
    if (filters.dateFrom && a.activity_date < filters.dateFrom) return false;
    if (filters.dateTo && a.activity_date > filters.dateTo) return false;
    return true;
  });
}

// REVENUE LEAK DETECTION
export type LeakSeverity = 'critical' | 'warning';

export interface RevenueLeak {
  id: string;
  category:
    | 'Booking Lag'
    | 'Follow-Up Aging'
    | 'Unpaid Deposit'
    | 'Missing Outcome'
    | 'Missing Payment Info'
    | 'Won Outstanding Balance'
    | 'Missing Assignment'
    | 'Missing Loss Reason';
  severity: LeakSeverity;
  leadId: string;
  leadName: string;
  company: string;
  ownerSummary: string;
  detail: string;
  atRiskValue: number;
}

export function detectRevenueLeaks(leads: EnrichedLead[]): RevenueLeak[] {
  const leaks: RevenueLeak[] = [];
  const today = todayDateKey();

  for (const l of leads) {
    const ownerSummary = `${l.setterName} / ${l.closerName}`;

    // 1. Booking Lag > 4 days
    if (l.bookingLagDays !== null && l.bookingLagDays > 4) {
      leaks.push({
        id: `leak-lag-${l.id}`,
        category: 'Booking Lag',
        severity: 'critical',
        leadId: l.id,
        leadName: l.lead_name,
        company: l.company,
        ownerSummary,
        detail: `Booking lag is ${l.bookingLagDays} days (threshold: > 4 days)`,
        atRiskValue: l.total_deal_value,
      });
    }

    // 2. Follow-Up Ongoing untouched >= 7 days
    if (l.followUpAgingRed) {
      const days = l.daysSinceLastTouch ?? computeDaysSinceCreated(l);
      leaks.push({
        id: `leak-fu-${l.id}`,
        category: 'Follow-Up Aging',
        severity: 'critical',
        leadId: l.id,
        leadName: l.lead_name,
        company: l.company,
        ownerSummary,
        detail: `No touch in ${days} days while in Follow-Up Ongoing`,
        atRiskValue: l.total_deal_value,
      });
    }

    // 3. Unpaid Deposit >= 14 days
    if (
      l.deposit_amount > 0 &&
      !l.paidInFull &&
      l.pipeline_status !== 'Lost' &&
      l.daysSinceDeposit !== null &&
      l.daysSinceDeposit >= 14
    ) {
      leaks.push({
        id: `leak-dep-${l.id}`,
        category: 'Unpaid Deposit',
        severity: 'critical',
        leadId: l.id,
        leadName: l.lead_name,
        company: l.company,
        ownerSummary,
        detail: `Deposit paid ${l.daysSinceDeposit} days ago; ₹${l.outstandingBalance.toLocaleString('en-IN')} still unpaid`,
        atRiskValue: l.outstandingBalance || l.total_deal_value,
      });
    }

    // 4. Meetings with no recorded outcome (meeting date <= today and no meeting_status, OR Show without offer_made)
    if (l.meeting_date && l.meeting_date.slice(0, 10) <= today) {
      if (!l.meeting_status) {
        leaks.push({
          id: `leak-out-${l.id}`,
          category: 'Missing Outcome',
          severity: 'warning',
          leadId: l.id,
          leadName: l.lead_name,
          company: l.company,
          ownerSummary,
          detail: `Meeting on ${l.meeting_date.slice(0, 10)} has no recorded meeting status`,
          atRiskValue: l.total_deal_value,
        });
      } else if (l.meeting_status === 'Show' && !l.offer_made) {
        leaks.push({
          id: `leak-offer-${l.id}`,
          category: 'Missing Outcome',
          severity: 'warning',
          leadId: l.id,
          leadName: l.lead_name,
          company: l.company,
          ownerSummary,
          detail: 'Call marked Show but Offer Made (Yes/No) is blank',
          atRiskValue: l.total_deal_value,
        });
      }
    }

    // 5. Deals with missing payment information
    if (
      (l.pipeline_status === 'Won' || l.pipeline_status === 'Deposit') &&
      (l.total_deal_value <= 0 ||
        (l.pipeline_status === 'Deposit' && l.deposit_amount <= 0) ||
        (l.pipeline_status === 'Won' && l.cash_collected <= 0))
    ) {
      leaks.push({
        id: `leak-pay-${l.id}`,
        category: 'Missing Payment Info',
        severity: 'warning',
        leadId: l.id,
        leadName: l.lead_name,
        company: l.company,
        ownerSummary,
        detail: `${l.pipeline_status} deal is missing deal value, deposit, or collected cash`,
        atRiskValue: l.total_deal_value,
      });
    }

    // 6. Won deals with outstanding balances
    if (l.pipeline_status === 'Won' && l.total_deal_value > 0 && l.cash_collected < l.total_deal_value) {
      leaks.push({
        id: `leak-bal-${l.id}`,
        category: 'Won Outstanding Balance',
        severity: 'warning',
        leadId: l.id,
        leadName: l.lead_name,
        company: l.company,
        ownerSummary,
        detail: `Won deal has ₹${l.outstandingBalance.toLocaleString('en-IN')} uncollected balance`,
        atRiskValue: l.outstandingBalance,
      });
    }

    // 7. Leads missing required closer or setter assignments
    if (!l.setter_id || !l.closer_id) {
      const missingParts = [!l.setter_id ? 'Setter' : null, !l.closer_id ? 'Closer' : null]
        .filter(Boolean)
        .join(' & ');
      leaks.push({
        id: `leak-assign-${l.id}`,
        category: 'Missing Assignment',
        severity: 'warning',
        leadId: l.id,
        leadName: l.lead_name,
        company: l.company,
        ownerSummary,
        detail: `Missing required ${missingParts} assignment`,
        atRiskValue: l.total_deal_value,
      });
    }

    // 8. Lost deals missing a loss reason
    if (l.pipeline_status === 'Lost' && !l.loss_reason) {
      leaks.push({
        id: `leak-loss-${l.id}`,
        category: 'Missing Loss Reason',
        severity: 'critical',
        leadId: l.id,
        leadName: l.lead_name,
        company: l.company,
        ownerSummary,
        detail: 'Marked Lost without a required Loss Reason',
        atRiskValue: l.total_deal_value,
      });
    }
  }

  return leaks.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
    return b.atRiskValue - a.atRiskValue;
  });
}

// SETTER METRICS
export interface SetterMetricsRow {
  setterId: string;
  setterName: string;
  dialsDms: number;
  conversations: number;
  activityMeetingsBooked: number;
  convoToBookedPct: number | null;
  avgSpeedToLeadMin: number | null;
  avgBookingLagDays: number | null;
  callsScheduled: number;
  callsTaken: number;
  showUps: number;
  noShows: number;
  cancels: number;
  declines: number;
  dqMeetings: number;
  showUpRatePct: number | null;
  dqRatePct: number | null;
}

export function computeSetterMetrics(
  setters: Setter[],
  leads: EnrichedLead[],
  activity: DailyRepActivity[]
): { rows: SetterMetricsRow[]; totals: SetterMetricsRow } {
  const buildRow = (setterId: string, setterName: string, repLeads: EnrichedLead[], repAct: DailyRepActivity[]): SetterMetricsRow => {
    const dialsDms = repAct.reduce((s, a) => s + a.dials_dms_sent, 0);
    const conversations = repAct.reduce((s, a) => s + a.conversations_started, 0);
    const activityMeetingsBooked = repAct.reduce((s, a) => s + a.meetings_booked, 0);

    const speeds = repLeads.map((l) => l.speedToLeadMin).filter((v): v is number => v !== null);
    const lags = repLeads.map((l) => l.bookingLagDays).filter((v): v is number => v !== null);

    const scheduledLeads = repLeads.filter(
      (l) => Boolean(l.meeting_date) || Boolean(l.date_meeting_booked) || Boolean(l.meeting_status)
    );
    const showUps = repLeads.filter((l) => l.meeting_status === 'Show').length;
    const noShows = repLeads.filter((l) => l.meeting_status === 'No-Show').length;
    const cancels = repLeads.filter((l) => l.meeting_status === 'Cancel').length;
    const declines = repLeads.filter((l) => l.meeting_status === 'Rescheduled By Them').length;
    const dqMeetings = repLeads.filter((l) => l.meeting_status === 'DQ').length;
    const eligibleScheduled = showUps + noShows;
    const meetingsSet = scheduledLeads.length;

    return {
      setterId,
      setterName,
      dialsDms,
      conversations,
      activityMeetingsBooked,
      convoToBookedPct: safeRate(activityMeetingsBooked, conversations),
      avgSpeedToLeadMin: speeds.length > 0 ? speeds.reduce((a, b) => a + b, 0) / speeds.length : null,
      avgBookingLagDays: lags.length > 0 ? lags.reduce((a, b) => a + b, 0) / lags.length : null,
      callsScheduled: meetingsSet,
      callsTaken: showUps,
      showUps,
      noShows,
      cancels,
      declines,
      dqMeetings,
      showUpRatePct: safeRate(showUps, eligibleScheduled),
      dqRatePct: safeRate(dqMeetings, meetingsSet),
    };
  };

  const rows = setters.map((s) =>
    buildRow(
      s.id,
      s.name,
      leads.filter((l) => l.setter_id === s.id),
      activity.filter((a) => a.setter_id === s.id)
    )
  );

  const totals = buildRow('all', 'Team Total', leads, activity);
  return { rows, totals };
}

// CLOSER METRICS
export interface CloserMetricsRow {
  closerId: string;
  closerName: string;
  callsTaken: number;
  offersMade: number;
  offerRatePct: number | null;
  totalSales: number;
  closeRatePct: number | null;
  closeRateOnOffersPct: number | null;
  oneCallSales: number;
  followUpSales: number;
  avgDealSize: number | null;
  revenueGenerated: number;
  cashCollected: number;
  netRevenue: number;
  rpc: number | null;
  commissionsEarned: number;
  lossBreakdown: Record<LossReason, number>;
}

export function computeCloserMetrics(
  closers: Closer[],
  leads: EnrichedLead[]
): { rows: CloserMetricsRow[]; totals: CloserMetricsRow } {
  const buildRow = (closerId: string, closerName: string, repLeads: EnrichedLead[]): CloserMetricsRow => {
    const callsTaken = repLeads.filter((l) => l.meeting_status === 'Show').length;
    const offersMade = repLeads.filter((l) => l.offer_made === 'Yes').length;
    const wonLeads = repLeads.filter((l) => l.pipeline_status === 'Won');
    const totalSales = wonLeads.length;
    const oneCallSales = wonLeads.filter((l) => l.sale_type === '1-Call Sale').length;
    const followUpSales = wonLeads.filter((l) => l.sale_type === 'Follow-Up Sale').length;
    const revenueGenerated = wonLeads.reduce((s, l) => s + (Number(l.total_deal_value) || 0), 0);
    const cashCollected = repLeads.reduce((s, l) => s + (Number(l.cash_collected) || 0), 0);
    const refunds = repLeads.reduce((s, l) => s + (Number(l.refund_amount) || 0), 0);
    const netRevenue = cashCollected - refunds;
    const commissionsEarned = repLeads.reduce((s, l) => s + l.earnings, 0);

    const lossBreakdown = LOSS_REASONS.reduce((acc, r) => {
      acc[r] = 0;
      return acc;
    }, {} as Record<LossReason, number>);
    for (const l of repLeads) {
      if (l.pipeline_status === 'Lost' && l.loss_reason && l.loss_reason in lossBreakdown) {
        lossBreakdown[l.loss_reason] += 1;
      }
    }

    return {
      closerId,
      closerName,
      callsTaken,
      offersMade,
      offerRatePct: safeRate(offersMade, callsTaken),
      totalSales,
      closeRatePct: safeRate(totalSales, callsTaken),
      closeRateOnOffersPct: safeRate(totalSales, offersMade),
      oneCallSales,
      followUpSales,
      avgDealSize: safeDiv(revenueGenerated, totalSales),
      revenueGenerated,
      cashCollected,
      netRevenue,
      rpc: safeDiv(revenueGenerated, callsTaken),
      commissionsEarned,
      lossBreakdown,
    };
  };

  const rows = closers.map((c) =>
    buildRow(
      c.id,
      c.name,
      leads.filter((l) => l.closer_id === c.id)
    )
  );
  const totals = buildRow('all', 'Team Total', leads);
  return { rows, totals };
}

// FOLLOW-UP METRICS
export interface FollowUpMetrics {
  totalOngoingDeals: number;
  followUpsDueCount: number;
  untouched7PlusCount: number;
  valueAtRisk: number;
  overdueDeals: EnrichedLead[];
  byCloser: Array<{ closerId: string; closerName: string; count: number; agingCount: number; value: number }>;
}

export function computeFollowUpMetrics(closers: Closer[], leads: EnrichedLead[]): FollowUpMetrics {
  const ongoing = leads.filter((l) => l.pipeline_status === 'Follow-Up Ongoing');
  const today = todayDateKey();
  const followUpsDue = ongoing.filter((l) => !l.last_touch_date || l.last_touch_date.slice(0, 10) < today);
  const untouched7Plus = ongoing.filter((l) => l.followUpAgingRed);
  const valueAtRisk = untouched7Plus.reduce((s, l) => s + (Number(l.total_deal_value) || 0), 0);

  const byCloser = closers.map((c) => {
    const repOngoing = ongoing.filter((l) => l.closer_id === c.id);
    return {
      closerId: c.id,
      closerName: c.name,
      count: repOngoing.length,
      agingCount: repOngoing.filter((l) => l.followUpAgingRed).length,
      value: repOngoing.reduce((s, l) => s + (Number(l.total_deal_value) || 0), 0),
    };
  });

  const unassigned = ongoing.filter((l) => !l.closer_id);
  if (unassigned.length > 0) {
    byCloser.push({
      closerId: 'unassigned',
      closerName: 'Unassigned',
      count: unassigned.length,
      agingCount: unassigned.filter((l) => l.followUpAgingRed).length,
      value: unassigned.reduce((s, l) => s + (Number(l.total_deal_value) || 0), 0),
    });
  }

  return {
    totalOngoingDeals: ongoing.length,
    followUpsDueCount: followUpsDue.length,
    untouched7PlusCount: untouched7Plus.length,
    valueAtRisk,
    overdueDeals: untouched7Plus.sort(
      (a, b) => (b.daysSinceLastTouch ?? computeDaysSinceCreated(b)) - (a.daysSinceLastTouch ?? computeDaysSinceCreated(a))
    ),
    byCloser,
  };
}

// FINANCIAL METRICS
export interface FinancialMetrics {
  totalDeposits: number;
  totalSales: number;
  totalBookedDealValue: number;
  revenueGenerated: number;
  cashCollected: number;
  refundsClawbacks: number;
  netRevenue: number;
  outstandingBalances: number;
  dealsWithDeposits: number;
  dealsPaidInFullFromDeposit: number;
  depositConversionPct: number | null;
  avgDaysToCollect: number | null;
  totalCommissionsEarned: number;
  commissionsPerRep: Array<{ closerId: string; closerName: string; earnings: number; netCash: number }>;
  revenueGoal: number;
  revenueAchieved: number;
  goalCompletionPct: number | null;
  remainingToGoal: number;
}

export function computeFinancialMetrics(
  state: CrmState,
  filteredLeads: EnrichedLead[]
): FinancialMetrics {
  const totalDeposits = filteredLeads.reduce((s, l) => s + (Number(l.deposit_amount) || 0), 0);
  const wonDeals = filteredLeads.filter((l) => l.pipeline_status === 'Won');
  const totalSales = wonDeals.length;
  const activeBookedLeads = filteredLeads.filter(
    (l) => l.pipeline_status === 'Won' || l.pipeline_status === 'Deposit'
  );
  const totalBookedDealValue = activeBookedLeads.reduce(
    (s, l) => s + (Number(l.total_deal_value) || 0),
    0
  );
  const revenueGenerated = wonDeals.reduce((s, l) => s + (Number(l.total_deal_value) || 0), 0);
  const cashCollected = filteredLeads.reduce((s, l) => s + (Number(l.cash_collected) || 0), 0);
  const refundsClawbacks = filteredLeads.reduce((s, l) => s + (Number(l.refund_amount) || 0), 0);
  const netRevenue = cashCollected - refundsClawbacks;
  const outstandingBalances = filteredLeads.reduce((s, l) => s + l.outstandingBalance, 0);

  const depositLeads = filteredLeads.filter((l) => l.deposit_amount > 0);
  const dealsWithDeposits = depositLeads.length;
  const dealsPaidInFullFromDeposit = depositLeads.filter((l) => l.paidInFull).length;
  const depositConversionPct = safeRate(dealsPaidInFullFromDeposit, dealsWithDeposits);

  const collectionDurations: number[] = [];
  for (const l of filteredLeads) {
    if (l.date_paid_in_full) {
      const start = l.deposit_date || l.date_meeting_booked || l.date_created;
      const days = diffCalendarDays(start, l.date_paid_in_full);
      if (days !== null && days >= 0) collectionDurations.push(days);
    }
  }
  const avgDaysToCollect =
    collectionDurations.length > 0
      ? collectionDurations.reduce((a, b) => a + b, 0) / collectionDurations.length
      : null;

  const totalCommissionsEarned = filteredLeads.reduce((s, l) => s + l.earnings, 0);
  const commissionsPerRep = state.closers.map((c) => {
    const repLeads = filteredLeads.filter((l) => l.closer_id === c.id);
    return {
      closerId: c.id,
      closerName: c.name,
      earnings: repLeads.reduce((s, l) => s + l.earnings, 0),
      netCash: repLeads.reduce((s, l) => s + l.netCash, 0),
    };
  });

  const mKey = currentMonthKey();
  const goalRecord = state.revenueGoals.find((g) => g.month_key === mKey) || state.revenueGoals[0];
  const revenueGoal = goalRecord ? Number(goalRecord.target_revenue) : 0;
  const revenueAchieved = netRevenue;
  const goalCompletionPct = safeRate(revenueAchieved, revenueGoal);
  const remainingToGoal = Math.max(0, revenueGoal - revenueAchieved);

  return {
    totalDeposits,
    totalSales,
    totalBookedDealValue,
    revenueGenerated,
    cashCollected,
    refundsClawbacks,
    netRevenue,
    outstandingBalances,
    dealsWithDeposits,
    dealsPaidInFullFromDeposit,
    depositConversionPct,
    avgDaysToCollect,
    totalCommissionsEarned,
    commissionsPerRep,
    revenueGoal,
    revenueAchieved,
    goalCompletionPct,
    remainingToGoal,
  };
}

// REVENUE PROJECTION ENGINE
export interface ScenarioOutput {
  key: 'worst' | 'expected' | 'best';
  label: string;
  showRatePct: number;
  offerRatePct: number;
  closeRatePct: number;
  collectionRatePct: number;
  projectedAdditionalSales: number;
  projectedTotalSales: number;
  projectedAdditionalBooked: number;
  projectedBookedDealValue: number;
  projectedAdditionalCash: number;
  projectedCashCollected: number;
  projectedNetRevenue: number;
  projectedCommissionPayout: number;
  projectedMonthEndRevenue: number;
  projectedGoalCompletionPct: number | null;
}

export interface ProjectionSummary {
  currentMeetingsScheduled: number;
  historicalShowRatePct: number | null;
  historicalOfferRatePct: number | null;
  historicalCloseRatePct: number | null;
  historicalAvgDealSize: number | null;
  historicalCollectionRatePct: number | null;
  currentDeposits: number;
  outstandingBalances: number;
  currentBookedDealValue: number;
  currentCashCollected: number;
  currentNetRevenue: number;
  currentCommissions: number;
  avgCommissionPct: number;
  daysRemaining: number;
  revenueGoal: number;
  scenarios: ScenarioOutput[];
}

export function computeProjections(
  state: CrmState,
  allEnrichedLeads: EnrichedLead[],
  settings: ForecastSettings
): ProjectionSummary {
  const today = todayDateKey();
  const setterTotals = computeSetterMetrics(state.setters, allEnrichedLeads, state.dailyActivity).totals;
  const closerTotals = computeCloserMetrics(state.closers, allEnrichedLeads).totals;
  const financial = computeFinancialMetrics(state, allEnrichedLeads);

  // Upcoming / pending scheduled meetings (not yet resolved to Show/No-Show/Cancel/DQ or Won/Lost)
  const currentMeetingsScheduled = allEnrichedLeads.filter(
    (l) =>
      l.pipeline_status !== 'Won' &&
      l.pipeline_status !== 'Lost' &&
      !l.meeting_status &&
      Boolean(l.meeting_date) &&
      l.meeting_date!.slice(0, 10) >= today
  ).length;

  // Also include active open pipeline deals in Proposal/Follow-Up Ongoing/Meeting Follow-Up awaiting close
  const openOpportunityDeals = allEnrichedLeads.filter(
    (l) =>
      (l.pipeline_status === 'Proposal' || l.pipeline_status === 'Follow-Up Ongoing') &&
      l.offer_made === 'Yes'
  ).length;

  const historicalShowRatePct = setterTotals.showUpRatePct;
  const historicalOfferRatePct = closerTotals.offerRatePct;
  const historicalCloseRatePct = closerTotals.closeRateOnOffersPct ?? closerTotals.closeRatePct;
  const historicalAvgDealSize = closerTotals.avgDealSize;

  const totalActiveBooked = allEnrichedLeads
    .filter((l) => l.pipeline_status === 'Won' || l.pipeline_status === 'Deposit')
    .reduce((s, l) => s + (Number(l.total_deal_value) || 0), 0);
  const historicalCollectionRatePct = safeRate(financial.cashCollected, totalActiveBooked);

  const currentDeposits = allEnrichedLeads
    .filter((l) => l.pipeline_status === 'Deposit')
    .reduce((s, l) => s + (Number(l.deposit_amount) || 0), 0);

  const avgCommissionPct =
    allEnrichedLeads.length > 0
      ? allEnrichedLeads.reduce((s, l) => s + (Number(l.commission_pct) || 0), 0) / allEnrichedLeads.length
      : 10;

  const daysRemaining =
    settings.days_remaining_override !== null && settings.days_remaining_override !== undefined
      ? settings.days_remaining_override
      : getDaysRemainingInMonth();

  const useHist = settings.mode === 'historical';
  const baseShow = useHist ? historicalShowRatePct ?? settings.manual_show_rate : settings.manual_show_rate;
  const baseOffer = useHist ? historicalOfferRatePct ?? settings.manual_offer_rate : settings.manual_offer_rate;
  const baseClose = useHist ? historicalCloseRatePct ?? settings.manual_close_rate : settings.manual_close_rate;
  const baseDealSize = useHist
    ? historicalAvgDealSize ?? settings.manual_avg_deal_size
    : settings.manual_avg_deal_size;
  const baseCollection = useHist
    ? historicalCollectionRatePct ?? settings.manual_collection_rate
    : settings.manual_collection_rate;

  const buildScenario = (
    key: 'worst' | 'expected' | 'best',
    label: string,
    showRatePct: number,
    offerRatePct: number,
    closeRatePct: number,
    collectionRatePct: number
  ): ScenarioOutput => {
    const clamp = (n: number) => Math.max(0, Math.min(100, n));
    const sRate = clamp(showRatePct);
    const oRate = clamp(offerRatePct);
    const cRate = clamp(closeRatePct);
    const colRate = clamp(collectionRatePct);

    // Scheduled meetings -> Shows -> Offers -> Sales, plus open follow-up/proposal offers converting at close rate * 0.5
    const expectedShows = currentMeetingsScheduled * (sRate / 100);
    const expectedOffersFromMeetings = expectedShows * (oRate / 100);
    const salesFromMeetings = expectedOffersFromMeetings * (cRate / 100);
    const salesFromOpenOffers = openOpportunityDeals * (cRate / 100) * 0.5;

    const projectedAdditionalSales = Math.round((salesFromMeetings + salesFromOpenOffers) * 10) / 10;
    const projectedTotalSales = Math.round((financial.totalSales + projectedAdditionalSales) * 10) / 10;

    const projectedAdditionalBooked = Math.round(projectedAdditionalSales * baseDealSize);
    const projectedBookedDealValue = Math.round(financial.revenueGenerated + projectedAdditionalBooked);

    const cashFromOutstanding = financial.outstandingBalances * (colRate / 100);
    const cashFromNewSales = projectedAdditionalBooked * (colRate / 100);
    const projectedAdditionalCash = Math.round(cashFromOutstanding + cashFromNewSales);
    const projectedCashCollected = Math.round(financial.cashCollected + projectedAdditionalCash);
    const projectedNetRevenue = Math.round(projectedCashCollected - financial.refundsClawbacks);
    const projectedCommissionPayout = Math.round(
      financial.totalCommissionsEarned + projectedAdditionalCash * (avgCommissionPct / 100)
    );
    const projectedMonthEndRevenue = projectedNetRevenue;
    const projectedGoalCompletionPct = safeRate(projectedMonthEndRevenue, financial.revenueGoal);

    return {
      key,
      label,
      showRatePct: sRate,
      offerRatePct: oRate,
      closeRatePct: cRate,
      collectionRatePct: colRate,
      projectedAdditionalSales,
      projectedTotalSales,
      projectedAdditionalBooked,
      projectedBookedDealValue,
      projectedAdditionalCash,
      projectedCashCollected,
      projectedNetRevenue,
      projectedCommissionPayout,
      projectedMonthEndRevenue,
      projectedGoalCompletionPct,
    };
  };

  const worst = buildScenario(
    'worst',
    'Worst Case',
    useHist ? baseShow * 0.78 : settings.worst_show_rate,
    useHist ? baseOffer * 0.85 : settings.worst_offer_rate,
    useHist ? baseClose * 0.72 : settings.worst_close_rate,
    useHist ? baseCollection * 0.8 : settings.worst_collection_rate
  );

  const expected = buildScenario(
    'expected',
    'Expected Case',
    baseShow,
    baseOffer,
    baseClose,
    baseCollection
  );

  const best = buildScenario(
    'best',
    'Best Case',
    useHist ? Math.min(95, baseShow * 1.15) : settings.best_show_rate,
    useHist ? Math.min(95, baseOffer * 1.1) : settings.best_offer_rate,
    useHist ? Math.min(75, baseClose * 1.25) : settings.best_close_rate,
    useHist ? Math.min(100, baseCollection * 1.1) : settings.best_collection_rate
  );

  return {
    currentMeetingsScheduled,
    historicalShowRatePct,
    historicalOfferRatePct,
    historicalCloseRatePct,
    historicalAvgDealSize,
    historicalCollectionRatePct,
    currentDeposits,
    outstandingBalances: financial.outstandingBalances,
    currentBookedDealValue: financial.totalBookedDealValue,
    currentCashCollected: financial.cashCollected,
    currentNetRevenue: financial.netRevenue,
    currentCommissions: financial.totalCommissionsEarned,
    avgCommissionPct,
    daysRemaining,
    revenueGoal: financial.revenueGoal,
    scenarios: [worst, expected, best],
  };
}
