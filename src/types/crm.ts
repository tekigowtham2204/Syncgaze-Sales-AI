export type PipelineStatus =
  | 'New'
  | 'Proposal'
  | 'Deposit'
  | 'Follow-Up Ongoing'
  | 'Meeting Follow-Up'
  | 'Won'
  | 'Lost';

export const PIPELINE_STAGES: PipelineStatus[] = [
  'New',
  'Proposal',
  'Deposit',
  'Follow-Up Ongoing',
  'Meeting Follow-Up',
  'Won',
  'Lost',
];

export type MeetingStatus =
  | 'Show'
  | 'No-Show'
  | 'Rescheduled By Us'
  | 'Rescheduled By Them'
  | 'Cancel'
  | 'DQ';

export const MEETING_STATUSES: MeetingStatus[] = [
  'Show',
  'No-Show',
  'Rescheduled By Us',
  'Rescheduled By Them',
  'Cancel',
  'DQ',
];

export type LossReason =
  | 'Price'
  | 'Timing'
  | 'Partner / Spouse'
  | 'Competitor'
  | 'Ghosted'
  | 'Not Qualified';

export const LOSS_REASONS: LossReason[] = [
  'Price',
  'Timing',
  'Partner / Spouse',
  'Competitor',
  'Ghosted',
  'Not Qualified',
];

export const LEAD_SOURCES = [
  'Sellbird - OSM',
  'Sellbird - Direct Web',
  'Inbound Demo',
  'LinkedIn Outbound',
  'Paid Meta Ads',
  'Paid Google Ads',
  'Cold Call',
  'Referral',
  'Outbound',
];

export type OfferMade = 'Yes' | 'No';
export type SaleType = '1-Call Sale' | 'Follow-Up Sale';

export interface Setter {
  id: string;
  name: string;
  email: string;
  active: number;
  created_at: string;
}

export interface Closer {
  id: string;
  name: string;
  email: string;
  default_commission_pct: number;
  active: number;
  created_at: string;
}

export interface Lead {
  id: string;
  lead_name: string;
  company: string;
  email: string;
  phone: string;
  lead_source: string;
  setter_id: string | null;
  closer_id: string | null;
  pipeline_status: PipelineStatus;
  date_created: string;
  first_contact_at: string | null;
  date_meeting_booked: string | null;
  meeting_date: string | null;
  meeting_status: MeetingStatus | null;
  offer_made: OfferMade | null;
  sale_type: SaleType | null;
  deposit_amount: number;
  deposit_date: string | null;
  total_deal_value: number;
  cash_collected: number;
  date_paid_in_full: string | null;
  refund_amount: number;
  commission_pct: number;
  loss_reason: LossReason | null;
  last_touch_date: string | null;
  follow_up_notes: string;
  updated_at: string;
}

export interface DailyRepActivity {
  id: string;
  setter_id: string;
  activity_date: string;
  dials_dms_sent: number;
  conversations_started: number;
  meetings_booked: number;
  notes: string;
  updated_at: string;
}

export interface RevenueGoal {
  id: string;
  month_key: string;
  target_revenue: number;
  updated_at: string;
}

export interface PaymentRecord {
  id: string;
  lead_id: string;
  payment_type: 'Deposit' | 'Installment' | 'Paid in Full' | 'Refund / Clawback';
  amount: number;
  payment_date: string;
  notes: string;
  created_at: string;
}

export interface CommissionRecord {
  id: string;
  lead_id: string;
  closer_id: string | null;
  cash_collected: number;
  refund_amount: number;
  commission_pct: number;
  earnings: number;
  updated_at: string;
}

export interface ForecastSettings {
  id: string;
  mode: 'historical' | 'manual';
  days_remaining_override: number | null;
  manual_show_rate: number;
  manual_offer_rate: number;
  manual_close_rate: number;
  manual_avg_deal_size: number;
  manual_collection_rate: number;
  worst_show_rate: number;
  worst_offer_rate: number;
  worst_close_rate: number;
  worst_collection_rate: number;
  best_show_rate: number;
  best_offer_rate: number;
  best_close_rate: number;
  best_collection_rate: number;
  updated_at: string;
}

export interface ProspectCampaign {
  id: string;
  city: string;
  vertical: string;
  target_offer: string;
  source: string;
  discovered_count: number;
  qualified_count: number;
  created_at: string;
}

export interface Prospect {
  id: string;
  campaign_id: string | null;
  company_name: string;
  domain: string;
  website_url: string;
  phone: string;
  city: string;
  category: string;
  discovery_source: string;
  fit_score: number;
  recommended_offer: string;
  signals: string[];
  tech_stack: string[];
  decision_maker_name: string;
  decision_maker_title: string;
  email: string;
  email_status: 'published' | 'guess' | 'no-mx' | 'unverified';
  profile_summary: string;
  pushed_lead_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CrmState {
  setters: Setter[];
  closers: Closer[];
  leads: Lead[];
  dailyActivity: DailyRepActivity[];
  revenueGoals: RevenueGoal[];
  paymentRecords: PaymentRecord[];
  commissionRecords: CommissionRecord[];
  forecastSettings: ForecastSettings;
  prospectCampaigns: ProspectCampaign[];
  prospects: Prospect[];
}

export interface DashboardFilters {
  setterId: string;
  closerId: string;
  leadSource: string;
  dateFrom: string;
  dateTo: string;
}
