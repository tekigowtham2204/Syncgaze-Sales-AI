import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Closer,
  LEAD_SOURCES,
  Lead,
  LOSS_REASONS,
  LossReason,
  MEETING_STATUSES,
  MeetingStatus,
  OfferMade,
  PIPELINE_STAGES,
  PaymentRecord,
  PipelineStatus,
  SaleType,
  Setter,
} from '../types/crm';
import {
  computeBookingLagDays,
  computeDaysSinceDeposit,
  computeDaysSinceLastTouch,
  computeEarnings,
  computeSpeedToLeadMinutes,
  formatDays,
  formatMinutes,
  formatMoney,
  todayDateKey,
} from '../lib/calculations';

interface LeadModalProps {
  lead: Lead | null;
  allLeads: Lead[];
  setters: Setter[];
  closers: Closer[];
  payments: PaymentRecord[];
  initialStage?: PipelineStatus;
  onClose: () => void;
  onSave: (payload: Partial<Lead>, existingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onAddPayment: (
    leadId: string,
    payload: { payment_type: string; amount: number; payment_date: string; notes?: string }
  ) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onOpenExistingLead: (lead: Lead) => void;
}

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:${min}`;
}

function fromDatetimeLocal(val: string): string | null {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function normalizeEmail(e: string) {
  return e.trim().toLowerCase();
}

function normalizePhone(p: string) {
  const digits = p.replace(/\D/g, '');
  return digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
}

export const LeadModal: React.FC<LeadModalProps> = ({
  lead,
  allLeads,
  setters,
  closers,
  payments,
  initialStage = 'New',
  onClose,
  onSave,
  onDelete,
  onAddPayment,
  onDeletePayment,
  onOpenExistingLead,
}) => {
  const isEdit = Boolean(lead);

  const [leadName, setLeadName] = useState(lead?.lead_name || '');
  const [company, setCompany] = useState(lead?.company || '');
  const [email, setEmail] = useState(lead?.email || '');
  const [phone, setPhone] = useState(lead?.phone || '');
  const [leadSource, setLeadSource] = useState(lead?.lead_source || LEAD_SOURCES[0]);
  const [setterId, setSetterId] = useState(lead?.setter_id || setters[0]?.id || '');
  const [closerId, setCloserId] = useState(lead?.closer_id || '');
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatus>(
    lead?.pipeline_status || initialStage
  );

  const [firstContactLocal, setFirstContactLocal] = useState(
    toDatetimeLocal(lead?.first_contact_at)
  );
  const [dateMeetingBooked, setDateMeetingBooked] = useState(
    lead?.date_meeting_booked ? lead.date_meeting_booked.slice(0, 10) : ''
  );
  const [meetingDate, setMeetingDate] = useState(
    lead?.meeting_date ? lead.meeting_date.slice(0, 10) : ''
  );
  const [meetingStatus, setMeetingStatus] = useState<MeetingStatus | ''>(
    lead?.meeting_status || ''
  );
  const [offerMade, setOfferMade] = useState<OfferMade | ''>(lead?.offer_made || '');
  const [saleType, setSaleType] = useState<SaleType | ''>(lead?.sale_type || '');

  const [depositAmount, setDepositAmount] = useState(String(lead?.deposit_amount ?? 0));
  const [depositDate, setDepositDate] = useState(lead?.deposit_date ? lead.deposit_date.slice(0, 10) : '');
  const [totalDealValue, setTotalDealValue] = useState(String(lead?.total_deal_value ?? 0));
  const [cashCollected, setCashCollected] = useState(String(lead?.cash_collected ?? 0));
  const [datePaidInFull, setDatePaidInFull] = useState(
    lead?.date_paid_in_full ? lead.date_paid_in_full.slice(0, 10) : ''
  );
  const [refundAmount, setRefundAmount] = useState(String(lead?.refund_amount ?? 0));
  const [commissionPct, setCommissionPct] = useState(String(lead?.commission_pct ?? 10));

  const [lossReason, setLossReason] = useState<LossReason | ''>(lead?.loss_reason || '');
  const [lastTouchDate, setLastTouchDate] = useState(
    lead?.last_touch_date ? lead.last_touch_date.slice(0, 10) : todayDateKey()
  );
  const [followUpNotes, setFollowUpNotes] = useState(lead?.follow_up_notes || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Payment entry sub-form
  const [payType, setPayType] = useState<'Deposit' | 'Installment' | 'Paid in Full' | 'Refund / Clawback'>('Installment');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayDateKey());
  const [payNotes, setPayNotes] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  const duplicateMatch = useMemo(() => {
    const nEmail = normalizeEmail(email);
    const nPhone = normalizePhone(phone);
    for (const other of allLeads) {
      if (lead && other.id === lead.id) continue;
      if (nEmail && normalizeEmail(other.email) === nEmail) {
        return { field: 'email', lead: other };
      }
      if (nPhone && nPhone.length >= 7 && normalizePhone(other.phone) === nPhone) {
        return { field: 'phone', lead: other };
      }
    }
    return null;
  }, [allLeads, email, phone, lead]);

  const draftLead: Lead = useMemo(
    () => ({
      id: lead?.id || 'draft',
      lead_name: leadName,
      company,
      email,
      phone,
      lead_source: leadSource,
      setter_id: setterId || null,
      closer_id: closerId || null,
      pipeline_status: pipelineStatus,
      date_created: lead?.date_created || new Date().toISOString(),
      first_contact_at: fromDatetimeLocal(firstContactLocal),
      date_meeting_booked: dateMeetingBooked || null,
      meeting_date: meetingDate || null,
      meeting_status: (meetingStatus as MeetingStatus) || null,
      offer_made: (offerMade as OfferMade) || null,
      sale_type: (saleType as SaleType) || null,
      deposit_amount: Number(depositAmount) || 0,
      deposit_date: depositDate || null,
      total_deal_value: Number(totalDealValue) || 0,
      cash_collected: Number(cashCollected) || 0,
      date_paid_in_full: datePaidInFull || null,
      refund_amount: Number(refundAmount) || 0,
      commission_pct: Number(commissionPct) || 0,
      loss_reason: (lossReason as LossReason) || null,
      last_touch_date: lastTouchDate || null,
      follow_up_notes: followUpNotes,
      updated_at: new Date().toISOString(),
    }),
    [
      lead,
      leadName,
      company,
      email,
      phone,
      leadSource,
      setterId,
      closerId,
      pipelineStatus,
      firstContactLocal,
      dateMeetingBooked,
      meetingDate,
      meetingStatus,
      offerMade,
      saleType,
      depositAmount,
      depositDate,
      totalDealValue,
      cashCollected,
      datePaidInFull,
      refundAmount,
      commissionPct,
      lossReason,
      lastTouchDate,
      followUpNotes,
    ]
  );

  const speedToLead = computeSpeedToLeadMinutes(draftLead);
  const bookingLag = computeBookingLagDays(draftLead);
  const daysSinceTouch = computeDaysSinceLastTouch(draftLead);
  const daysSinceDep = computeDaysSinceDeposit(draftLead);
  const earnings = computeEarnings(draftLead);
  const outstanding = Math.max(0, (Number(totalDealValue) || 0) - (Number(cashCollected) || 0));

  const leadPayments = useMemo(
    () => (lead ? payments.filter((p) => p.lead_id === lead.id) : []),
    [payments, lead]
  );

  const handleCloserChange = (nextCloserId: string) => {
    setCloserId(nextCloserId);
    const c = closers.find((x) => x.id === nextCloserId);
    if (c && (!isEdit || Number(commissionPct) === 0 || Number(commissionPct) === 10 || Number(commissionPct) === 12)) {
      setCommissionPct(String(c.default_commission_pct));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!leadName.trim()) {
      setError('Lead Name is required.');
      return;
    }
    if (duplicateMatch) {
      setError(
        `Duplicate ${duplicateMatch.field} matches existing lead "${duplicateMatch.lead.lead_name}".`
      );
      return;
    }
    if (pipelineStatus === 'Lost' && !lossReason) {
      setError('Please select a Loss Reason before marking this lead as Lost.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          lead_name: leadName.trim(),
          company: company.trim(),
          email: email.trim(),
          phone: phone.trim(),
          lead_source: leadSource,
          setter_id: setterId || null,
          closer_id: closerId || null,
          pipeline_status: pipelineStatus,
          first_contact_at: fromDatetimeLocal(firstContactLocal),
          date_meeting_booked: dateMeetingBooked || null,
          meeting_date: meetingDate || null,
          meeting_status: (meetingStatus as MeetingStatus) || null,
          offer_made: (offerMade as OfferMade) || null,
          sale_type: (saleType as SaleType) || null,
          deposit_amount: Math.max(0, Number(depositAmount) || 0),
          deposit_date: depositDate || null,
          total_deal_value: Math.max(0, Number(totalDealValue) || 0),
          cash_collected: Math.max(0, Number(cashCollected) || 0),
          date_paid_in_full: datePaidInFull || null,
          refund_amount: Math.max(0, Number(refundAmount) || 0),
          commission_pct: Math.max(0, Number(commissionPct) || 0),
          loss_reason: (lossReason as LossReason) || null,
          last_touch_date: lastTouchDate || null,
          follow_up_notes: followUpNotes.trim(),
        },
        lead?.id
      );
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Failed to save lead.');
      setSaving(false);
    }
  };

  const handleRecordPayment = async () => {
    if (!lead) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setPayBusy(true);
    try {
      await onAddPayment(lead.id, {
        payment_type: payType,
        amount: amt,
        payment_date: payDate,
        notes: payNotes.trim(),
      });
      // Mirror updated totals locally right away
      if (payType === 'Deposit') {
        const nextDep = (Number(depositAmount) || 0) + amt;
        const nextCash = (Number(cashCollected) || 0) + amt;
        setDepositAmount(String(nextDep));
        setCashCollected(String(nextCash));
        if (!depositDate) setDepositDate(payDate);
      } else if (payType === 'Installment') {
        setCashCollected(String((Number(cashCollected) || 0) + amt));
      } else if (payType === 'Paid in Full') {
        setCashCollected(String((Number(cashCollected) || 0) + amt));
        setDatePaidInFull(payDate);
      } else if (payType === 'Refund / Clawback') {
        setRefundAmount(String((Number(refundAmount) || 0) + amt));
      }
      setPayAmount('');
      setPayNotes('');
    } finally {
      setPayBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold tracking-tight">
                {isEdit ? lead?.lead_name : 'Add New Lead'}
              </h2>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-slate-200">
                {pipelineStatus}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              {isEdit
                ? `Created ${new Date(lead!.date_created).toLocaleString()} · Single-Source-of-Truth Record`
                : 'Date Created and commission earnings calculate automatically'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live Telemetry Strip */}
        <div className="grid grid-cols-2 gap-2 border-b border-slate-200 bg-slate-50 px-6 py-2.5 sm:grid-cols-5">
          <div className="text-xs">
            <span className="text-slate-500">Speed to Lead: </span>
            <span className="font-mono font-semibold text-slate-900">{formatMinutes(speedToLead)}</span>
          </div>
          <div className="text-xs">
            <span className="text-slate-500">Booking Lag: </span>
            <span
              className={`font-mono font-semibold ${
                bookingLag !== null && bookingLag > 4 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {formatDays(bookingLag)}
            </span>
          </div>
          <div className="text-xs">
            <span className="text-slate-500">Since Deposit: </span>
            <span
              className={`font-mono font-semibold ${
                daysSinceDep !== null && daysSinceDep >= 14 && !datePaidInFull && outstanding > 0
                  ? 'text-red-600'
                  : 'text-slate-900'
              }`}
            >
              {formatDays(daysSinceDep)}
            </span>
          </div>
          <div className="text-xs">
            <span className="text-slate-500">Last Touch: </span>
            <span
              className={`font-mono font-semibold ${
                pipelineStatus === 'Follow-Up Ongoing' && daysSinceTouch !== null && daysSinceTouch >= 7
                  ? 'text-red-600'
                  : 'text-slate-900'
              }`}
            >
              {daysSinceTouch !== null ? `${daysSinceTouch}d ago` : 'N/A'}
            </span>
          </div>
          <div className="text-xs">
            <span className="text-slate-500">Earnings: </span>
            <span className="font-mono font-bold text-emerald-700">{formatMoney(earnings)}</span>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {duplicateMatch && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              <div className="flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>
                  Duplicate {duplicateMatch.field} detected with existing lead{' '}
                  <strong>{duplicateMatch.lead.lead_name}</strong> ({duplicateMatch.lead.company || 'No company'}).
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenExistingLead(duplicateMatch.lead)}
                className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white hover:bg-red-700"
              >
                Open Existing Lead
              </button>
            </div>
          )}

          {error && !duplicateMatch && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Contact & Ownership */}
          <section>
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <UserCheck className="h-3.5 w-3.5 text-blue-600" /> Contact Information & Ownership
            </h3>
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Lead Name *</label>
                <input
                  type="text"
                  required
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="e.g. Jordan Blake"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Company</label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Acme Corp"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Lead Source</label>
                <select
                  value={leadSource}
                  onChange={(e) => setLeadSource(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  {LEAD_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 234-5678"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Setter</label>
                  <select
                    value={setterId}
                    onChange={(e) => setSetterId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {setters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Closer</label>
                  <select
                    value={closerId}
                    onChange={(e) => handleCloserChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {closers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Stage, Timeline & Meeting */}
          <section className="border-t border-slate-100 pt-5">
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Calendar className="h-3.5 w-3.5 text-blue-600" /> Pipeline Stage, Timeline & Meeting
            </h3>
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Pipeline Stage</label>
                <select
                  value={pipelineStatus}
                  onChange={(e) => setPipelineStatus(e.target.value as PipelineStatus)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  {PIPELINE_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">First Contact Date & Time</label>
                <input
                  type="datetime-local"
                  value={firstContactLocal}
                  onChange={(e) => setFirstContactLocal(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Date Meeting Booked</label>
                <input
                  type="date"
                  value={dateMeetingBooked}
                  onChange={(e) => setDateMeetingBooked(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Date of Meeting</label>
                <input
                  type="date"
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Meeting Status</label>
                <select
                  value={meetingStatus}
                  onChange={(e) => setMeetingStatus(e.target.value as MeetingStatus | '')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Pending / Not Recorded</option>
                  {MEETING_STATUSES.map((ms) => (
                    <option key={ms} value={ms}>
                      {ms}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Offer Made</label>
                <select
                  value={offerMade}
                  onChange={(e) => setOfferMade(e.target.value as OfferMade | '')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Not Recorded</option>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Sale Type</label>
                <select
                  value={saleType}
                  onChange={(e) => setSaleType(e.target.value as SaleType | '')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="">N/A</option>
                  <option value="1-Call Sale">1-Call Sale</option>
                  <option value="Follow-Up Sale">Follow-Up Sale</option>
                </select>
              </div>
              <div>
                <label
                  className={`mb-1 block text-xs font-semibold ${
                    pipelineStatus === 'Lost' ? 'text-red-600' : 'text-slate-700'
                  }`}
                >
                  Loss Reason {pipelineStatus === 'Lost' ? '*' : ''}
                </label>
                <select
                  value={lossReason}
                  onChange={(e) => setLossReason(e.target.value as LossReason | '')}
                  className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                    pipelineStatus === 'Lost' && !lossReason
                      ? 'border-red-400 bg-red-50 focus:border-red-500'
                      : 'border-slate-300 bg-white focus:border-blue-500'
                  }`}
                >
                  <option value="">None</option>
                  {LOSS_REASONS.map((lr) => (
                    <option key={lr} value={lr}>
                      {lr}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Section 3: Deal Financials & Commission */}
          <section className="border-t border-slate-100 pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <DollarSign className="h-3.5 w-3.5 text-emerald-600" /> Deal Financials & Automated Commission
              </h3>
              <span className="text-xs text-slate-500">
                Formula: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">(Cash Collected - Refunds) × Comm %</code>
              </span>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Total Deal Value ($)</label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={totalDealValue}
                  onChange={(e) => setTotalDealValue(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Deposit Amount ($)</label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Deposit Date</label>
                <input
                  type="date"
                  value={depositDate}
                  onChange={(e) => setDepositDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Cash Collected ($)</label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={cashCollected}
                  onChange={(e) => setCashCollected(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Date Paid in Full</label>
                <input
                  type="date"
                  value={datePaidInFull}
                  onChange={(e) => setDatePaidInFull(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Refund / Clawback ($)</label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Commission %</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={commissionPct}
                  onChange={(e) => setCommissionPct(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                  Auto Earnings · Balance
                </span>
                <div className="mt-0.5 flex items-baseline justify-between font-mono">
                  <span className="text-sm font-bold text-emerald-800">{formatMoney(earnings)}</span>
                  <span className="text-xs text-slate-600">Bal: {formatMoney(outstanding)}</span>
                </div>
              </div>
            </div>

            {/* Payment Ledger for existing leads */}
            {isEdit && lead && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    Payment Records ({leadPayments.length})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Logging a payment updates Cash Collected, Refunds & Commissions automatically
                  </span>
                </div>
                {leadPayments.length > 0 && (
                  <div className="mb-3 max-h-28 space-y-1 overflow-y-auto">
                    {leadPayments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              p.payment_type === 'Refund / Clawback'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {p.payment_type}
                          </span>
                          <span className="font-mono font-semibold text-slate-900">
                            {formatMoney(p.amount)}
                          </span>
                          <span className="text-slate-500">{p.payment_date}</span>
                          {p.notes && <span className="text-slate-400">· {p.notes}</span>}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeletePayment(p.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete payment record"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid gap-2 sm:grid-cols-5">
                  <select
                    value={payType}
                    onChange={(e) => setPayType(e.target.value as typeof payType)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="Deposit">Deposit</option>
                    <option value="Installment">Installment</option>
                    <option value="Paid in Full">Paid in Full</option>
                    <option value="Refund / Clawback">Refund / Clawback</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    step="50"
                    placeholder="Amount ($)"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Note (optional)"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={payBusy || !payAmount}
                    onClick={handleRecordPayment}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" /> Log Payment
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Section 4: Follow-Up Tracking */}
          <section className="border-t border-slate-100 pt-5">
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Clock className="h-3.5 w-3.5 text-amber-600" /> Follow-Up Tracking
            </h3>
            <div className="grid gap-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Last Touch Date</label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={lastTouchDate}
                    onChange={(e) => setLastTouchDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setLastTouchDate(todayDateKey())}
                    className="shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Touch Today
                  </button>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">Follow-Up Notes</label>
                <textarea
                  rows={2}
                  value={followUpNotes}
                  onChange={(e) => setFollowUpNotes(e.target.value)}
                  placeholder="Next action, objections, decision timeline..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </section>
        </form>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <div>
            {isEdit && lead && onDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-red-700">Delete permanently?</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await onDelete(lead.id);
                      onClose();
                    }}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Yes, Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Lead
                </button>
              )
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving || Boolean(duplicateMatch)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Lead'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
