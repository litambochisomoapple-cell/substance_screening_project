+# Test Guide — IoT Portable Substance Screening System

Three layers of testing:

1. **Automated end-to-end tests** (Playwright, 30 tests): run before every demo or after any change.
2. **Model evaluation run** (simulator): produces the Objective 4 numbers for Chapter 4.
3. **Manual test cases and scenarios** (this document): for things a person should see with their own eyes, and as evidence of testing in the report.

How the system works: [RUNBOOK.md](RUNBOOK.md).

---

## 1. Before testing

| Check | How | Expected |
|---|---|---|
| MySQL running | backend starts without `[FAIL]` | `[OK] MySQL connected: screening_db` |
| ML service running | http://localhost:8000/health | `{"status":"ok","model":"RandomForest",...}` |
| Backend running | http://localhost:5000/api/health | `"status":"ok"`, `"ml_service":"ok"` |
| Dashboard built | http://localhost:5000 | Login page |
| Simulator (for live tests) | `..\ml-service\venv\Scripts\python simulate_device.py --live --mode suspicious` | `Live device ready: SIM-LIVE-…` |

**Test data warning:** all testing writes real rows to `screening_db` (inspections, readings, alerts, lab results). Take a backup first if the current data matters: `mysqldump -u root -p -P 3307 screening_db > before-tests.sql`.

---

## 2. Automated tests (Playwright)

```bash
cd dashboard
npm run build            # tests use the built dashboard served on port 5000
npm run test:e2e         # ~1-2 minutes, opens no windows (uses installed Microsoft Edge)
npm run test:e2e:report  # HTML report with screenshots/traces of any failure
```

Other targets: `BASE_URL=http://localhost:5173 npm run test:e2e` (dev server) or `BASE_URL=http://172.20.10.2:5000 npm run test:e2e` (another machine).

| File | Tests | What it proves |
|---|---|---|
| `e2e/auth.spec.js` | 4 | Login required; wrong password rejected; return to requested page; session survives reload; sign-out |
| `e2e/navigation.spec.js` | 4 | Every page loads through the menu with **zero console errors**; deep links and reload work; KPI cards and charts render; live + ML status indicators |
| `e2e/screening-flow.spec.js` | 5 | Full field workflow: start → 4 live readings via Socket.io → SUSPICIOUS verdict + live alert toast → one-inspection-per-device rule → supervisor acknowledges alert → custody entry + lab result → hash chain verifies (3 records) → bad device key rejected |
| `e2e/modules.spec.js` | 12 | Devices (edit, one-time key), Users (list, validation), **role-based access in UI and API**, Evidence, Map markers/legend, Account (wrong password, mismatch), Audit log |
| `e2e/data-and-caching.spec.js` | 6 | Filters in URL; back navigation served from cache (no request); hover prefetch; pages load as separate code chunks; server cache headers; Model Performance content |

Tests reuse device **E2E-DEVICE** and officer **e2e.officer@dec.test**, so repeated runs do not pile up devices or users. Inspections do accumulate (about 2 per run).

**Last recorded result:** 30 passed (5 Dec 2026, backend on port 5055, Microsoft Edge).

---

## 3. Model evaluation run (Objective 4)

```bash
cd simulator
..\ml-service\venv\Scripts\python simulate_device.py --evaluate 100
```

It runs 100 inspections (50 normal, 50 suspicious, random realistic samples including borderline ones), completes each through the real API, enters the true lab result, and prints:

```
Inspections: 100  (TP=..  FP=..  TN=..  FN=..)
Accuracy / Precision / Recall / F1 / False-positive rate
Avg model response (backend → model → backend)
Avg complete request (final reading → verdict)
```

Then open **Model Performance** (it includes every lab-confirmed inspection, not just this run) or run `SELECT * FROM screening_db.v_model_evaluation;`. Paste the numbers into Chapter 4. Run on a fresh database if you want the figures to cover only this run.

| Metric | Formula | Target in the report |
|---|---|---|
| Accuracy | (TP+TN) / total | ≥ 90% (training test set: 92.8%) |
| Precision | TP / (TP+FP) | high = few wasted lab tests |
| Recall | TP / (TP+FN) | high = few missed narcotics |
| False-positive rate | FP / (FP+TN) | ≤ 10% (`train.py` selection rule) |
| Response time | `classifications.response_time_ms` | well under 1 s (measured ~15-50 ms) |

---

## 4. Manual test cases

Record each run in a copy of this table: **Pass / Fail**, date, tester, notes. Unless stated, log in as `admin@dec.test`.

### 4.1 Authentication and access

| ID | Scenario | Steps | Expected result |
|---|---|---|---|
| AUTH-01 | Valid login | Enter admin email + password → Sign in | Overview opens; name and **Admin** badge top right |
| AUTH-02 | Wrong password | Enter a wrong password | "Invalid email or password"; stays on login |
| AUTH-03 | Protected page without login | Sign out, then open `/alerts` | Redirected to login; after login you land on Alerts |
| AUTH-04 | Session persists | Log in, refresh the browser | Still logged in |
| AUTH-05 | Sign out | Click the sign-out icon | Back to login; Back button does not reveal data |
| AUTH-06 | Deactivated user | Users → edit an officer → untick *Account active*; try to log in as them | "Invalid email or password" |
| AUTH-07 | Change password | My account → wrong current password | "Current password is incorrect"; password unchanged |
| AUTH-08 | Password rules | My account → new password `short` | Rejected (at least 8 characters) |
| ROLE-01 | Officer menu | Log in as an officer | Sees Overview, Live Screening, Inspections, Alerts, Map. **No** Devices, Evidence, Model Performance, Users, Audit |
| ROLE-02 | Officer blocked from admin page | As officer, type `/users` in the address bar | "You do not have access to this page" |
| ROLE-03 | Analyst | Create an analyst; log in | Sees Model Performance; **no** Live Screening; cannot act on alerts (no buttons) |
| ROLE-04 | Supervisor | Create a supervisor; log in | Can acknowledge alerts and record lab results; Devices page has **no** Register / New key buttons |
| ROLE-05 | Admin self-protection | Users → edit your own account | Role and Active fields are disabled; API refuses self-demotion |

### 4.2 Live screening

Run the simulator with `--live --mode suspicious` (or `normal`) first.

| ID | Scenario | Steps | Expected result |
|---|---|---|---|
| LIVE-01 | Device appears online | Open Live Screening | Simulator device listed first, **Online** badge, battery % |
| LIVE-02 | Start inspection | Choose category *Cosmetic*, description, **Start inspection** | Toast "Inspection INS-YYYYMMDD-#### started"; amber "in progress" box |
| LIVE-03 | Readings stream live | Wait 10 s | Reading count rises every ~2 s; gauges and chart move **without refreshing** |
| LIVE-04 | Suspicious verdict | Press **Complete & classify** (simulator in suspicious mode) | Red **SUSPICIOUS** card, confidence ~95-100%, *high severity*, model time in ms; toast "Suspicious item! HIGH alert" + beep; Alerts badge +1 |
| LIVE-05 | Normal verdict | Restart simulator with `--mode normal`; repeat LIVE-02..04 | Green **NORMAL** card; **no** alert, no toast |
| LIVE-06 | Cancel | Start, then **Cancel** | Toast "Inspection cancelled"; form returns; record shows **CANCELLED** |
| LIVE-07 | Complete with no readings | Stop the simulator; start an inspection; Complete | Complete button disabled (0 readings); API answers "No readings were received…" |
| LIVE-08 | One inspection per device | Start an inspection; in a second browser try to start another on the same device | "Device already has inspection … in progress" |
| LIVE-09 | ML service down | Stop the ML service; start + Complete | Error toast "ML service is not reachable…"; inspection stays in progress; top bar shows *ML service down*. Restart ML → Complete works |
| LIVE-10 | Device in maintenance | Devices → Edit → tick *Under maintenance*; try to start on it | Device not offered on Live Screening; API refuses with "under maintenance" |
| LIVE-11 | Device goes offline | Stop the simulator, wait 2-3 min | Device shows **Offline** on Devices and Live Screening |

### 4.3 Alerts

| ID | Scenario | Steps | Expected result |
|---|---|---|---|
| ALRT-01 | Alert raised | Produce a suspicious verdict (LIVE-04) | Alert in **Open** and **New** tabs with severity, inspection link, confidence |
| ALRT-02 | Severity rule | Compare confidences of several alerts | > 85% = High, > 65% = Medium, otherwise Low |
| ALRT-03 | Acknowledge | Click **Acknowledge** | Toast; alert moves to *Acknowledged* tab with "by <your name>"; Open count drops |
| ALRT-04 | Escalate | On a new alert, **Escalate** | Moves to *Escalated*; still counted as Open |
| ALRT-05 | Close | **Close** an acknowledged alert | Moves to *Closed*; no more action buttons |
| ALRT-06 | Live pop-up in another window | Open the dashboard in two browsers; produce a suspicious verdict in one | The other shows the toast and updated counts without refreshing |
| ALRT-07 | Officer cannot act | Log in as officer → Alerts | List visible, **no** action buttons |

### 4.4 Inspections, lab results and evidence

| ID | Scenario | Steps | Expected result |
|---|---|---|---|
| INSP-01 | Filter by verdict | Inspections → Verdict = Suspicious | Only suspicious rows; `label=suspicious` in the address bar; survives refresh |
| INSP-02 | Combined filters | Category + station + date range | Only matching rows; *Clear filters* resets |
| INSP-03 | Pagination | Click Next / Prev | 20 rows per page; counter "21–40 of N" |
| INSP-04 | Open record | Click a row | Record page: verdict, details, chart, map pin, lab, custody |
| LAB-01 | Record lab result (agreeing) | On a suspicious inspection → Outcome *Positive*, reference → Save | "The field screening agreed with the lab."; new custody record *Lab Result Received* |
| LAB-02 | False positive | On a **suspicious** inspection record *Negative* | Amber note: "...this counts as a false positive"; Model Performance FP +1 |
| LAB-03 | One result only | Try to record a second lab result (API/Postman) | 409 "A lab result already exists" |
| LAB-04 | Not before completion | Open an in-progress inspection | Lab panel: "Available after the inspection is completed" |
| EVID-01 | Add custody entry | Action *Sample Collected*, notes "Bag A-104" → Add entry | Appears at the end of the timeline with your name and time |
| EVID-02 | Chain verifies | **Verify integrity** | Green "Chain intact: all N records match…" |
| EVID-03 | **Tamper detection** (key viva demo) | See scenario S4 below | Red "Tampering detected at record #…" |

### 4.5 Devices, users, map, model, audit

| ID | Scenario | Steps | Expected result |
|---|---|---|---|
| DEV-01 | Register device | Devices → Register device → ID `DEV-TEST-01`, station | Dialog shows a 48-character key **once**; device listed as offline |
| DEV-02 | Duplicate ID | Register `DEV-TEST-01` again | Error "A record with that value already exists" |
| DEV-03 | Rotate key | **New key** on the live simulator's device | New key shown; simulator now gets `401 Invalid device credentials`. Delete `simulator/.live_device.json` and restart it to recover |
| USR-01 | Create user | Users → Add user (officer, station) | Listed; can log in |
| USR-02 | Duplicate email | Add a user with an existing email | Error "already exists" |
| MAP-01 | Markers | Open Map | Blue stations + coloured inspection dots; marker popup links to the record |
| MAP-02 | Legend toggle | Click *Station* in the legend | Station markers disappear; click again → back |
| MOD-01 | Field metrics | Model Performance | Accuracy, precision, recall, FPR, avg response, confusion matrix |
| MOD-02 | Training comparison | Same page, ML service running | Bar chart + table of 4 algorithms, RandomForest marked *selected* |
| MOD-03 | Sync | Admin → **Sync metrics from ML service** | Toast; subtitle shows updated algorithm/date |
| AUD-01 | Actions are logged | Do LIVE-02, ALRT-03; open Audit Log | `START_INSPECTION`, `ALERT_ACKNOWLEDGED` with your name and IP at the top |

### 4.6 Robustness and security (API, Postman or curl)

| ID | Request | Expected |
|---|---|---|
| API-01 | `GET /api/inspections` without token | 401 "No token" |
| API-02 | `POST /api/devices/readings` with wrong `X-Device-Key` | 401 "Invalid device credentials" |
| API-03 | Reading with `humidity_pct: 150` | 400 "humidity_pct must be a number between 0 and 100" |
| API-04 | Reading for an inspection belonging to another device | 400 "inspection_id does not belong to this device" |
| API-05 | Reading for a completed inspection | 409 "That inspection is no longer in progress" |
| API-06 | `POST /api/inspections/start` with `item_category: "drugs"` | 400 listing the allowed categories |
| API-07 | `GET /api/inspections/abc` | 400 "id must be a positive whole number" |
| API-08 | Login body that is not JSON | 400 "Request body is not valid JSON" |
| API-09 | Officer token → `GET /api/users` | 403 "Not allowed" |
| API-10 | `GET /api/health` | 200 with db and ml_service status |

---

## 5. End-to-end scenarios

Longer stories that combine several test cases. Good for the demo and for the "System testing" section of the report.

### S1 — A routine day at Chirundu (happy path)
1. Simulator: `--live --mode random`.
2. Officer screens 5 items on Live Screening (LIVE-02..04).
3. Overview: *Inspections today* +5; trend chart and category chart updated; suspicious ones in *Recent alerts*.
4. Supervisor works every new alert (ALRT-03/05).
5. Map shows 5 new dots at Chirundu in the right colours.
6. Audit Log shows each start, completion and alert action.

**Pass if:** every count matches what was done, and nothing needed a page refresh.

### S2 — Suspicious lotion: from border to lab
1. Simulator `--live --mode suspicious`; officer screens a *Cosmetic* "body lotion" → SUSPICIOUS, HIGH alert, toast.
2. Backend terminal prints `[sms-mock] HIGH alert #…`.
3. Supervisor acknowledges, then escalates.
4. Officer adds custody entries: *Sample Collected* → *Sent To Lab*.
5. Supervisor records lab result **Positive**, class "Cannabinoid".
6. Verify integrity → intact, 4 records in order: screened → sample collected → sent to lab → lab result received.
7. Model Performance: TP +1.

### S3 — The false alarm
1. Simulator `--live --mode normal --borderline` until an item is (wrongly) flagged SUSPICIOUS; or record **Negative** on any suspicious inspection.
2. Lab panel says "false positive".
3. Model Performance: FP +1, false-positive rate rises.

**Discussion point:** this is why the system is a *screening* aid and the lab result stays the ground truth.

### S4 — Evidence tampering (integrity demo)
1. Pick an inspection with ≥ 2 custody records; note its id (e.g. 123). Verify → intact.
2. In MySQL Workbench (as root):
   ```sql
   SELECT id, action FROM screening_db.evidence_logs WHERE inspection_id = 123 ORDER BY id;
   UPDATE screening_db.evidence_logs SET action = 'released' WHERE id = <first record id>;
   ```
3. Dashboard → Verify integrity → **"Tampering detected at record #… : record contents were changed"**.
4. Restore the original value (e.g. `SET action = 'screened'`) → Verify → intact again.

Variation: delete a middle record → detected as "previous_hash does not match". Changing only `notes` is **not** detected (see RUNBOOK §5.3, a limitation to mention).

### S5 — Device trouble in the field
1. Simulator running → device Online.
2. Start an inspection, stop the simulator after 2 readings.
3. Complete still works (2 readings averaged), **or** cancel it.
4. After ~2 minutes the device shows **Offline**.
5. Admin rotates the device key → old key rejected (DEV-03).
6. Supervisor sets the device to maintenance → it can no longer be used (LIVE-10).

### S6 — Model service outage
1. Stop the ML service mid-shift.
2. Top bar turns to *ML service down*; completing gives a clear error; nothing is half-saved (inspection still in progress, no verdict, no alert).
3. Restart the ML service; complete the same inspection → verdict saved normally.

**Pass if:** no partial records (the transaction rule).

### S7 — Multi-user, real-time
1. Browser A: supervisor on **Alerts**. Browser B (or phone): officer on **Live Screening**.
2. Officer produces a suspicious verdict.
3. Browser A gets the toast and the new row instantly; supervisor acknowledges.
4. Overview in a third tab shows updated *Open alerts* without refresh.

### S8 — Access control audit
1. Create one user of each role (ROLE-01..04).
2. Log in as each; record which pages appear and which actions are offered.
3. As officer, try admin API calls (API-09).
4. Admin checks Audit Log: every login and change attributed to the right person.

---

## 6. Recording results

For the report, capture for each case: ID, date, tester, Pass/Fail, a screenshot for key ones (LIVE-04, ALRT-06, EVID-03/S4 fail+restore, MOD-01), and notes. Attach the Playwright HTML report (`dashboard/playwright-report/index.html`) and the `--evaluate 100` console output as appendices.
