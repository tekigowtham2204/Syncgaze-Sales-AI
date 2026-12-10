# SyncGaze Sales Leads CRM — Team User Guide

Welcome to **SyncGaze Revenue OS**, your single-source-of-truth Sales CRM and Sellbird Lead Finder running locally at `http://localhost:3001` (`npm start`). Every lead is entered once and automatically updates your Kanban board, Lead Log, KPIs, commissions, revenue leak alerts, and revenue forecasts.

---

## 1. Starting the Application
Open a terminal in the project folder and run:
```powershell
npm start
```
Then open **http://localhost:3001** in your browser. All data is stored persistently in `data/crm.db`.

---

## 2. First-Time Setup (Team Lead / Admin)
1. Click **Team & Settings** in the bottom-left sidebar (or users icon on mobile).
2. Rename or add your actual **Setters** and **Closers** (including each closer's default commission percentage).
3. Go to **Sales Visibility** → **Monthly Revenue Goal** and click the target amount to set your monthly revenue goal.

---

## 3. Finding Real Prospects (`Lead Finder (Sellbird)`)
Use this tab to discover real Indian businesses without paying for external data tools and without auto-sending cold emails.

1. **Discover by City & Vertical**:
   - Choose a city (`Bengaluru`, `Hyderabad`, `Mumbai`, `Pune`, `Delhi`, `Chennai`, `Jalandhar`, or type any Indian city).
   - Select an industry vertical (e.g., *IT, SaaS & Software Companies*, *Clinics, Dental & Healthcare*, *Colleges, Coaching & EdTech Institutes*).
   - Pick the SyncGaze offering to optimize scoring for (**Workspace Suite**, **Custom SaaS & Apps**, **AI Agents & Automation**, or **All**).
   - Click **Find Qualified Leads**.
2. **Profile a Specific Company**:
   - Paste any company website into **Profile Specific Website** and click **Profile Website** to extract buying signals, tech stack, decision-maker name, and MX-checked email.
3. **Push Qualified Leads to CRM**:
   - Review **Fit Score (0–100)**, **Detected Buying Signals** (e.g., *Free email on site*, *Running Google/Meta Ads*, *No online booking*, *No chat / AI widget*), and **Email Status** (`published`, `guess`, `no-mx`).
   - Select the Setter and Closer, then click **Push to Kanban** (or check multiple rows and click **Push Selected to Kanban**). Duplicate emails/phones are automatically blocked.

---

## 4. Daily Workflow for Setters (`Kanban Pipeline` & `Sales Visibility`)
1. **Work New Leads**:
   - Open **Kanban Pipeline** and filter by your Setter name.
   - Click a card to open the Lead Quick-Edit modal.
   - Log **First Contact Date & Time** (Speed to Lead calculates automatically in minutes).
   - When a discovery call is booked, enter **Date Meeting Booked** and **Date of Meeting** (Booking Lag calculates automatically in days) and move the card to **Meeting Follow-Up**.
2. **Log Daily Activity (End of Day)**:
   - Open **Sales Visibility** → **Log Daily Setter Activity**.
   - Select your name and date, enter **Dials / DMs Sent**, **Conversations**, and **Meetings Booked**, then click **Save Activity**.

---

## 5. Daily Workflow for Closers (`Kanban Pipeline`)
1. **Record Call Outcomes**:
   - Open the lead card after a call and record **Meeting Status** (`Show`, `No-Show`, `Rescheduled By Us`, `Rescheduled By Them`, `Cancel`, or `DQ`), **Offer Made** (`Yes` / `No`), and **Sale Type** (`1-Call Sale` / `Follow-Up Sale`).
2. **Move Deals Through Stages**:
   - Drag cards (or use the stage dropdown on mobile) across `Proposal`, `Deposit`, `Follow-Up Ongoing`, `Meeting Follow-Up`, `Won`, or `Lost`.
   - Moving a lead to **Lost** requires selecting a **Loss Reason** (`Price`, `Timing`, `Partner / Spouse`, `Competitor`, `Ghosted`, `Not Qualified`).
3. **Keep Follow-Ups Fresh**:
   - Click **Touch Today** directly on a card whenever you follow up. Any `Follow-Up Ongoing` deal untouched for **7+ days** turns **red** with an aging warning.
4. **Log Deposits, Payments & Refunds**:
   - Inside the lead card, enter **Total Deal Value** and use **Log Payment** (`Deposit`, `Installment`, `Paid in Full`, `Refund / Clawback`).
   - **Earnings** update automatically using: `(Cash Collected - Refunds) × Commission %`.

---

## 6. Searching, Filtering & Exporting (`Lead Log`)
- View all 25 lead fields in one sticky-header table synced directly with Kanban.
- Search by name, company, email, phone, or notes, and filter by Setter, Closer, Source, Pipeline Status, Meeting Status, Loss Reason, or Date Range.
- Click any column header to sort, click any row to edit, or click **Export CSV** / **Export Excel** to download the filtered view.

---

## 7. Tracking Performance, Leaks & Forecasts (`Sales Visibility` & `Revenue Projections`)
- **Automatic Revenue Leaks**: Review the red/amber alerts panel on **Sales Visibility** for booking lags `> 4` days, untouched follow-ups `>= 7` days, unpaid deposits `>= 14` days, past calls missing outcomes, Won deals with unpaid balances, or unassigned leads. Click any alert to open and fix the lead immediately.
- **Revenue Projections**: Open **Revenue Projections** to compare **Worst Case**, **Expected Case**, and **Best Case** month-end cash vs. booked revenue against your monthly goal, using live **Historical Rates** or custom **Manual Assumptions**.
