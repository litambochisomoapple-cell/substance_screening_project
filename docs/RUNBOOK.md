# Runbook — IoT Portable Substance Screening System

How the system is put together, what has to be running, what each page is for, how data moves through it, and what to do when something breaks.

Companion document: [TEST-GUIDE.md](TEST-GUIDE.md) (how to test it).

---

## 1. The system in one picture

```
 ┌──────────────────────┐   readings every 2 s    ┌────────────────────────────┐
 │ ESP32 device         │  POST /api/devices/     │ Backend API  (port 5000)   │
 │ or simulator         │ ──────readings────────▶ │ Node.js + Express          │
 │ MQ-2/135/138, temp,  │   header X-Device-Key   │ • stores everything        │
 │ humidity, GPS        │                         │ • asks the ML service      │
 └──────────────────────┘                         │ • pushes live events       │
                                                  │ • serves the dashboard     │
 ┌──────────────────────┐   REST /api/... + live  │                            │
 │ Dashboard (browser)  │ ◀──Socket.io events───▶ │                            │
 │ React, port 5000     │                         └──────┬──────────────┬──────┘
 │ (5173 in dev mode)   │                    SQL (pool)  │              │ POST /predict
 └──────────────────────┘                                ▼              ▼
                                                  ┌──────────────┐ ┌──────────────────┐
                                                  │ MySQL        │ │ ML service       │
                                                  │ screening_db │ │ FastAPI, port    │
                                                  │ port 3307    │ │ 8000, Random-    │
                                                  └──────────────┘ │ Forest model     │
                                                                   └──────────────────┘
```

Only the **backend** talks to MySQL and the ML service. The browser and the device only ever talk to the backend.

---

## 2. Services: what must be running

| # | Service | Port | Purpose | Needed for | How to start |
|---|---|---|---|---|---|
| 1 | **MySQL** (`screening_db`) | **3307** (see `backend/.env`) | Stores every station, user, device, reading, verdict, alert, lab result and custody record | Everything | Windows service *MySQL80*, or XAMPP → Start |
| 2 | **ML service** | 8000 | Turns averaged sensor readings into `normal` / `suspicious` + confidence | Completing an inspection, Model Performance training chart | `cd ml-service` → `venv\Scripts\activate` → `uvicorn app:app --port 8000` |
| 3 | **Backend API** | 5000 | Business rules, security, database access, live push, serves the built dashboard | Everything | `cd backend` → `npm run dev` |
| 4 | **Dashboard** | 5000 (built) or 5173 (dev) | The user interface | Using the system | Built: `cd dashboard` → `npm run build` (once, then restart backend). Dev: `npm run dev` |
| 5 | **Simulator** *(optional)* | — | Pretends to be the ESP32 when no hardware is available | Demos and evaluation | `cd simulator` → `..\ml-service\venv\Scripts\python simulate_device.py --live --mode suspicious` |

**Start order:** MySQL → ML service → backend → (build dashboard) → simulator.
**Stop order:** the reverse. Nothing is lost when stopping; all data is in MySQL.

### Health check

Open **http://localhost:5000/api/health**:

```json
{ "status": "ok", "db": { "stations": 5 }, "ml_service": "ok" }
```

- No answer → backend is not running.
- Backend exits with `[FAIL] MySQL connection failed` → MySQL is not running or `backend/.env` is wrong.
- `"ml_service": "down"` → start the ML service. Pages still work, but **Complete & classify** fails.

The dashboard's top bar shows the same information: **Live** (green = live connection to the backend) and **ML service** (green = model reachable).

### Accounts

| Account | Password | Notes |
|---|---|---|
| `admin@dec.test` | `ChangeMe@123` | Seed admin. Change it on **My account** before any real use |
| `e2e.officer@dec.test` | `E2eOfficer#2026` | Created by the automated tests (officer role). Disable it on **Users** if not wanted |

---

## 3. Roles

| Role | Typical person | Can do |
|---|---|---|
| **officer** | Field officer at a border post | Screen items (Live Screening), add custody entries, view everything operational |
| **supervisor** | Station commander | Everything an officer can + acknowledge/escalate/close alerts, record lab results, manage devices, view Evidence and Model Performance |
| **analyst** | Data / evaluation staff | View dashboards, inspections, alerts, map, Model Performance (read-only) |
| **admin** | System administrator | Everything + users, device registration and keys, audit log, model metric sync |

The dashboard hides pages a role cannot use, **and** the API refuses the same requests (HTTP 403), so hiding is not the only protection.

---

## 4. Page guide

| Page | Who sees it | What it is for |
|---|---|---|
| **Login** | everyone | Email + password. A session lasts 8 hours; afterwards you are sent back to login. |
| **Overview** | all roles | Today at a glance: inspections today, suspicious today, open alerts, devices online; 30-day trend (normal vs suspicious), items by category, inspections by station, latest alerts. Updates itself when new results arrive. |
| **Live Screening** | officer, supervisor, admin | The field workflow. Pick a device → choose item category (+ optional description) → **Start inspection** → readings stream in live (gauges + chart) → **Complete & classify** → big **NORMAL / SUSPICIOUS** card with confidence and model response time. **Cancel** abandons a mistaken inspection. |
| **Inspections** | all roles | Every screening session. Filter by reference/description, verdict (suspicious / normal / pending), status, category, station and date range. Filters stay in the address bar, so a filtered view can be bookmarked. Click a row to open it. |
| **Inspection record** (`/inspections/:id`) | all roles | Everything about one item: verdict, details (station, device, officer, times, GPS, model version), sensor chart, location map, alerts, **lab result** (supervisor+ records it), **chain of custody** with *Add entry* and **Verify integrity**. |
| **Alerts** | all roles (actions: supervisor, admin) | Raised automatically for every suspicious verdict. Tabs: Open (= new + escalated), New, Escalated, Acknowledged, Closed, All. Actions: **Acknowledge**, **Escalate**, **Close**. New alerts pop up live everywhere with a sound. |
| **Map** | all roles | Zambia map: stations (blue) and the latest 400 inspections coloured by verdict (red / green / amber). Click a marker for details and a link to the record. Legend buttons hide/show layers. Map tiles need internet. |
| **Devices** | supervisor, admin | Every screening unit: live status, battery, last seen, station, assigned officer, running inspection. **Edit** (name, station, officer, maintenance). Admin only: **Register device** and **New key** — the key is shown **once**. |
| **Evidence** | supervisor, admin | Pick a completed inspection to see its custody timeline and run the integrity check. |
| **Model Performance** | analyst, supervisor, admin | *Field evaluation*: accuracy, precision, recall, false-positive rate, average response time and the confusion matrix, comparing model verdicts with lab results. *Training comparison*: the four algorithms tried in `train.py`. Admin: **Sync metrics from ML service** copies the winner's training metrics into the database. |
| **Users** | admin | Create users, change role/station, reset password, deactivate. You cannot deactivate or demote yourself. |
| **Audit Log** | admin | Every sign-in and change: who, what, which record, from which IP. |
| **My account** | everyone | Your profile and **Change password**. |

### Status colours used everywhere

| Colour | Meaning |
|---|---|
| Green | normal verdict, negative lab result, device online, active user |
| Red | suspicious verdict, positive lab result, new alert, high severity |
| Amber | pending / in progress, medium severity, inconclusive lab, device in maintenance |
| Blue | completed, acknowledged, low severity |
| Purple | escalated alert, admin role |
| Grey | cancelled, closed, offline, disabled |

---

## 5. How data flows

### 5.1 One inspection, start to finish

| Step | Who / what | What happens | Tables written |
|---|---|---|---|
| 1 | Officer presses **Start inspection** | Backend checks the device exists, is not in maintenance and has no other inspection running. Creates reference `INS-YYYYMMDD-####`. If no GPS is supplied, the station's coordinates are used. | `inspections` (status `in_progress`), `audit_logs` |
| 2 | Device sends readings every 2 s | `POST /api/devices/readings` with header `X-Device-Key`. Backend checks the key (bcrypt), checks the inspection belongs to this device and is still running, checks value ranges, stores the reading, marks the device online, and pushes a `reading` event. | `sensor_readings`, `devices` (last_seen, battery) |
| 3 | Dashboard | The live event lands in the browser cache, so gauges and chart move without reloading. | — |
| 4 | Officer presses **Complete & classify** | Backend averages all readings of the inspection and sends them to the ML service, timing the call. | — |
| 5 | ML service | RandomForest returns `label` + `confidence` (suspicious if P(suspicious) ≥ 0.5). | — |
| 6 | Backend, **one database transaction** | Save the verdict; mark the inspection completed; if suspicious, create an alert; write the first custody record (`screened`). Either all of these are saved or none. | `classifications`, `inspections`, `alerts`, `evidence_logs` |
| 7 | After the transaction commits | Events fire: dashboards get `inspection_completed` and (if suspicious) `new_alert` (toast + beep); cached statistics are cleared; a HIGH alert is logged as a mock SMS in the backend terminal. | `audit_logs` |
| 8 | Supervisor | Works the alert: acknowledge → (escalate) → close. | `alerts`, `audit_logs` |
| 9 | Officers | Add custody entries: sample collected, sent to lab, released, closed. | `evidence_logs` |
| 10 | Supervisor, days later | Records the lab result (positive / negative / inconclusive). Adds a `lab_result_received` custody record. | `lab_results`, `evidence_logs` |
| 11 | Model Performance page | `v_model_evaluation` compares every verdict with its lab result → TP / FP / TN / FN → accuracy, precision, recall, false-positive rate (Objective 4). | — (read only) |

### 5.2 Business rules

| Rule | Value |
|---|---|
| Suspicious threshold | P(suspicious) ≥ 0.5 (in `ml-service/app.py`) |
| Alert severity | confidence > 0.85 → **high**; > 0.65 → **medium**; otherwise **low** |
| "Open" alert | status `new` or `escalated` |
| Device online | sent something in the last **2 minutes**; maintenance overrides |
| One inspection per device | a second Start on the same device is refused until the first is completed or cancelled |
| Lab result | only for **completed** inspections, only once per inspection |
| Field evaluation | inconclusive lab results are left out |

### 5.3 Evidence hash chain

Each custody record stores:

```
record_hash = SHA-256( previous_hash | inspection_id | action | performed_by | created_at )
```

`previous_hash` is the previous record's `record_hash` for the same inspection. **Verify integrity** recomputes every hash in order and reports the first record that does not match.

| Change made directly in the database | Detected? |
|---|---|
| Edit `action`, `performed_by`, `created_at` or `inspection_id` of any record | **Yes** — "record contents were changed" |
| Edit `record_hash` / `previous_hash` | **Yes** |
| Delete a record in the middle of the chain | **Yes** — "previous_hash does not match" |
| Edit `notes`, `latitude`, `longitude` | **No** — these fields are not part of the hash |
| Delete the **last** record of a chain | **No** — the chain is simply shorter |

Mention the last two rows as limitations in the report. They could be fixed by including notes/GPS in the hash and anchoring the latest hash elsewhere, at the cost of re-hashing existing records.

### 5.4 Live updates and caching

- **Live events** (Socket.io, signed-in users only): `reading`, `new_alert`, `alert_updated`, `inspection_started`, `inspection_completed`, `inspection_cancelled`, `lab_recorded`, `device_changed`. Each event tells the browser exactly which cached data to refresh.
- **Browser cache** (TanStack Query): data is shown instantly from memory and refreshed in the background. Lists refresh after 30 s, overview counters after 10 s, stations after 10 min. Going back to a page you just saw needs no download. Hovering an inspection row loads its record in advance.
- **Server cache** (in memory): stations 10 min, overview statistics 15 s, model evaluation 60 s, training info 5 min, all cleared immediately when the underlying data changes.
- **Code loading**: each page is a separate file, downloaded the first time it is opened (or when its menu link is hovered).

### 5.5 Time

The database and API work in **UTC**; the browser shows times in the viewer's local time (Zambia = UTC+2). "Today" counters on the Overview follow the UTC day, so between 00:00 and 02:00 local time they may still show yesterday.

---

## 6. Using the simulator

Run from the `simulator` folder with the ML service's Python (it has the `requests` package):

| Command | What it does | Use it for |
|---|---|---|
| `..\ml-service\venv\Scripts\python simulate_device.py --live --mode suspicious` | Acts as device `SIM-LIVE-…` (same device every run). When an inspection is started for it on the dashboard, it streams **clearly suspicious** readings into it; otherwise idle readings that keep it online. | Live demos |
| `... --live --mode normal` | Same, clearly normal items | Showing a NORMAL verdict |
| `... --live --mode random` | Each inspection randomly normal or suspicious | Unscripted demo |
| `... --live --borderline` | Allows realistic borderline items — the model can be wrong | Showing that the model is not perfect |
| `... --demo suspicious` | One complete inspection from the terminal, 8 readings | Quick check without the dashboard |
| `... --evaluate 100` | 100 inspections (50/50) with honest random samples, completes each and enters the true lab result, then prints accuracy/precision/recall/FPR/response times | **Chapter 4 evaluation** |
| `... --api http://OTHER-PC:5000/api` | Point at a backend on another machine | Two-laptop setups |

The live device's key is saved in `simulator/.live_device.json`. Each `--demo` / `--evaluate` run registers a new `SIM-…` device; that is why the Devices list grows.

---

## 7. Accessing from a phone or another computer

1. Phone and laptop on the **same Wi-Fi or hotspot**.
2. Windows Firewall must allow port 5000 (one-time, in **PowerShell as Administrator**):
   ```powershell
   Get-NetFirewallApplicationFilter | Where-Object Program -like '*node.exe' |
     Get-NetFirewallRule | Where-Object Action -eq 'Block' | Remove-NetFirewallRule
   New-NetFirewallRule -DisplayName "Screening dashboard (port 5000)" -Direction Inbound `
     -Protocol TCP -LocalPort 5000 -Action Allow -Profile Any -RemoteAddress LocalSubnet
   ```
3. Find the laptop's address: `ipconfig` → *IPv4 Address* (e.g. `172.20.10.2`; it can change after reconnecting).
4. On the phone open `http://<that address>:5000` — type `http://` and `:5000`.

A phone that **is** the hotspot sometimes cannot open pages on devices connected to it. Use a normal Wi-Fi network or a second device if so.

---

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Backend exits with `[FAIL] MySQL connection failed` | MySQL stopped, or wrong port/password in `backend/.env` (port is **3307**) | Start MySQL; check `.env` |
| `[FAIL] JWT_SECRET is missing` | `backend/.env` missing or incomplete | Restore `.env` |
| `http://localhost:5000` shows "Cannot GET /" but `/api/health` works | Dashboard not built, or built after the backend started | `cd dashboard` → `npm run build`, then restart the backend |
| Top bar: **ML service down**; Complete fails with "ML service is not reachable" | ML service not running | Start it (section 2) |
| "Device already has inspection … in progress" | A previous inspection on that device was never finished | Complete or **Cancel** it on Live Screening (select the device) |
| "No readings were received for this inspection yet" | The device/simulator is not sending for this inspection | Check the simulator is running in `--live` mode and the right device is selected |
| Device shows **offline** | Nothing received for 2 minutes | Start the simulator / power the device; Devices page refreshes every 30 s |
| Simulator: `401 Invalid device credentials` | Device key was rotated or database reset | Delete `simulator/.live_device.json` and run again (it re-registers) |
| Simulator: "Cannot connect" | Backend not running or wrong `--api` | Start backend; check URL |
| Map is grey but markers show | No internet for the map tiles | Expected offline; markers still work |
| Logged out unexpectedly | 8-hour session expired, or the account was deactivated | Log in again |
| Page says "This page failed to load" after rebuilding | Browser holds the old page | Refresh the browser |
| Phone cannot open the site | Firewall or hotspot (section 7) | Apply the firewall rule; same network |
| Verdict NORMAL for a "suspicious" item | Borderline sample (`--borderline`, `--demo` or `--evaluate`) — real model error | Expected occasionally (~11% miss rate); use `--live` without `--borderline` for demos |

### Useful database queries (MySQL Workbench)

```sql
SELECT * FROM screening_db.v_model_evaluation;                                         -- confusion matrix numbers
SELECT id, inspection_ref, status, started_at FROM screening_db.inspections ORDER BY id DESC LIMIT 20;
SELECT * FROM screening_db.evidence_logs WHERE inspection_id = 123 ORDER BY id;       -- one custody chain
SELECT action, COUNT(*) FROM screening_db.audit_logs GROUP BY action;                  -- activity summary
```

### Backup before demo day

```bash
mysqldump -u root -p -P 3307 screening_db > backup.sql
```

---

## 9. Where things live in the code

| Concern | Location |
|---|---|
| API routes (HTTP only) | `backend/src/routes/index.js` |
| Business rules | `backend/src/services/` |
| SQL | `backend/src/repositories/` |
| Wiring of all classes | `backend/src/container.js` |
| Live push, cache clearing, SMS mock | `backend/src/infrastructure/listeners.js` |
| Severity rule | `backend/src/services/InspectionService.js` (`severityFor`) |
| Hash chain | `backend/src/services/EvidenceService.js` |
| Model + threshold | `ml-service/app.py`, trained by `train.py` on `generate_data.py` data |
| Pages and menu | `dashboard/src/config/navigation.js`, `dashboard/src/pages/` |
| Cache rules | `dashboard/src/lib/queryClient.js`, `dashboard/src/hooks/` |
| Live event → cache mapping | `dashboard/src/context/SocketContext.jsx` |
