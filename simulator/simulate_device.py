# simulate_device.py - pretend ESP32 + evaluation runner
#
#   python simulate_device.py --live --mode suspicious   # stream into inspections started on the dashboard
#   python simulate_device.py --demo suspicious          # one complete inspection from the terminal
#   python simulate_device.py --evaluate 100             # Objective 4: N inspections + metrics
#
# Add --api http://localhost:5000/api if the backend runs somewhere else.
import argparse
import json
import os
import random
import time
from pathlib import Path

import requests

API = os.environ.get("SCREENING_API", "http://localhost:5000/api")
EMAIL = os.environ.get("SCREENING_EMAIL", "admin@dec.test")
PASSWORD = os.environ.get("SCREENING_PASSWORD", "ChangeMe@123")
CATS = ["cosmetic", "food", "beverage", "pharmaceutical", "other"]
LAT, LNG = -16.0333, 28.85          # Chirundu Border Post
LIVE_DEVICE_FILE = Path(__file__).with_name(".live_device.json")  # keeps the live device key between runs


def login():
    r = requests.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    r.raise_for_status()
    return {"Authorization": "Bearer " + r.json()["token"]}


def register_device(h, uid=None, name="Simulator"):
    uid = uid or f"SIM-{int(time.time())}"
    r = requests.post(f"{API}/devices", headers=h,
                      json={"device_uid": uid, "name": name, "station_id": 3})
    r.raise_for_status()
    return uid, r.json()["api_key"]


def base_sample(truth, rng):
    """One item's 'true' sensor values. Same recipe as generate_data.py, new random seed."""
    temp, hum = rng.gauss(27, 4), rng.gauss(55, 10)
    if truth == "normal":
        g = (rng.gauss(250, 45), rng.gauss(170, 30), rng.gauss(90, 20))
    else:
        g = (rng.gauss(340, 75), rng.gauss(230, 55), rng.gauss(140, 40))
    drift = 1 + 0.01 * (temp - 25) + 0.004 * (hum - 50)
    return {"mq2": max(1, g[0] * drift), "mq135": max(1, g[1] * drift),
            "mq138": max(1, g[2] * drift), "temp": min(max(temp, 0), 60), "hum": min(max(hum, 5), 99)}


MIDPOINTS = {"mq2": 295, "mq135": 200, "mq138": 115}   # halfway between the normal and suspicious means


def clear_sample(truth, rng):
    """Demo-only: a sample that is clearly on its class's side, so a live demo is predictable.
    --evaluate never uses this; it keeps honest random samples (including borderline ones)."""
    for _ in range(100):
        s = base_sample(truth, rng)
        above = all(s[k] > m * 1.08 for k, m in MIDPOINTS.items())
        below = all(s[k] < m * 0.92 for k, m in MIDPOINTS.items())
        if (truth == "suspicious" and above) or (truth == "normal" and below):
            return s
    return s


def send_reading(uid, key, insp_id, s, rng, battery):
    jitter = lambda v: round(v * rng.uniform(0.97, 1.03), 2)    # small sensor noise
    body = {"device_uid": uid, "inspection_id": insp_id,
            "mq2_value": jitter(s["mq2"]), "mq135_value": jitter(s["mq135"]),
            "mq138_value": jitter(s["mq138"]),
            "temperature_c": round(s["temp"], 2), "humidity_pct": round(s["hum"], 2),
            "latitude": LAT, "longitude": LNG, "battery_level": battery,
            "recorded_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    r = requests.post(f"{API}/devices/readings", json=body, headers={"X-Device-Key": key})
    r.raise_for_status()
    return body


def run_inspection(h, uid, key, truth, rng, n_readings=5, delay=0.0, verbose=False):
    r = requests.post(f"{API}/inspections/start", headers=h, json={
        "device_uid": uid, "item_category": rng.choice(CATS),
        "item_description": f"Simulated {truth} item", "latitude": LAT, "longitude": LNG})
    r.raise_for_status()
    insp_id = r.json()["id"]
    s = base_sample(truth, rng)
    for k in range(n_readings):
        if verbose:
            print(f"  sent reading {k + 1}/{n_readings} at {time.strftime('%H:%M:%S')}")
        send_reading(uid, key, insp_id, s, rng, battery=90 - k)
        time.sleep(delay)
    t0 = time.time()
    c = requests.post(f"{API}/inspections/{insp_id}/complete", headers=h)
    c.raise_for_status()
    e2e_ms = round((time.time() - t0) * 1000)
    return insp_id, c.json(), e2e_ms


def enter_lab(h, insp_id, truth):
    outcome = "positive" if truth == "suspicious" else "negative"
    r = requests.post(f"{API}/inspections/{insp_id}/lab-result", headers=h,
                      json={"outcome": outcome, "lab_reference": f"SIM-LAB-{insp_id}"})
    r.raise_for_status()


def evaluate(n):
    rng = random.Random(2026)
    h = login()
    uid, key = register_device(h, name="Evaluation simulator")
    truths = ["normal"] * (n // 2) + ["suspicious"] * (n - n // 2)
    rng.shuffle(truths)
    tp = fp = tn = fn = 0
    backend_ms, e2e = [], []
    for i, truth in enumerate(truths, 1):
        insp_id, res, ms = run_inspection(h, uid, key, truth, rng)
        enter_lab(h, insp_id, truth)
        backend_ms.append(res["response_time_ms"])
        e2e.append(ms)
        said = res["label"]
        if said == "suspicious" and truth == "suspicious": tp += 1
        elif said == "suspicious" and truth == "normal": fp += 1
        elif said == "normal" and truth == "normal": tn += 1
        else: fn += 1
        if i % 10 == 0:
            print(f"  ... {i}/{n} inspections done")

    div = lambda a, b: a / b if b else 0.0
    total = tp + fp + tn + fn
    acc, prec, rec = div(tp + tn, total), div(tp, tp + fp), div(tp, tp + fn)
    f1 = div(2 * prec * rec, prec + rec)
    print("\n===== EVALUATION RESULTS =====")
    print(f"Inspections: {total}  (TP={tp}  FP={fp}  TN={tn}  FN={fn})")
    print(f"Accuracy             : {acc:.3f}")
    print(f"Precision            : {prec:.3f}")
    print(f"Recall               : {rec:.3f}")
    print(f"F1                   : {f1:.3f}")
    print(f"False-positive rate  : {div(fp, fp + tn):.3f}")
    print(f"Avg model response   : {sum(backend_ms) / len(backend_ms):.0f} ms (backend to model and back)")
    print(f"Avg complete request : {sum(e2e) / len(e2e):.0f} ms (final reading to verdict)")
    print("\nThe dashboard's Model Performance page now shows these numbers too.")


def demo(mode):
    rng = random.Random()
    h = login()
    uid, key = register_device(h, name="Demo simulator")
    print(f"Device {uid} sending a '{mode}' item, a reading every 2 seconds...")
    insp_id, res, ms = run_inspection(h, uid, key, mode, rng, n_readings=8, delay=2, verbose=True)
    print("\nVERDICT:", res["label"].upper(), "| confidence", res["confidence"],
          "| severity", res["severity"], "| alert", res["alert_id"], f"| {ms} ms")
    print("Inspection id:", insp_id)


# ---------------- LIVE MODE: acts like a real device for the dashboard ----------------
def live_device(h):
    """Reuse one simulator device between runs so the dashboard isn't flooded with new devices."""
    if LIVE_DEVICE_FILE.exists():
        saved = json.loads(LIVE_DEVICE_FILE.read_text())
        probe = requests.post(f"{API}/devices/readings", headers={"X-Device-Key": saved["key"]},
                              json={"device_uid": saved["uid"], "inspection_id": None})
        if probe.status_code != 401:
            return saved["uid"], saved["key"]
    uid, key = register_device(h, uid=f"SIM-LIVE-{random.randint(100, 999)}", name="Live simulator")
    LIVE_DEVICE_FILE.write_text(json.dumps({"uid": uid, "key": key}))
    return uid, key


def active_inspection(h, uid):
    r = requests.get(f"{API}/inspections", headers=h,
                     params={"status": "in_progress", "device_uid": uid, "pageSize": 1})
    r.raise_for_status()
    rows = r.json()["data"]
    return rows[0]["id"] if rows else None


def live(mode, interval, clear=True):
    rng = random.Random()
    h = login()
    uid, key = live_device(h)
    print(f"Live device ready: {uid}")
    print(f"On the dashboard open Live Screening, pick {uid} and press Start.")
    print(f"Items will look '{mode}'. Press Ctrl+C to stop.\n")

    current, sample, battery, n = None, None, 100, 0
    while True:
        insp_id = active_inspection(h, uid)
        if insp_id != current:
            current, n = insp_id, 0
            if insp_id:
                truth = rng.choice(["normal", "suspicious"]) if mode == "random" else mode
                sample = clear_sample(truth, rng) if clear else base_sample(truth, rng)
                print(f"-> inspection {insp_id} started, streaming a '{truth}' item")
            else:
                print("-> idle (no inspection in progress)")
        idle_sample = base_sample("normal", rng)
        send_reading(uid, key, current, sample if current else idle_sample, rng, battery)
        if current:
            n += 1
            print(f"   reading {n} sent at {time.strftime('%H:%M:%S')}")
        battery = max(5, battery - (0.2 if current else 0.05))
        time.sleep(interval)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="Screening device simulator")
    p.add_argument("--evaluate", type=int, metavar="N", help="run N inspections and print metrics")
    p.add_argument("--demo", choices=["normal", "suspicious"], help="one inspection from the terminal")
    p.add_argument("--live", action="store_true", help="act as a device for inspections started on the dashboard")
    p.add_argument("--mode", choices=["normal", "suspicious", "random"], default="random",
                   help="what items look like in --live mode")
    p.add_argument("--interval", type=float, default=2.0, help="seconds between readings in --live mode")
    p.add_argument("--borderline", action="store_true",
                   help="in --live mode, allow realistic borderline items (the model may then disagree with --mode)")
    p.add_argument("--api", help="backend API base URL (default http://localhost:5000/api)")
    a = p.parse_args()
    if a.api:
        API = a.api.rstrip("/")
    try:
        if a.evaluate:
            evaluate(a.evaluate)
        elif a.demo:
            demo(a.demo)
        elif a.live:
            live(a.mode, a.interval, clear=not a.borderline)
        else:
            p.print_help()
    except KeyboardInterrupt:
        print("\nSimulator stopped.")
    except requests.exceptions.ConnectionError:
        print("Cannot connect. Are the backend (port 5000) and the ML service (port 8000) running?")
    except requests.exceptions.HTTPError as e:
        print("The server refused a request:", e.response.status_code, e.response.text)
