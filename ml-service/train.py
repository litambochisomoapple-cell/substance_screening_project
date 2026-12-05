# train.py - four learners compete, the best one is saved
import json
import joblib
import matplotlib
matplotlib.use("Agg")            # draw pictures without opening a window
import matplotlib.pyplot as plt
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.svm import SVC
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import (accuracy_score, precision_score, recall_score,
                             f1_score, confusion_matrix)

FEATURES = ["mq2_value", "mq135_value", "mq138_value", "temperature_c", "humidity_pct"]
MAX_FPR = 0.10   # we accept at most 10% false alarms

df = pd.read_csv("data.csv")
X = df[FEATURES]
y = (df["label"] == "suspicious").astype(int)   # 1 = suspicious, 0 = normal

# 80% to study, 20% for the exam (same mix of normal/suspicious in both)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, stratify=y, random_state=42)

models = {
    "DecisionTree": DecisionTreeClassifier(max_depth=6, random_state=42),
    "RandomForest": RandomForestClassifier(n_estimators=200, random_state=42),
    "SVM": make_pipeline(StandardScaler(), SVC(probability=True, random_state=42)),
    "kNN": make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=7)),
}

results = []
for name, model in models.items():
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    tn, fp, fn, tp = confusion_matrix(y_test, pred).ravel()
    results.append({
        "name": name,
        "accuracy": accuracy_score(y_test, pred),
        "precision": precision_score(y_test, pred),
        "recall": recall_score(y_test, pred),
        "f1": f1_score(y_test, pred),
        "fpr": fp / (fp + tn),
        "tp": int(tp), "fp": int(fp), "tn": int(tn), "fn": int(fn),
    })

# ---- Scoreboard ----
print("\nSCOREBOARD (exam on 400 unseen readings)")
print(f"{'Model':<14}{'Acc':>7}{'Prec':>7}{'Recall':>8}{'F1':>7}{'FPR':>7}")
for r in results:
    print(f"{r['name']:<14}{r['accuracy']:>7.3f}{r['precision']:>7.3f}"
          f"{r['recall']:>8.3f}{r['f1']:>7.3f}{r['fpr']:>7.3f}")

# ---- Pick the winner: highest recall, as long as false alarms stay low ----
eligible = [r for r in results if r["fpr"] <= MAX_FPR] or results
best = max(eligible, key=lambda r: (r["recall"], r["f1"]))
print(f"\nWINNER: {best['name']}  (recall {best['recall']:.3f}, false-alarm rate {best['fpr']:.3f})")

# ---- Save the winner and its numbers ----
joblib.dump({"model": models[best["name"]], "features": FEATURES}, "model.joblib")
with open("metrics.json", "w") as f:
    json.dump({"best": best["name"], "training_samples": len(X_train), "results": results}, f, indent=2)

# ---- Picture 1: comparison chart ----
names = [r["name"] for r in results]
metrics = ["accuracy", "precision", "recall", "f1"]
width = 0.2
plt.figure(figsize=(9, 5))
for i, m in enumerate(metrics):
    plt.bar([x + i * width for x in range(len(names))], [r[m] for r in results], width, label=m)
plt.xticks([x + 1.5 * width for x in range(len(names))], names)
plt.ylim(0, 1.05)
plt.title("Model comparison on the test set")
plt.legend()
plt.tight_layout()
plt.savefig("model_comparison.png", dpi=150)
plt.close()

# ---- Picture 2: confusion matrix of the winner ----
cm = [[best["tn"], best["fp"]], [best["fn"], best["tp"]]]
plt.figure(figsize=(4.5, 4))
plt.imshow(cm, cmap="Blues")
for i in range(2):
    for j in range(2):
        plt.text(j, i, cm[i][j], ha="center", va="center", fontsize=16)
plt.xticks([0, 1], ["normal", "suspicious"])
plt.yticks([0, 1], ["normal", "suspicious"])
plt.xlabel("Model said")
plt.ylabel("Truth")
plt.title(f"Confusion matrix: {best['name']}")
plt.tight_layout()
plt.savefig("confusion_matrix.png", dpi=150)
plt.close()

print("\nSaved: model.joblib, metrics.json, model_comparison.png, confusion_matrix.png")