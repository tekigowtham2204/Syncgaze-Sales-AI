import { CrmState, ForecastSettings, Lead, PipelineStatus } from '../types/crm';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      duplicateLead?: Lead;
    };
    err.status = res.status;
    err.duplicateLead = data.duplicateLead;
    throw err;
  }
  return data as T;
}

export const api = {
  bootstrap: () => request<CrmState>('/api/bootstrap'),

  createLead: (payload: Partial<Lead>) =>
    request<{ lead: Lead; state: CrmState }>('/api/leads', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLead: (id: string, payload: Partial<Lead>) =>
    request<{ lead: Lead; state: CrmState }>(`/api/leads/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  moveLeadStage: (id: string, pipeline_status: PipelineStatus, loss_reason?: string | null) =>
    request<{ lead: Lead; state: CrmState }>(`/api/leads/${id}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ pipeline_status, loss_reason }),
    }),

  deleteLead: (id: string) =>
    request<{ state: CrmState }>(`/api/leads/${id}`, { method: 'DELETE' }),

  addPayment: (
    leadId: string,
    payload: { payment_type: string; amount: number; payment_date: string; notes?: string }
  ) =>
    request<{ state: CrmState }>(`/api/leads/${leadId}/payments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deletePayment: (paymentId: string) =>
    request<{ state: CrmState }>(`/api/payments/${paymentId}`, { method: 'DELETE' }),

  createSetter: (payload: { name: string; email?: string }) =>
    request<{ state: CrmState }>('/api/setters', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSetter: (id: string, payload: { name: string; email?: string }) =>
    request<{ state: CrmState }>(`/api/setters/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  createCloser: (payload: { name: string; email?: string; default_commission_pct: number }) =>
    request<{ state: CrmState }>('/api/closers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCloser: (id: string, payload: { name: string; email?: string; default_commission_pct: number }) =>
    request<{ state: CrmState }>(`/api/closers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  runProspecting: (payload: {
    city: string;
    vertical: string;
    targetOffer: string;
    limit?: number;
  }) =>
    request<{
      campaignId: string;
      city: string;
      discoveredCount: number;
      qualifiedCount: number;
      state: CrmState;
    }>('/api/prospecting/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  profileSingleUrl: (payload: {
    website_url: string;
    company_name?: string;
    city?: string;
    targetOffer?: string;
  }) =>
    request<{ prospectId: string; state: CrmState }>('/api/prospects/add-url', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  pushProspect: (
    id: string,
    payload: { setter_id?: string; closer_id?: string; deal_value?: number }
  ) =>
    request<{ lead: Lead; state: CrmState }>(`/api/prospects/${id}/push`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  pushProspectsBatch: (payload: {
    prospectIds: string[];
    setter_id?: string;
    closer_id?: string;
  }) =>
    request<{ pushed: number; skipped: number; state: CrmState }>('/api/prospects/push-batch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteProspect: (id: string) =>
    request<{ state: CrmState }>(`/api/prospects/${id}`, { method: 'DELETE' }),

  saveDailyActivity: (payload: {
    setter_id: string;
    activity_date: string;
    dials_dms_sent: number;
    conversations_started: number;
    meetings_booked: number;
    notes?: string;
  }) =>
    request<{ state: CrmState }>('/api/activity', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteDailyActivity: (id: string) =>
    request<{ state: CrmState }>(`/api/activity/${id}`, { method: 'DELETE' }),

  saveRevenueGoal: (month_key: string, target_revenue: number) =>
    request<{ state: CrmState }>('/api/goals', {
      method: 'PUT',
      body: JSON.stringify({ month_key, target_revenue }),
    }),

  saveForecastSettings: (settings: Partial<ForecastSettings>) =>
    request<{ state: CrmState }>('/api/forecast-settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  resetDemo: () =>
    request<{ state: CrmState }>('/api/reset-demo', { method: 'POST' }),
};
