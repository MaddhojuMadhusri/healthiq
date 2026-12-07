import csv
import hashlib
import io
import json
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Dict, Optional

import jwt
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from database import Assessment, HealthLog, User, get_db, init_db
from ml_service import get_all_models_info, predict_image, predict_tabular
from rag_service import analyze_food_calories, answer_medical_question, extract_lab_report_values

SECRET_KEY = os.getenv("SECRET_KEY", "healthiq-dev-secret-change-in-render")
ALGORITHM = "HS256"

app = FastAPI(title="HealthIQ API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
security = HTTPBearer()


@app.on_event("startup")
def on_startup():
    init_db()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    salt, hashed = stored.split("$", 1)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000)
    return secrets.compare_digest(dk.hex(), hashed)


def create_token(user_id: int) -> str:
    payload = {"sub": str(user_id), "exp": datetime.now(timezone.utc) + timedelta(days=7)}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    try:
        payload = jwt.decode(creds.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = int(payload["sub"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def _serialize_user(user: User) -> Dict:
    bmi = None
    if user.height_cm and user.weight_kg and user.height_cm > 0:
        bmi = round(user.weight_kg / ((user.height_cm / 100.0) ** 2), 1)
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "age": user.age,
        "gender": user.gender,
        "height_cm": user.height_cm,
        "weight_kg": user.weight_kg,
        "bmi": bmi,
        "blood_group": user.blood_group,
        "allergies": user.allergies,
    }


# --- Schemas ---
class RegisterReq(BaseModel):
    name: str
    email: EmailStr
    password: str
    age: Optional[int] = None
    gender: Optional[str] = None


class LoginReq(BaseModel):
    email: EmailStr
    password: str


class ProfileUpdateReq(BaseModel):
    name: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    blood_group: Optional[str] = None
    allergies: Optional[str] = None


class TabularPredictReq(BaseModel):
    features: Dict[str, float]


class TrackerLogReq(BaseModel):
    tracker_type: str
    value: Optional[float] = None
    unit: Optional[str] = None
    notes: Optional[str] = None


# --- Routes ---
@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "HealthIQ API"}


@app.post("/api/auth/register")
def register(req: RegisterReq, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == req.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    user = User(
        name=req.name,
        email=req.email,
        password_hash=hash_password(req.password),
        age=req.age,
        gender=req.gender,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"token": create_token(user.id), "user": _serialize_user(user)}


@app.post("/api/auth/login")
def login(req: LoginReq, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == req.email).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return {"token": create_token(user.id), "user": _serialize_user(user)}


@app.get("/api/auth/me")
def get_me(user: User = Depends(get_current_user)):
    return _serialize_user(user)


@app.put("/api/auth/profile")
def update_profile(req: ProfileUpdateReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if req.name is not None:
        user.name = req.name
    if req.age is not None:
        user.age = req.age
    if req.gender is not None:
        user.gender = req.gender
    if req.height_cm is not None:
        user.height_cm = req.height_cm
    if req.weight_kg is not None:
        user.weight_kg = req.weight_kg
    if req.blood_group is not None:
        user.blood_group = req.blood_group
    if req.allergies is not None:
        user.allergies = req.allergies
    db.commit()
    db.refresh(user)
    return _serialize_user(user)


@app.get("/api/models/info")
def models_info():
    return get_all_models_info()


@app.post("/api/predict/extract-report/{disease}")
async def extract_lab_report(
    disease: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    info = get_all_models_info()
    meta = info.get("tabular", {}).get(disease)
    if not meta:
        raise HTTPException(status_code=404, detail="Unknown disease module")
    img_bytes = await file.read()
    return extract_lab_report_values(disease, meta["features"], img_bytes)


@app.post("/api/predict/tabular/{disease}")
def run_tabular_prediction(
    disease: str,
    req: TabularPredictReq,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        result = predict_tabular(disease, req.features)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

    record = Assessment(
        user_id=user.id,
        disease_key=disease,
        assessment_type="tabular",
        prediction_label=result["prediction"],
        probability=result["probability"],
        explanation_json=json.dumps(result),
    )
    db.add(record)
    db.commit()
    return result


@app.post("/api/predict/image/{disease}")
async def run_image_prediction(
    disease: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    img_bytes = await file.read()
    try:
        result = predict_image(disease, img_bytes)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

    record = Assessment(
        user_id=user.id,
        disease_key=disease,
        assessment_type="image",
        prediction_label=result["prediction"],
        probability=result["probability"],
        explanation_json=json.dumps(result),
    )
    db.add(record)
    db.commit()
    return result


@app.get("/api/assessments")
def list_assessments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Assessment)
        .filter(Assessment.user_id == user.id)
        .order_by(Assessment.created_at.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": r.id,
            "disease_key": r.disease_key,
            "assessment_type": r.assessment_type,
            "prediction_label": r.prediction_label,
            "probability": r.probability,
            "created_at": r.created_at.isoformat(),
            "details": json.loads(r.explanation_json),
        }
        for r in rows
    ]


@app.get("/api/trackers")
def list_tracker_logs(
    tracker_type: Optional[str] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(HealthLog).filter(HealthLog.user_id == user.id)
    if tracker_type:
        q = q.filter(HealthLog.tracker_type == tracker_type)
    rows = q.order_by(HealthLog.logged_at.desc()).limit(200).all()
    return [
        {
            "id": r.id,
            "tracker_type": r.tracker_type,
            "value": r.value,
            "unit": r.unit,
            "notes": r.notes,
            "logged_at": r.logged_at.isoformat(),
        }
        for r in rows
    ]


@app.post("/api/trackers")
def create_tracker_log(
    req: TrackerLogReq,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    log = HealthLog(
        user_id=user.id,
        tracker_type=req.tracker_type,
        value=req.value,
        unit=req.unit,
        notes=req.notes,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return {
        "id": log.id,
        "tracker_type": log.tracker_type,
        "value": log.value,
        "unit": log.unit,
        "notes": log.notes,
        "logged_at": log.logged_at.isoformat(),
    }


@app.delete("/api/trackers/{log_id}")
def delete_tracker_log(log_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    log = db.query(HealthLog).filter(HealthLog.id == log_id, HealthLog.user_id == user.id).first()
    if not log:
        raise HTTPException(status_code=404, detail="Log not found")
    db.delete(log)
    db.commit()
    return {"deleted": True}


@app.get("/api/trackers/analytics")
def tracker_analytics(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(HealthLog).filter(HealthLog.user_id == user.id).all()
    summary: Dict[str, Dict] = {}
    for r in rows:
        t = r.tracker_type
        if t not in summary:
            summary[t] = {"count": 0, "total": 0.0, "latest_value": None, "unit": r.unit or ""}
        summary[t]["count"] += 1
        if r.value is not None:
            summary[t]["total"] = round(summary[t]["total"] + r.value, 2)
            summary[t]["latest_value"] = r.value
    return {"total_logs": len(rows), "by_tracker": summary}


@app.get("/api/trackers/export")
def export_trackers_csv(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(HealthLog).filter(HealthLog.user_id == user.id).order_by(HealthLog.logged_at.desc()).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["ID", "Tracker", "Value", "Unit", "Notes", "Logged At"])
    for r in rows:
        writer.writerow([r.id, r.tracker_type, r.value, r.unit, r.notes, r.logged_at.isoformat()])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=healthiq_records.csv"},
    )


@app.post("/api/chat")
async def medical_chat(
    request: Request,
    user: User = Depends(get_current_user),
):
    content_type = request.headers.get("content-type", "")
    msg, language, img_bytes, mime_type = "", "English", None, None

    if "application/json" in content_type:
        body = await request.json()
        msg = str(body.get("message", ""))
        language = str(body.get("language", "English"))
    else:
        form = await request.form()
        msg = str(form.get("message", ""))
        language = str(form.get("language", "English"))
        image = form.get("image")
        if image and hasattr(image, "read"):
            img_bytes = await image.read()
            mime_type = getattr(image, "content_type", None)

    return answer_medical_question(msg, image_bytes=img_bytes, mime_type=mime_type, language=language)


@app.post("/api/nutrition/analyze")
async def analyze_nutrition(
    request: Request,
    user: User = Depends(get_current_user),
):
    content_type = request.headers.get("content-type", "")
    food_text, img_bytes, mime_type = "", None, None

    if "application/json" in content_type:
        body = await request.json()
        food_text = str(body.get("food_text", ""))
    else:
        form = await request.form()
        food_text = str(form.get("food_text", ""))
        image = form.get("image")
        if image and hasattr(image, "read"):
            img_bytes = await image.read()
            mime_type = getattr(image, "content_type", None)

    return analyze_food_calories(food_text=food_text, image_bytes=img_bytes, mime_type=mime_type)