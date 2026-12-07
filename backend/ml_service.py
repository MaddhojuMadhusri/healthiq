import base64
import io
import json
from pathlib import Path
from typing import Any, Dict

import joblib
import numpy as np
import pandas as pd
import shap
import torch # type: ignore
import torch.nn as nn # type: ignore
from PIL import Image
from torchvision import models, transforms

BASE_DIR = Path(__file__).resolve().parent
TABULAR_DIR = BASE_DIR / "artifacts" / "tabular"
IMAGE_DIR = BASE_DIR / "artifacts" / "image"

_tabular_cache: Dict[str, Any] = {}
_image_cache: Dict[str, Any] = {}

IMAGE_TF = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
])


def get_all_models_info() -> Dict[str, Any]:
    tabular_summary = json.loads((TABULAR_DIR / "summary.json").read_text())
    image_summary = json.loads((IMAGE_DIR / "image_summary.json").read_text())
    return {"tabular": tabular_summary, "image": image_summary}


def _load_tabular(disease: str):
    if disease not in _tabular_cache:
        bundle_path = TABULAR_DIR / disease / "bundle.joblib"
        meta_path = TABULAR_DIR / disease / "metadata.json"
        if not bundle_path.exists():
            raise ValueError(f"Unknown tabular disease: {disease}")
        bundle = joblib.load(bundle_path)
        meta = json.loads(meta_path.read_text())
        explainer = shap.TreeExplainer(bundle["model"])
        _tabular_cache[disease] = {"bundle": bundle, "meta": meta, "explainer": explainer}
    return _tabular_cache[disease]


def predict_tabular(disease: str, payload: Dict[str, float]) -> Dict[str, Any]:
    entry = _load_tabular(disease)
    bundle = entry["bundle"]
    features = bundle["features"]

    row = pd.DataFrame([[payload.get(f, np.nan) for f in features]], columns=features)
    X_imp = bundle["imputer"].transform(row)
    X_scaled = bundle["scaler"].transform(X_imp)

    model = bundle["model"]
    prob = float(model.predict_proba(X_scaled)[0][1])
    label = "High Risk" if prob >= 0.5 else "Low Risk"

    shap_raw = entry["explainer"].shap_values(X_scaled)
    if isinstance(shap_raw, list):
        shap_vec = np.asarray(shap_raw[1])[0]
    else:
        arr = np.asarray(shap_raw)
        shap_vec = arr[0, :, 1] if arr.ndim == 3 else arr[0]

    contributions = []
    for feat, val, sv in zip(features, X_imp[0], shap_vec):
        contributions.append({
            "feature": feat,
            "label": feat.replace("_", " ").title(),
            "value": round(float(val), 3),
            "shap_value": round(float(sv), 4),
            "impact": "increases_risk" if sv > 0 else "decreases_risk",
        })
    contributions.sort(key=lambda x: abs(x["shap_value"]), reverse=True)

    return {
        "disease": disease,
        "title": entry["meta"]["title"],
        "model_used": entry["meta"]["best_model"],
        "prediction": label,
        "probability": round(prob, 4),
        "risk_percent": round(prob * 100, 1),
        "shap_contributions": contributions[:8],
        "disclaimer": "AI risk estimates are for educational/research support only and do not replace clinical diagnosis.",
    }


def _load_image_model(disease: str):
    if disease not in _image_cache:
        weights_path = IMAGE_DIR / f"{disease}_mobilenetv2.pth"
        if not weights_path.exists():
            raise ValueError(f"Unknown image disease: {disease}")
        model = models.mobilenet_v2(weights=None)
        model.classifier[1] = nn.Linear(model.last_channel, 2)
        model.load_state_dict(torch.load(weights_path, map_location="cpu", weights_only=True))
        model.eval()
        summary = json.loads((IMAGE_DIR / "image_summary.json").read_text())
        _image_cache[disease] = {"model": model, "meta": summary[disease]}
    return _image_cache[disease]


def _heatmap_overlay_base64(pil_img: Image.Image, cam: np.ndarray) -> str:
    base = pil_img.resize((224, 224)).convert("RGB")
    cam_norm = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)
    cam_img = Image.fromarray((cam_norm * 255).astype(np.uint8)).resize((224, 224), Image.BILINEAR)
    heat = np.asarray(cam_img, dtype=np.float32) / 255.0

    # Simple jet-like RGB colormap without OpenCV
    r = np.clip(1.5 - np.abs(4 * heat - 3), 0, 1)
    g = np.clip(1.5 - np.abs(4 * heat - 2), 0, 1)
    b = np.clip(1.5 - np.abs(4 * heat - 1), 0, 1)
    color_map = (np.stack([r, g, b], axis=-1) * 255).astype(np.uint8)

    base_arr = np.asarray(base, dtype=np.float32)
    blended = np.clip(0.58 * base_arr + 0.42 * color_map.astype(np.float32), 0, 255).astype(np.uint8)

    buf = io.BytesIO()
    Image.fromarray(blended).save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("utf-8")


def predict_image(disease: str, image_bytes: bytes) -> Dict[str, Any]:
    entry = _load_image_model(disease)
    model = entry["model"]
    meta = entry["meta"]

    pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    tensor = IMAGE_TF(pil_img).unsqueeze(0)

    activations, gradients = [], []
    target_layer = model.features[-1]

    def fwd_hook(_, __, output):
        activations.append(output.detach())

    def bwd_hook(_, __, grad_out):
        gradients.append(grad_out[0].detach())

    h1 = target_layer.register_forward_hook(fwd_hook)
    h2 = target_layer.register_full_backward_hook(bwd_hook)

    try:
        model.zero_grad()
        logits = model(tensor)
        probs = torch.softmax(logits, dim=1)[0]
        pred_idx = int(torch.argmax(probs).item())
        pos_prob = float(probs[1].item())

        logits[0, pred_idx].backward()
        act = activations[0][0]
        grad = gradients[0][0]
        weights = grad.mean(dim=(1, 2), keepdim=True)
        cam = torch.relu((weights * act).sum(dim=0)).numpy()
    finally:
        h1.remove()
        h2.remove()

    overlay_b64 = _heatmap_overlay_base64(pil_img, cam)
    classes = meta["classes"]

    return {
        "disease": disease,
        "title": meta["title"],
        "architecture": meta["architecture"],
        "prediction": classes[pred_idx],
        "probability": round(pos_prob, 4),
        "risk_percent": round(pos_prob * 100, 1),
        "gradcam_image": overlay_b64,
        "explanation": "Warm (red/yellow) regions in the Grad-CAM heatmap indicate the areas that most strongly influenced the CNN's classification.",
        "disclaimer": "AI image analysis is for research/educational decision support only and must be reviewed by a qualified clinician.",
    }