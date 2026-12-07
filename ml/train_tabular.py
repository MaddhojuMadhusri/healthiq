import io
import json
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
import requests
import shap
from sklearn.datasets import load_breast_cancer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

ARTIFACT_DIR = Path("backend/artifacts/tabular")
DATA_DIR = Path("ml/data")
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
DATA_DIR.mkdir(parents=True, exist_ok=True)


def fetch_csv(url: str, local_name: str, **read_csv_kwargs) -> pd.DataFrame:
    local_path = DATA_DIR / local_name
    if local_path.exists():
        return pd.read_csv(local_path, **read_csv_kwargs)
    resp = requests.get(url, timeout=30)
    resp.raise_for_status()
    local_path.write_bytes(resp.content)
    return pd.read_csv(io.BytesIO(resp.content), **read_csv_kwargs)


def load_diabetes():
    cols = [
        "pregnancies", "glucose", "blood_pressure", "skin_thickness",
        "insulin", "bmi", "diabetes_pedigree", "age", "target"
    ]
    url = "https://raw.githubusercontent.com/jbrownlee/Datasets/master/pima-indians-diabetes.data.csv"
    df = fetch_csv(url, "diabetes.csv", header=None, names=cols)
    # Replace physiologically impossible zeros with NaN for imputation
    for col in ["glucose", "blood_pressure", "skin_thickness", "insulin", "bmi"]:
        df[col] = df[col].replace(0, np.nan)
    X = df.drop(columns=["target"])
    y = df["target"].astype(int)
    return X, y, "Diabetes Risk (Pima Indians Clinical Dataset)"


def load_breast_cancer_data():
    data = load_breast_cancer(as_frame=True)
    # Use the 10 primary clinical "mean" measurements for a clean user form
    selected = [
        "mean radius", "mean texture", "mean perimeter", "mean area",
        "mean smoothness", "mean compactness", "mean concavity",
        "mean concave points", "mean symmetry", "mean fractal dimension"
    ]
    X = data.data[selected].copy()
    X.columns = [c.replace(" ", "_") for c in selected]
    # Flip target so 1 = Malignant (High Risk), 0 = Benign (Low Risk)
    y = (data.target == 0).astype(int)
    return X, y, "Breast Cancer Risk (Wisconsin Diagnostic Dataset)"


def load_heart():
    cols = [
        "age", "sex", "cp", "trestbps", "chol", "fbs", "restecg",
        "thalach", "exang", "oldpeak", "slope", "ca", "thal", "target"
    ]
    url = "https://archive.ics.uci.edu/ml/machine-learning-databases/heart-disease/processed.cleveland.data"
    df = fetch_csv(url, "heart.csv", header=None, names=cols, na_values="?")
    X = df.drop(columns=["target"]).apply(pd.to_numeric, errors="coerce")
    y = (df["target"].astype(float) > 0).astype(int)
    return X, y, "Heart Disease Risk (UCI Cleveland Dataset)"


def load_kidney():
    urls = [
        "https://raw.githubusercontent.com/PacktPublishing/Hands-On-Data-Preprocessing-in-Python/main/Chapter11/kidney_disease.csv",
        "https://raw.githubusercontent.com/ArjunAnil2000/Chronic-Kidney-Disease-dataset/master/kidney_disease.csv",
    ]
    df = None
    for url in urls:
        try:
            df = fetch_csv(url, "kidney.csv", na_values=["?", "\t?"])
            break
        except Exception:
            continue
    if df is None:
        raise RuntimeError("Could not download kidney.csv from any mirror.")

    df.columns = [str(c).strip().lower().replace(" ", "_") for c in df.columns]

    # Find target column
    target_col = next((c for c in ["classification", "class", "ckd", "target"] if c in df.columns), df.columns[-1])
    y_raw = df[target_col].astype(str).str.strip().str.lower()
    y = y_raw.map({"ckd": 1, "notckd": 0, "1": 1, "0": 0, "yes": 1, "no": 0})

    # Convert all clinical columns (excluding id & target) to numeric and keep columns with >=50% valid numbers
    drop_cols = {target_col, "id", "unnamed:_0"}
    candidate_cols = [c for c in df.columns if c not in drop_cols]
    X_all = df[candidate_cols].apply(pd.to_numeric, errors="coerce")
    valid_cols = [c for c in X_all.columns if X_all[c].notna().mean() >= 0.5]
    X = X_all[valid_cols]

    valid = y.notna()
    return X.loc[valid].reset_index(drop=True), y.loc[valid].astype(int).reset_index(drop=True), "Chronic Kidney Disease (UCI CKD Dataset)"


def load_liver():
    cols = [
        "age", "gender", "total_bilirubin", "direct_bilirubin",
        "alkaline_phosphotase", "alamine_aminotransferase",
        "aspartate_aminotransferase", "total_proteins", "albumin",
        "albumin_globulin_ratio", "target"
    ]
    url = "https://archive.ics.uci.edu/ml/machine-learning-databases/00225/Indian%20Liver%20Patient%20Dataset%20(ILPD).csv"
    df = fetch_csv(url, "liver.csv", header=None, names=cols)
    df["gender"] = df["gender"].map({"Male": 1, "Female": 0}).fillna(1)
    X = df.drop(columns=["target"]).apply(pd.to_numeric, errors="coerce")
    # ILPD: 1 = Liver patient, 2 = Non-liver patient
    y = (df["target"].astype(int) == 1).astype(int)
    return X, y, "Liver Disease Risk (UCI Indian Liver Patient Dataset)"


def extract_positive_shap(shap_vals) -> np.ndarray:
    if isinstance(shap_vals, list):
        return np.asarray(shap_vals[1])[0]
    arr = np.asarray(shap_vals)
    if arr.ndim == 3:
        return arr[0, :, 1]
    return arr[0]


def evaluate_model(model, X_test, y_test):
    preds = model.predict(X_test)
    probs = model.predict_proba(X_test)[:, 1]
    return {
        "accuracy": round(float(accuracy_score(y_test, preds)), 4),
        "precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
        "f1": round(float(f1_score(y_test, preds, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_test, probs)), 4),
    }


def train_one(key: str, loader):
    print(f"\n=== Training: {key.upper()} ===")
    X, y, title = loader()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    imputer = SimpleImputer(strategy="median")
    scaler = StandardScaler()

    X_train_imp = imputer.fit_transform(X_train)
    X_test_imp = imputer.transform(X_test)
    X_train_scaled = scaler.fit_transform(X_train_imp)
    X_test_scaled = scaler.transform(X_test_imp)

    candidates = {
        "random_forest": RandomForestClassifier(
            n_estimators=200, max_depth=8, class_weight="balanced", random_state=42
        ),
        "xgboost": XGBClassifier(
            n_estimators=200, max_depth=4, learning_rate=0.05,
            subsample=0.8, colsample_bytree=0.8, eval_metric="logloss", random_state=42
        ),
    }

    results = {}
    trained = {}
    for name, clf in candidates.items():
        clf.fit(X_train_scaled, y_train)
        results[name] = evaluate_model(clf, X_test_scaled, y_test)
        trained[name] = clf
        print(f"  {name:14s} -> AUC: {results[name]['roc_auc']:.4f} | F1: {results[name]['f1']:.4f} | Acc: {results[name]['accuracy']:.4f}")

    best_name = max(results, key=lambda m: results[m]["roc_auc"])
    best_model = trained[best_name]
    print(f"  Selected best: {best_name} (ROC-AUC {results[best_name]['roc_auc']:.4f})")

    # Verify SHAP TreeExplainer works cleanly on a sample row
    explainer = shap.TreeExplainer(best_model)
    sample_shap = extract_positive_shap(explainer.shap_values(X_test_scaled[:1]))
    assert len(sample_shap) == X.shape[1], "SHAP vector length mismatch"

    # Save artifacts
    disease_dir = ARTIFACT_DIR / key
    disease_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {"model": best_model, "imputer": imputer, "scaler": scaler, "features": list(X.columns)},
        disease_dir / "bundle.joblib",
    )

    feature_stats = []
    for col in X.columns:
        s = X[col].dropna()
        feature_stats.append({
            "name": col,
            "label": col.replace("_", " ").title(),
            "min": round(float(s.min()), 3),
            "max": round(float(s.max()), 3),
            "default": round(float(s.median()), 3),
        })

    meta = {
        "key": key,
        "title": title,
        "best_model": best_name,
        "metrics": results,
        "features": feature_stats,
        "samples": int(len(X)),
    }
    (disease_dir / "metadata.json").write_text(json.dumps(meta, indent=2))
    return meta


def main():
    datasets = {
        "diabetes": load_diabetes,
        "breast_cancer": load_breast_cancer_data,
        "heart": load_heart,
        "kidney": load_kidney,
        "liver": load_liver,
    }
    summary = {}
    for key, loader in datasets.items():
        summary[key] = train_one(key, loader)

    (ARTIFACT_DIR / "summary.json").write_text(json.dumps(summary, indent=2))
    print("\nAll 5 tabular models trained, SHAP-verified, and saved to backend/artifacts/tabular/!")


if __name__ == "__main__":
    main()