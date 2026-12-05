# generate_data.py - makes 2,000 pretend sensor readings
import numpy as np
import pandas as pd

rng = np.random.default_rng(42)   # same "random" numbers every time
N = 2000                          # how many rows
labels = rng.choice(["normal", "suspicious"], size=N, p=[0.5, 0.5])

rows = []
for label in labels:
    # Temperature and humidity of the room
    temp = rng.normal(27, 4)
    hum = rng.normal(55, 10)

    if label == "normal":
        mq2, mq135, mq138 = rng.normal(250, 45), rng.normal(170, 30), rng.normal(90, 20)
    else:
        # suspicious = shifted AND noisier gas readings
        mq2, mq135, mq138 = rng.normal(340, 75), rng.normal(230, 55), rng.normal(140, 40)

    # Real MQ sensors drift with heat and humidity, so we nudge all three
    drift = 1 + 0.01 * (temp - 25) + 0.004 * (hum - 50)
    rows.append({
        "mq2_value": round(mq2 * drift, 2),
        "mq135_value": round(mq135 * drift, 2),
        "mq138_value": round(mq138 * drift, 2),
        "temperature_c": round(temp, 2),
        "humidity_pct": round(hum, 2),
        "label": label,
    })

df = pd.DataFrame(rows)
df.to_csv("data.csv", index=False)
print("Saved", len(df), "rows to data.csv")
print(df["label"].value_counts())
print(df.head())