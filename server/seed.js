import { db } from './db.js';

function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function purgeFakeDemoData() {
  // Remove only the 23 previously seeded demo records (lead-101..lead-123) and placeholder reps
  const demoIds = Array.from({ length: 23 }, (_, i) => `'lead-${101 + i}'`).join(', ');
  db.exec(`
    DELETE FROM payment_records WHERE lead_id IN (${demoIds});
    DELETE FROM commission_records WHERE lead_id IN (${demoIds});
    DELETE FROM leads WHERE id IN (${demoIds});
    DELETE FROM daily_rep_activity WHERE id LIKE 'act-set-%';
    DELETE FROM setters WHERE id IN ('set-1', 'set-2', 'set-3') AND email LIKE '%@syncgaze.io';
    DELETE FROM closers WHERE id IN ('cls-1', 'cls-2', 'cls-3') AND email LIKE '%@syncgaze.io';
  `);
}

export function seedDatabase({ force = false } = {}) {
  purgeFakeDemoData();

  const now = new Date().toISOString();

  if (force) {
    db.exec(`
      DELETE FROM payment_records;
      DELETE FROM commission_records;
      DELETE FROM daily_rep_activity;
      DELETE FROM leads;
      DELETE FROM prospects;
      DELETE FROM prospect_campaigns;
      DELETE FROM revenue_goals;
      DELETE FROM forecast_settings;
      DELETE FROM closers;
      DELETE FROM setters;
    `);
  }

  // Ensure at least one clean SyncGaze setter & closer exists if roster is empty
  const setterCount = db.prepare('SELECT COUNT(*) as c FROM setters').get().c;
  if (setterCount === 0) {
    db.prepare(
      'INSERT INTO setters (id, name, email, active, created_at) VALUES (?, ?, ?, 1, ?)'
    ).run('set-sg-1', 'SyncGaze Setter', 'sales@syncgaze.in', now);
  }

  const closerCount = db.prepare('SELECT COUNT(*) as c FROM closers').get().c;
  if (closerCount === 0) {
    db.prepare(
      'INSERT INTO closers (id, name, email, default_commission_pct, active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
    ).run('cls-sg-1', 'SyncGaze Closer', 'founder@syncgaze.in', 10, now);
  }

  const goalCount = db.prepare('SELECT COUNT(*) as c FROM revenue_goals').get().c;
  if (goalCount === 0) {
    db.prepare(
      'INSERT INTO revenue_goals (id, month_key, target_revenue, updated_at) VALUES (?, ?, ?, ?)'
    ).run(`goal-${currentMonthKey()}`, currentMonthKey(), 500000, now);
  }

  const forecastCount = db.prepare("SELECT COUNT(*) as c FROM forecast_settings WHERE id = 'default'").get().c;
  if (forecastCount === 0) {
    db.prepare(`
      INSERT INTO forecast_settings (
        id, mode, days_remaining_override,
        manual_show_rate, manual_offer_rate, manual_close_rate, manual_avg_deal_size, manual_collection_rate,
        worst_show_rate, worst_offer_rate, worst_close_rate, worst_collection_rate,
        best_show_rate, best_offer_rate, best_close_rate, best_collection_rate,
        updated_at
      ) VALUES (
        'default', 'historical', NULL,
        75, 80, 30, 75000, 85,
        60, 65, 20, 70,
        88, 90, 42, 95,
        ?
      )
    `).run(now);
  }

  return true;
}
