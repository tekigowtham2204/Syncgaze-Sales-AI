import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  db,
  initSchema,
  normalizeEmail,
  normalizePhone,
  syncCommissionForLead,
} from './db.js';
import { seedDatabase } from './seed.js';
import {
  normalizeDomain,
  profileAndEnrichCandidate,
  runSellbirdProspecting,
  scoreProspectForSyncGaze,
  VERTICAL_OSM_FILTERS,
} from './prospecting/engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initSchema();
seedDatabase({ force: false });

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

const VALID_STAGES = new Set([
  'New',
  'Proposal',
  'Deposit',
  'Follow-Up Ongoing',
  'Meeting Follow-Up',
  'Won',
  'Lost',
]);

const VALID_LOSS_REASONS = new Set([
  'Price',
  'Timing',
  'Partner / Spouse',
  'Competitor',
  'Ghosted',
  'Not Qualified',
]);

function getBootstrapPayload() {
  const setters = db.prepare('SELECT * FROM setters ORDER BY name ASC').all();
  const closers = db.prepare('SELECT * FROM closers ORDER BY name ASC').all();
  const leads = db.prepare('SELECT * FROM leads ORDER BY date_created DESC').all();
  const dailyActivity = db
    .prepare('SELECT * FROM daily_rep_activity ORDER BY activity_date DESC, setter_id ASC')
    .all();
  const revenueGoals = db.prepare('SELECT * FROM revenue_goals ORDER BY month_key DESC').all();
  const paymentRecords = db
    .prepare('SELECT * FROM payment_records ORDER BY payment_date DESC, created_at DESC')
    .all();
  const commissionRecords = db.prepare('SELECT * FROM commission_records').all();
  const forecastSettings = db
    .prepare("SELECT * FROM forecast_settings WHERE id = 'default'")
    .get();
  const prospectCampaigns = db
    .prepare('SELECT * FROM prospect_campaigns ORDER BY created_at DESC LIMIT 25')
    .all();
  const prospects = db
    .prepare('SELECT * FROM prospects ORDER BY fit_score DESC, created_at DESC')
    .all()
    .map((p) => ({
      ...p,
      signals: JSON.parse(p.signals_json || '[]'),
      tech_stack: JSON.parse(p.tech_stack_json || '[]'),
    }));

  return {
    setters,
    closers,
    leads,
    dailyActivity,
    revenueGoals,
    paymentRecords,
    commissionRecords,
    forecastSettings,
    prospectCampaigns,
    prospects,
  };
}

function findDuplicateLead({ email, phone, excludeId = null }) {
  const normEmail = normalizeEmail(email);
  const normPhone = normalizePhone(phone);
  const rows = db.prepare('SELECT id, lead_name, company, email, phone FROM leads').all();

  for (const row of rows) {
    if (excludeId && row.id === excludeId) continue;
    if (normEmail && normalizeEmail(row.email) === normEmail) {
      return { reason: 'email', lead: row };
    }
    if (normPhone && normPhone.length >= 7 && normalizePhone(row.phone) === normPhone) {
      return { reason: 'phone', lead: row };
    }
  }
  return null;
}

function syncPaymentsSummaryForLead(leadId) {
  const payments = db
    .prepare('SELECT * FROM payment_records WHERE lead_id = ? ORDER BY payment_date ASC, created_at ASC')
    .all(leadId);
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId);
  if (!lead) return;

  let depositAmount = 0;
  let cashCollected = 0;
  let refundAmount = 0;
  let depositDate = lead.deposit_date || null;
  let paidInFullDate = lead.date_paid_in_full || null;

  for (const p of payments) {
    const amt = Number(p.amount) || 0;
    if (p.payment_type === 'Deposit') {
      depositAmount += amt;
      cashCollected += amt;
      if (!depositDate) depositDate = p.payment_date;
    } else if (p.payment_type === 'Installment') {
      cashCollected += amt;
    } else if (p.payment_type === 'Paid in Full') {
      cashCollected += amt;
      paidInFullDate = p.payment_date;
    } else if (p.payment_type === 'Refund / Clawback') {
      refundAmount += amt;
    }
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE leads
    SET deposit_amount = ?, deposit_date = ?, cash_collected = ?, date_paid_in_full = ?, refund_amount = ?, updated_at = ?
    WHERE id = ?
  `).run(depositAmount, depositDate, cashCollected, paidInFullDate, refundAmount, now, leadId);

  const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId);
  syncCommissionForLead(updated);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/bootstrap', (_req, res) => {
  res.json(getBootstrapPayload());
});

// LEADS CRUD
app.post('/api/leads', (req, res) => {
  const b = req.body || {};
  const leadName = String(b.lead_name || '').trim();
  if (!leadName) {
    return res.status(400).json({ error: 'Lead Name is required.' });
  }

  const pipelineStatus = b.pipeline_status || 'New';
  if (!VALID_STAGES.has(pipelineStatus)) {
    return res.status(400).json({ error: 'Invalid pipeline status.' });
  }
  if (pipelineStatus === 'Lost' && !VALID_LOSS_REASONS.has(b.loss_reason)) {
    return res.status(400).json({ error: 'A valid Loss Reason is required when marking a lead Lost.' });
  }

  const dup = findDuplicateLead({ email: b.email, phone: b.phone });
  if (dup) {
    return res.status(409).json({
      error: `Duplicate lead detected matching ${dup.reason}: ${dup.lead.lead_name} (${dup.lead.company || dup.lead.email || dup.lead.phone}).`,
      duplicateLead: dup.lead,
    });
  }

  const id = `lead-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  let commissionPct = Number(b.commission_pct);
  if (Number.isNaN(commissionPct) || b.commission_pct === undefined || b.commission_pct === '') {
    if (b.closer_id) {
      const closer = db.prepare('SELECT default_commission_pct FROM closers WHERE id = ?').get(b.closer_id);
      commissionPct = closer ? Number(closer.default_commission_pct) : 10;
    } else {
      commissionPct = 10;
    }
  }

  const depositAmt = Math.max(0, Number(b.deposit_amount) || 0);
  const totalDealValue = Math.max(0, Number(b.total_deal_value) || 0);
  const cashCollected = Math.max(0, Number(b.cash_collected) || 0);
  const refundAmount = Math.max(0, Number(b.refund_amount) || 0);
  const depositDate = b.deposit_date || (depositAmt > 0 ? today : null);

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO leads (
        id, lead_name, company, email, phone, lead_source, setter_id, closer_id,
        pipeline_status, date_created, first_contact_at, date_meeting_booked, meeting_date,
        meeting_status, offer_made, sale_type, deposit_amount, deposit_date, total_deal_value,
        cash_collected, date_paid_in_full, refund_amount, commission_pct, loss_reason,
        last_touch_date, follow_up_notes, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?
      )
    `).run(
      id,
      leadName,
      String(b.company || '').trim(),
      String(b.email || '').trim(),
      String(b.phone || '').trim(),
      String(b.lead_source || 'Outbound').trim(),
      b.setter_id || null,
      b.closer_id || null,
      pipelineStatus,
      b.date_created || now,
      b.first_contact_at || null,
      b.date_meeting_booked || null,
      b.meeting_date || null,
      b.meeting_status || null,
      b.offer_made || null,
      b.sale_type || null,
      depositAmt,
      depositDate,
      totalDealValue,
      cashCollected,
      b.date_paid_in_full || null,
      refundAmount,
      commissionPct,
      pipelineStatus === 'Lost' ? b.loss_reason : b.loss_reason || null,
      b.last_touch_date || today,
      String(b.follow_up_notes || '').trim(),
      now
    );

    const created = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
    syncCommissionForLead(created);

    if (depositAmt > 0) {
      db.prepare(`
        INSERT INTO payment_records (id, lead_id, payment_type, amount, payment_date, notes, created_at)
        VALUES (?, ?, 'Deposit', ?, ?, 'Initial deposit', ?)
      `).run(`pay-${crypto.randomUUID().slice(0, 8)}`, id, depositAmt, depositDate || today, now);
    }
    if (cashCollected > depositAmt) {
      const pType = b.date_paid_in_full || (totalDealValue > 0 && cashCollected >= totalDealValue)
        ? 'Paid in Full'
        : 'Installment';
      db.prepare(`
        INSERT INTO payment_records (id, lead_id, payment_type, amount, payment_date, notes, created_at)
        VALUES (?, ?, ?, ?, ?, 'Recorded on lead creation', ?)
      `).run(
        `pay-${crypto.randomUUID().slice(0, 8)}`,
        id,
        pType,
        cashCollected - depositAmt,
        b.date_paid_in_full || today,
        now
      );
    }
    if (refundAmount > 0) {
      db.prepare(`
        INSERT INTO payment_records (id, lead_id, payment_type, amount, payment_date, notes, created_at)
        VALUES (?, ?, 'Refund / Clawback', ?, ?, 'Recorded on lead creation', ?)
      `).run(`pay-${crypto.randomUUID().slice(0, 8)}`, id, refundAmount, today, now);
    }
    db.exec('COMMIT');
    res.status(201).json({ lead: created, state: getBootstrapPayload() });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/leads/:id', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Lead not found.' });
  }

  const b = req.body || {};
  const leadName = String(b.lead_name ?? existing.lead_name).trim();
  if (!leadName) {
    return res.status(400).json({ error: 'Lead Name is required.' });
  }

  const pipelineStatus = b.pipeline_status ?? existing.pipeline_status;
  if (!VALID_STAGES.has(pipelineStatus)) {
    return res.status(400).json({ error: 'Invalid pipeline status.' });
  }
  const lossReason = b.loss_reason !== undefined ? b.loss_reason : existing.loss_reason;
  if (pipelineStatus === 'Lost' && !VALID_LOSS_REASONS.has(lossReason)) {
    return res.status(400).json({ error: 'Loss Reason is required when marking a lead Lost.' });
  }

  const nextEmail = b.email !== undefined ? String(b.email).trim() : existing.email;
  const nextPhone = b.phone !== undefined ? String(b.phone).trim() : existing.phone;
  const dup = findDuplicateLead({ email: nextEmail, phone: nextPhone, excludeId: id });
  if (dup) {
    return res.status(409).json({
      error: `Duplicate lead detected matching ${dup.reason}: ${dup.lead.lead_name} (${dup.lead.company || dup.lead.email || dup.lead.phone}).`,
      duplicateLead: dup.lead,
    });
  }

  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const depositAmt = Math.max(0, Number(b.deposit_amount ?? existing.deposit_amount) || 0);
  const totalDealValue = Math.max(0, Number(b.total_deal_value ?? existing.total_deal_value) || 0);
  const cashCollected = Math.max(0, Number(b.cash_collected ?? existing.cash_collected) || 0);
  const refundAmount = Math.max(0, Number(b.refund_amount ?? existing.refund_amount) || 0);
  const commissionPct = Math.max(0, Number(b.commission_pct ?? existing.commission_pct) || 0);
  const depositDate =
    b.deposit_date !== undefined
      ? b.deposit_date || null
      : existing.deposit_date || (depositAmt > 0 ? today : null);

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE leads SET
        lead_name = ?, company = ?, email = ?, phone = ?, lead_source = ?,
        setter_id = ?, closer_id = ?, pipeline_status = ?,
        date_created = ?, first_contact_at = ?, date_meeting_booked = ?, meeting_date = ?,
        meeting_status = ?, offer_made = ?, sale_type = ?,
        deposit_amount = ?, deposit_date = ?, total_deal_value = ?, cash_collected = ?,
        date_paid_in_full = ?, refund_amount = ?, commission_pct = ?,
        loss_reason = ?, last_touch_date = ?, follow_up_notes = ?, updated_at = ?
      WHERE id = ?
    `).run(
      leadName,
      String(b.company ?? existing.company).trim(),
      nextEmail,
      nextPhone,
      String(b.lead_source ?? existing.lead_source).trim(),
      b.setter_id !== undefined ? b.setter_id || null : existing.setter_id,
      b.closer_id !== undefined ? b.closer_id || null : existing.closer_id,
      pipelineStatus,
      b.date_created ?? existing.date_created,
      b.first_contact_at !== undefined ? b.first_contact_at || null : existing.first_contact_at,
      b.date_meeting_booked !== undefined ? b.date_meeting_booked || null : existing.date_meeting_booked,
      b.meeting_date !== undefined ? b.meeting_date || null : existing.meeting_date,
      b.meeting_status !== undefined ? b.meeting_status || null : existing.meeting_status,
      b.offer_made !== undefined ? b.offer_made || null : existing.offer_made,
      b.sale_type !== undefined ? b.sale_type || null : existing.sale_type,
      depositAmt,
      depositDate,
      totalDealValue,
      cashCollected,
      b.date_paid_in_full !== undefined ? b.date_paid_in_full || null : existing.date_paid_in_full,
      refundAmount,
      commissionPct,
      pipelineStatus === 'Lost' ? lossReason : lossReason || null,
      b.last_touch_date !== undefined ? b.last_touch_date || null : existing.last_touch_date,
      String(b.follow_up_notes ?? existing.follow_up_notes).trim(),
      now,
      id
    );

    const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
    syncCommissionForLead(updated);
    db.exec('COMMIT');
    res.json({ lead: updated, state: getBootstrapPayload() });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/leads/:id/stage', (req, res) => {
  const { id } = req.params;
  const { pipeline_status, loss_reason } = req.body || {};
  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Lead not found.' });
  if (!VALID_STAGES.has(pipeline_status)) {
    return res.status(400).json({ error: 'Invalid pipeline status.' });
  }
  const finalLossReason = pipeline_status === 'Lost' ? (loss_reason || existing.loss_reason) : existing.loss_reason;
  if (pipeline_status === 'Lost' && !VALID_LOSS_REASONS.has(finalLossReason)) {
    return res.status(400).json({ error: 'Loss Reason is required when moving a lead to Lost.' });
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE leads SET pipeline_status = ?, loss_reason = ?, updated_at = ? WHERE id = ?
  `).run(pipeline_status, finalLossReason || null, now, id);

  const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  syncCommissionForLead(updated);
  res.json({ lead: updated, state: getBootstrapPayload() });
});

app.delete('/api/leads/:id', (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM leads WHERE id = ?').run(id);
  res.json({ state: getBootstrapPayload() });
});

// PAYMENTS
app.post('/api/leads/:id/payments', (req, res) => {
  const { id } = req.params;
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  if (!lead) return res.status(404).json({ error: 'Lead not found.' });

  const { payment_type, amount, payment_date, notes } = req.body || {};
  const validTypes = new Set(['Deposit', 'Installment', 'Paid in Full', 'Refund / Clawback']);
  if (!validTypes.has(payment_type)) {
    return res.status(400).json({ error: 'Invalid payment type.' });
  }
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    return res.status(400).json({ error: 'Payment amount must be greater than 0.' });
  }

  const now = new Date().toISOString();
  const pDate = payment_date || now.slice(0, 10);

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO payment_records (id, lead_id, payment_type, amount, payment_date, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(`pay-${crypto.randomUUID().slice(0, 8)}`, id, payment_type, amt, pDate, String(notes || '').trim(), now);
    syncPaymentsSummaryForLead(id);
    db.exec('COMMIT');
    res.status(201).json({ state: getBootstrapPayload() });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/payments/:paymentId', (req, res) => {
  const { paymentId } = req.params;
  const payment = db.prepare('SELECT * FROM payment_records WHERE id = ?').get(paymentId);
  if (!payment) return res.status(404).json({ error: 'Payment not found.' });

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM payment_records WHERE id = ?').run(paymentId);
    syncPaymentsSummaryForLead(payment.lead_id);
    db.exec('COMMIT');
    res.json({ state: getBootstrapPayload() });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

// SETTERS & CLOSERS
app.post('/api/setters', (req, res) => {
  const { name, email } = req.body || {};
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Setter name required.' });
  const id = `set-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare('INSERT INTO setters (id, name, email, active, created_at) VALUES (?, ?, ?, 1, ?)').run(
    id,
    String(name).trim(),
    String(email || '').trim(),
    new Date().toISOString()
  );
  res.status(201).json({ state: getBootstrapPayload() });
});

app.put('/api/setters/:id', (req, res) => {
  const { name, email } = req.body || {};
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Setter name required.' });
  db.prepare('UPDATE setters SET name = ?, email = ? WHERE id = ?').run(
    String(name).trim(),
    String(email || '').trim(),
    req.params.id
  );
  res.json({ state: getBootstrapPayload() });
});

app.post('/api/closers', (req, res) => {
  const { name, email, default_commission_pct } = req.body || {};
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Closer name required.' });
  const id = `cls-${crypto.randomUUID().slice(0, 8)}`;
  const pct = Number(default_commission_pct);
  db.prepare(
    'INSERT INTO closers (id, name, email, default_commission_pct, active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
  ).run(
    id,
    String(name).trim(),
    String(email || '').trim(),
    Number.isFinite(pct) ? pct : 10,
    new Date().toISOString()
  );
  res.status(201).json({ state: getBootstrapPayload() });
});

app.put('/api/closers/:id', (req, res) => {
  const { name, email, default_commission_pct } = req.body || {};
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Closer name required.' });
  const pct = Number(default_commission_pct);
  db.prepare('UPDATE closers SET name = ?, email = ?, default_commission_pct = ? WHERE id = ?').run(
    String(name).trim(),
    String(email || '').trim(),
    Number.isFinite(pct) ? pct : 10,
    req.params.id
  );
  res.json({ state: getBootstrapPayload() });
});

// DAILY ACTIVITY
app.post('/api/activity', (req, res) => {
  const { setter_id, activity_date, dials_dms_sent, conversations_started, meetings_booked, notes } =
    req.body || {};
  if (!setter_id || !activity_date) {
    return res.status(400).json({ error: 'Setter and activity date are required.' });
  }
  const dials = Math.max(0, parseInt(dials_dms_sent, 10) || 0);
  const convos = Math.max(0, parseInt(conversations_started, 10) || 0);
  const booked = Math.max(0, parseInt(meetings_booked, 10) || 0);
  const now = new Date().toISOString();

  const existing = db
    .prepare('SELECT id FROM daily_rep_activity WHERE setter_id = ? AND activity_date = ?')
    .get(setter_id, activity_date);

  if (existing) {
    db.prepare(`
      UPDATE daily_rep_activity
      SET dials_dms_sent = ?, conversations_started = ?, meetings_booked = ?, notes = ?, updated_at = ?
      WHERE id = ?
    `).run(dials, convos, booked, String(notes || '').trim(), now, existing.id);
  } else {
    db.prepare(`
      INSERT INTO daily_rep_activity (id, setter_id, activity_date, dials_dms_sent, conversations_started, meetings_booked, notes, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `act-${crypto.randomUUID().slice(0, 8)}`,
      setter_id,
      activity_date,
      dials,
      convos,
      booked,
      String(notes || '').trim(),
      now
    );
  }
  res.json({ state: getBootstrapPayload() });
});

app.delete('/api/activity/:id', (req, res) => {
  db.prepare('DELETE FROM daily_rep_activity WHERE id = ?').run(req.params.id);
  res.json({ state: getBootstrapPayload() });
});

// REVENUE GOALS
app.put('/api/goals', (req, res) => {
  const { month_key, target_revenue } = req.body || {};
  if (!month_key) return res.status(400).json({ error: 'Month key is required.' });
  const target = Math.max(0, Number(target_revenue) || 0);
  const now = new Date().toISOString();

  const existing = db.prepare('SELECT id FROM revenue_goals WHERE month_key = ?').get(month_key);
  if (existing) {
    db.prepare('UPDATE revenue_goals SET target_revenue = ?, updated_at = ? WHERE month_key = ?').run(
      target,
      now,
      month_key
    );
  } else {
    db.prepare('INSERT INTO revenue_goals (id, month_key, target_revenue, updated_at) VALUES (?, ?, ?, ?)').run(
      `goal-${month_key}`,
      month_key,
      target,
      now
    );
  }
  res.json({ state: getBootstrapPayload() });
});

// FORECAST SETTINGS
app.put('/api/forecast-settings', (req, res) => {
  const b = req.body || {};
  const existing = db.prepare("SELECT * FROM forecast_settings WHERE id = 'default'").get();
  if (!existing) return res.status(404).json({ error: 'Forecast settings not found.' });

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE forecast_settings SET
      mode = ?,
      days_remaining_override = ?,
      manual_show_rate = ?,
      manual_offer_rate = ?,
      manual_close_rate = ?,
      manual_avg_deal_size = ?,
      manual_collection_rate = ?,
      worst_show_rate = ?,
      worst_offer_rate = ?,
      worst_close_rate = ?,
      worst_collection_rate = ?,
      best_show_rate = ?,
      best_offer_rate = ?,
      best_close_rate = ?,
      best_collection_rate = ?,
      updated_at = ?
    WHERE id = 'default'
  `).run(
    b.mode === 'manual' ? 'manual' : 'historical',
    b.days_remaining_override === null || b.days_remaining_override === '' || b.days_remaining_override === undefined
      ? null
      : Math.max(0, parseInt(b.days_remaining_override, 10) || 0),
    Number(b.manual_show_rate ?? existing.manual_show_rate),
    Number(b.manual_offer_rate ?? existing.manual_offer_rate),
    Number(b.manual_close_rate ?? existing.manual_close_rate),
    Number(b.manual_avg_deal_size ?? existing.manual_avg_deal_size),
    Number(b.manual_collection_rate ?? existing.manual_collection_rate),
    Number(b.worst_show_rate ?? existing.worst_show_rate),
    Number(b.worst_offer_rate ?? existing.worst_offer_rate),
    Number(b.worst_close_rate ?? existing.worst_close_rate),
    Number(b.worst_collection_rate ?? existing.worst_collection_rate),
    Number(b.best_show_rate ?? existing.best_show_rate),
    Number(b.best_offer_rate ?? existing.best_offer_rate),
    Number(b.best_close_rate ?? existing.best_close_rate),
    Number(b.best_collection_rate ?? existing.best_collection_rate),
    now
  );
  res.json({ state: getBootstrapPayload() });
});

app.post('/api/reset-demo', (_req, res) => {
  seedDatabase({ force: true });
  res.json({ state: getBootstrapPayload() });
});

// SELLBIRD LEAD DISCOVERY, PROFILING & ENRICHMENT ROUTES
function upsertProspectRecord(item, campaignId) {
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id, pushed_lead_id FROM prospects WHERE domain = ?').get(item.domain);
  if (existing) {
    db.prepare(`
      UPDATE prospects SET
        campaign_id = ?, company_name = ?, website_url = ?, phone = ?, city = ?, category = ?,
        discovery_source = ?, fit_score = ?, recommended_offer = ?, signals_json = ?, tech_stack_json = ?,
        decision_maker_name = ?, decision_maker_title = ?, email = ?, email_status = ?, profile_summary = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      campaignId,
      item.company_name,
      item.website_url,
      item.phone || '',
      item.city || '',
      item.category || '',
      item.discovery_source || 'Sellbird - OSM',
      item.fit_score,
      item.recommended_offer,
      JSON.stringify(item.signals || []),
      JSON.stringify(item.tech_stack || []),
      item.decision_maker_name || '',
      item.decision_maker_title || '',
      item.email || '',
      item.email_status || 'unverified',
      item.profile_summary || '',
      now,
      existing.id
    );
    return existing.id;
  } else {
    const id = `pros-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO prospects (
        id, campaign_id, company_name, domain, website_url, phone, city, category,
        discovery_source, fit_score, recommended_offer, signals_json, tech_stack_json,
        decision_maker_name, decision_maker_title, email, email_status, profile_summary,
        pushed_lead_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
    `).run(
      id,
      campaignId,
      item.company_name,
      item.domain,
      item.website_url,
      item.phone || '',
      item.city || '',
      item.category || '',
      item.discovery_source || 'Sellbird - OSM',
      item.fit_score,
      item.recommended_offer,
      JSON.stringify(item.signals || []),
      JSON.stringify(item.tech_stack || []),
      item.decision_maker_name || '',
      item.decision_maker_title || '',
      item.email || '',
      item.email_status || 'unverified',
      item.profile_summary || '',
      now,
      now
    );
    return id;
  }
}

function defaultDealValueForOffer(offer) {
  if (offer === 'SyncGaze Workspace Suite') return 25000;
  if (offer === 'AI Agents & Automation') return 75000;
  return 150000;
}

function pushProspectToLeads(prospect, { setterId, closerId, dealValue }) {
  const dup = findDuplicateLead({ email: prospect.email, phone: prospect.phone });
  if (dup) {
    return { skipped: true, reason: `Duplicate ${dup.reason}: ${dup.lead.lead_name}` };
  }
  if (prospect.pushed_lead_id) {
    const existingLead = db.prepare('SELECT id FROM leads WHERE id = ?').get(prospect.pushed_lead_id);
    if (existingLead) {
      return { skipped: true, reason: 'Already pushed to Kanban' };
    }
  }

  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const leadId = `lead-${crypto.randomUUID().slice(0, 8)}`;
  const leadName = prospect.decision_maker_name
    ? `${prospect.decision_maker_name}${prospect.decision_maker_title ? ` (${prospect.decision_maker_title})` : ''}`
    : `${prospect.company_name} Team`;

  let commPct = 10;
  if (closerId) {
    const c = db.prepare('SELECT default_commission_pct FROM closers WHERE id = ?').get(closerId);
    if (c) commPct = Number(c.default_commission_pct) || 10;
  }

  const signals = JSON.parse(prospect.signals_json || '[]');
  const note = [
    `[SyncGaze Offer: ${prospect.recommended_offer}] Fit Score: ${prospect.fit_score}/100`,
    `Website: ${prospect.website_url} | City: ${prospect.city || 'India'}`,
    signals.length > 0 ? `Signals: ${signals.join(', ')}` : null,
    prospect.profile_summary ? `Profile: ${prospect.profile_summary}` : null,
    `Email verification: ${prospect.email_status}`,
  ]
    .filter(Boolean)
    .join('\n');

  const val = Number.isFinite(Number(dealValue)) && Number(dealValue) > 0
    ? Number(dealValue)
    : defaultDealValueForOffer(prospect.recommended_offer);

  db.prepare(`
    INSERT INTO leads (
      id, lead_name, company, email, phone, lead_source, setter_id, closer_id,
      pipeline_status, date_created, first_contact_at, date_meeting_booked, meeting_date,
      meeting_status, offer_made, sale_type, deposit_amount, deposit_date, total_deal_value,
      cash_collected, date_paid_in_full, refund_amount, commission_pct, loss_reason,
      last_touch_date, follow_up_notes, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      'New', ?, NULL, NULL, NULL,
      NULL, NULL, NULL, 0, NULL, ?,
      0, NULL, 0, ?, NULL,
      ?, ?, ?
    )
  `).run(
    leadId,
    leadName,
    prospect.company_name,
    prospect.email || '',
    prospect.phone || '',
    prospect.discovery_source || 'Sellbird - OSM',
    setterId || null,
    closerId || null,
    now,
    val,
    commPct,
    today,
    note,
    now
  );

  const created = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId);
  syncCommissionForLead(created);
  db.prepare('UPDATE prospects SET pushed_lead_id = ?, updated_at = ? WHERE id = ?').run(
    leadId,
    now,
    prospect.id
  );
  return { skipped: false, lead: created };
}

app.get('/api/prospecting/presets', (_req, res) => {
  res.json({
    verticals: Object.entries(VERTICAL_OSM_FILTERS).map(([id, v]) => ({ id, label: v.label })),
  });
});

app.post('/api/prospecting/run', async (req, res) => {
  const { city = 'Bengaluru', vertical = 'it_software', targetOffer = 'all', limit = 15 } = req.body || {};
  try {
    const out = await runSellbirdProspecting({ city, vertical, targetOffer, limit });
    const campId = `camp-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO prospect_campaigns (id, city, vertical, target_offer, source, discovered_count, qualified_count, created_at)
        VALUES (?, ?, ?, ?, 'Sellbird - OSM + Web Profile', ?, ?, ?)
      `).run(campId, out.cityLabel, vertical, targetOffer, out.discoveredCount, out.qualified.length, now);

      for (const item of out.qualified) {
        upsertProspectRecord(item, campId);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({
      campaignId: campId,
      city: out.cityLabel,
      discoveredCount: out.discoveredCount,
      qualifiedCount: out.qualified.length,
      state: getBootstrapPayload(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Prospecting run failed.' });
  }
});

app.post('/api/prospects/add-url', async (req, res) => {
  const { website_url, company_name, city = 'India', category = 'Custom URL', targetOffer = 'all' } = req.body || {};
  const domain = normalizeDomain(website_url);
  if (!domain) {
    return res.status(400).json({ error: 'Valid website URL or domain is required.' });
  }

  try {
    const candidate = {
      company_name: String(company_name || domain.split('.')[0]).trim(),
      domain,
      website_url: String(website_url).startsWith('http') ? website_url : `https://${domain}`,
      phone: '',
      osm_email: '',
      city,
      category,
      discovery_source: 'Sellbird - Direct Web',
    };
    const profiled = await profileAndEnrichCandidate(candidate, targetOffer);
    if (!profiled) {
      return res.status(422).json({ error: `Unable to fetch or profile website for ${domain}.` });
    }
    const id = upsertProspectRecord(profiled, null);
    res.status(201).json({ prospectId: id, state: getBootstrapPayload() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/prospects/:id/push', (req, res) => {
  const prospect = db.prepare('SELECT * FROM prospects WHERE id = ?').get(req.params.id);
  if (!prospect) return res.status(404).json({ error: 'Prospect not found.' });

  const { setter_id, closer_id, deal_value } = req.body || {};
  const defaultSetter = setter_id || db.prepare('SELECT id FROM setters ORDER BY created_at ASC LIMIT 1').get()?.id || null;
  const defaultCloser = closer_id || db.prepare('SELECT id FROM closers ORDER BY created_at ASC LIMIT 1').get()?.id || null;

  const result = pushProspectToLeads(prospect, {
    setterId: defaultSetter,
    closerId: defaultCloser,
    dealValue: deal_value,
  });
  if (result.skipped) {
    return res.status(409).json({ error: result.reason });
  }
  res.status(201).json({ lead: result.lead, state: getBootstrapPayload() });
});

app.post('/api/prospects/push-batch', (req, res) => {
  const { prospectIds = [], setter_id, closer_id } = req.body || {};
  if (!Array.isArray(prospectIds) || prospectIds.length === 0) {
    return res.status(400).json({ error: 'Select at least one prospect to push.' });
  }

  const defaultSetter = setter_id || db.prepare('SELECT id FROM setters ORDER BY created_at ASC LIMIT 1').get()?.id || null;
  const defaultCloser = closer_id || db.prepare('SELECT id FROM closers ORDER BY created_at ASC LIMIT 1').get()?.id || null;

  let pushed = 0;
  let skipped = 0;
  db.exec('BEGIN');
  try {
    for (const pid of prospectIds) {
      const p = db.prepare('SELECT * FROM prospects WHERE id = ?').get(pid);
      if (!p) {
        skipped++;
        continue;
      }
      const r = pushProspectToLeads(p, { setterId: defaultSetter, closerId: defaultCloser });
      if (r.skipped) skipped++;
      else pushed++;
    }
    db.exec('COMMIT');
    res.json({ pushed, skipped, state: getBootstrapPayload() });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/prospects/:id', (req, res) => {
  db.prepare('DELETE FROM prospects WHERE id = ?').run(req.params.id);
  res.json({ state: getBootstrapPayload() });
});

app.post('/api/prospects/rescore', (req, res) => {
  const { targetOffer = 'all' } = req.body || {};
  const rows = db.prepare('SELECT * FROM prospects').all();
  const now = new Date().toISOString();
  const freeMailRe = /@(gmail\.com|yahoo\.com|yahoo\.co\.in|hotmail\.com|outlook\.com|rediffmail\.com)$/i;

  db.exec('BEGIN');
  try {
    for (const r of rows) {
      const signals = JSON.parse(r.signals_json || '[]');
      const techStack = JSON.parse(r.tech_stack_json || '[]');
      const freeEmails = [];
      if (r.email && freeMailRe.test(r.email)) {
        freeEmails.push(r.email);
        if (!signals.includes('FREE_EMAIL_ON_SITE')) signals.push('FREE_EMAIL_ON_SITE');
      }
      const scored = scoreProspectForSyncGaze({
        signals,
        techStack,
        freeEmails,
        hasPerson: Boolean(r.decision_maker_name),
        emailStatus: r.email_status,
        targetOffer,
      });
      db.prepare(`
        UPDATE prospects
        SET signals_json = ?, fit_score = ?, recommended_offer = ?, profile_summary = ?, updated_at = ?
        WHERE id = ?
      `).run(
        JSON.stringify(signals),
        scored.fit_score,
        scored.recommended_offer,
        scored.profile_summary,
        now,
        r.id
      );
    }
    db.exec('COMMIT');
    res.json({ rescored: rows.length, state: getBootstrapPayload() });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

// Serve built frontend in production
const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => {
  console.log(`SyncGaze Revenue OS API running on http://localhost:${PORT}`);
});
