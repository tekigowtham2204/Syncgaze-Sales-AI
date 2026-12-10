import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'crm.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS setters (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS closers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      default_commission_pct REAL NOT NULL DEFAULT 10,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      lead_name TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      lead_source TEXT NOT NULL DEFAULT 'Outbound',
      setter_id TEXT REFERENCES setters(id) ON DELETE SET NULL,
      closer_id TEXT REFERENCES closers(id) ON DELETE SET NULL,
      pipeline_status TEXT NOT NULL DEFAULT 'New',
      date_created TEXT NOT NULL,
      first_contact_at TEXT,
      date_meeting_booked TEXT,
      meeting_date TEXT,
      meeting_status TEXT,
      offer_made TEXT,
      sale_type TEXT,
      deposit_amount REAL NOT NULL DEFAULT 0,
      deposit_date TEXT,
      total_deal_value REAL NOT NULL DEFAULT 0,
      cash_collected REAL NOT NULL DEFAULT 0,
      date_paid_in_full TEXT,
      refund_amount REAL NOT NULL DEFAULT 0,
      commission_pct REAL NOT NULL DEFAULT 10,
      loss_reason TEXT,
      last_touch_date TEXT,
      follow_up_notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_rep_activity (
      id TEXT PRIMARY KEY,
      setter_id TEXT NOT NULL REFERENCES setters(id) ON DELETE CASCADE,
      activity_date TEXT NOT NULL,
      dials_dms_sent INTEGER NOT NULL DEFAULT 0,
      conversations_started INTEGER NOT NULL DEFAULT 0,
      meetings_booked INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(setter_id, activity_date)
    );

    CREATE TABLE IF NOT EXISTS revenue_goals (
      id TEXT PRIMARY KEY,
      month_key TEXT NOT NULL UNIQUE,
      target_revenue REAL NOT NULL DEFAULT 150000,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_records (
      id TEXT PRIMARY KEY,
      lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      payment_type TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      payment_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS commission_records (
      id TEXT PRIMARY KEY,
      lead_id TEXT NOT NULL UNIQUE REFERENCES leads(id) ON DELETE CASCADE,
      closer_id TEXT REFERENCES closers(id) ON DELETE SET NULL,
      cash_collected REAL NOT NULL DEFAULT 0,
      refund_amount REAL NOT NULL DEFAULT 0,
      commission_pct REAL NOT NULL DEFAULT 10,
      earnings REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS forecast_settings (
      id TEXT PRIMARY KEY,
      mode TEXT NOT NULL DEFAULT 'historical',
      days_remaining_override INTEGER,
      manual_show_rate REAL NOT NULL DEFAULT 75,
      manual_offer_rate REAL NOT NULL DEFAULT 80,
      manual_close_rate REAL NOT NULL DEFAULT 30,
      manual_avg_deal_size REAL NOT NULL DEFAULT 12000,
      manual_collection_rate REAL NOT NULL DEFAULT 85,
      worst_show_rate REAL NOT NULL DEFAULT 60,
      worst_offer_rate REAL NOT NULL DEFAULT 65,
      worst_close_rate REAL NOT NULL DEFAULT 20,
      worst_collection_rate REAL NOT NULL DEFAULT 70,
      best_show_rate REAL NOT NULL DEFAULT 88,
      best_offer_rate REAL NOT NULL DEFAULT 90,
      best_close_rate REAL NOT NULL DEFAULT 42,
      best_collection_rate REAL NOT NULL DEFAULT 95,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS prospect_campaigns (
      id TEXT PRIMARY KEY,
      city TEXT NOT NULL,
      vertical TEXT NOT NULL,
      target_offer TEXT NOT NULL,
      source TEXT NOT NULL,
      discovered_count INTEGER NOT NULL DEFAULT 0,
      qualified_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS prospects (
      id TEXT PRIMARY KEY,
      campaign_id TEXT REFERENCES prospect_campaigns(id) ON DELETE CASCADE,
      company_name TEXT NOT NULL,
      domain TEXT NOT NULL UNIQUE,
      website_url TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      discovery_source TEXT NOT NULL DEFAULT 'Sellbird - OSM',
      fit_score INTEGER NOT NULL DEFAULT 0,
      recommended_offer TEXT NOT NULL DEFAULT '',
      signals_json TEXT NOT NULL DEFAULT '[]',
      tech_stack_json TEXT NOT NULL DEFAULT '[]',
      decision_maker_name TEXT NOT NULL DEFAULT '',
      decision_maker_title TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      email_status TEXT NOT NULL DEFAULT 'unverified',
      profile_summary TEXT NOT NULL DEFAULT '',
      pushed_lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

export function normalizeEmail(email) {
  return (email || '').trim().toLowerCase();
}

export function normalizePhone(phone) {
  const digits = (phone || '').replace(/\D/g, '');
  // Normalize leading US/country code 1 if 11 digits
  if (digits.length === 11 && digits.startsWith('1')) {
    return digits.slice(1);
  }
  return digits;
}

export function computeEarnings(cashCollected, refundAmount, commissionPct) {
  const net = (Number(cashCollected) || 0) - (Number(refundAmount) || 0);
  return Math.round(net * ((Number(commissionPct) || 0) / 100) * 100) / 100;
}

export function syncCommissionForLead(lead) {
  const earnings = computeEarnings(lead.cash_collected, lead.refund_amount, lead.commission_pct);
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id FROM commission_records WHERE lead_id = ?').get(lead.id);
  if (existing) {
    db.prepare(`
      UPDATE commission_records
      SET closer_id = ?, cash_collected = ?, refund_amount = ?, commission_pct = ?, earnings = ?, updated_at = ?
      WHERE lead_id = ?
    `).run(
      lead.closer_id || null,
      Number(lead.cash_collected) || 0,
      Number(lead.refund_amount) || 0,
      Number(lead.commission_pct) || 0,
      earnings,
      now,
      lead.id
    );
  } else {
    db.prepare(`
      INSERT INTO commission_records (id, lead_id, closer_id, cash_collected, refund_amount, commission_pct, earnings, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `comm-${lead.id}`,
      lead.id,
      lead.closer_id || null,
      Number(lead.cash_collected) || 0,
      Number(lead.refund_amount) || 0,
      Number(lead.commission_pct) || 0,
      earnings,
      now
    );
  }
}
