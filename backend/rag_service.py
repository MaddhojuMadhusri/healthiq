import base64
import io
import json
import os
import re
from typing import Dict, List, Optional
import requests
from PIL import Image
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

KNOWLEDGE_BASE = [
    {
        "topic": "Diabetes & Blood Glucose",
        "content": "Diabetes is a chronic condition characterized by elevated blood glucose levels. Normal fasting blood glucose is typically 70-99 mg/dL; 100-125 mg/dL indicates prediabetes, and 126 mg/dL or higher on two separate tests indicates diabetes. Key risk factors include high BMI, sedentary lifestyle, age, and family history.",
        "source": "CDC — National Diabetes Statistics & Guidelines",
    },
    {
        "topic": "Heart Disease & Cholesterol",
        "content": "Cardiovascular disease risk is influenced by blood pressure, total cholesterol, LDL/HDL balance, resting ECG findings, and exercise-induced chest pain (angina). Healthy blood pressure is generally below 120/80 mmHg, and desirable total cholesterol is typically below 200 mg/dL.",
        "source": "American Heart Association (AHA) & WHO",
    },
    {
        "topic": "Chronic Kidney Disease (CKD)",
        "content": "Chronic kidney disease involves gradual loss of kidney function. Key clinical markers include elevated serum creatinine, blood urea nitrogen, albumin in urine (albuminuria), low hemoglobin, and high blood pressure. Early detection slows progression.",
        "source": "National Kidney Foundation (NKF) & NIH NIDDK",
    },
    {
        "topic": "Liver Health & Enzymes",
        "content": "Liver function tests measure bilirubin, alkaline phosphatase (ALP), alanine aminotransferase (ALT), aspartate aminotransferase (AST), total proteins, and albumin. Elevated bilirubin or transaminases (ALT/AST) can signal liver inflammation, fatty liver, or bile duct obstruction.",
        "source": "NIH MedlinePlus — Liver Function Tests",
    },
    {
        "topic": "Breast Cancer Screening",
        "content": "Breast cancer diagnostic features from fine-needle aspiration (FNA) evaluate cell nucleus radius, texture, perimeter, area, concavity, and symmetry. Regular screening mammograms and prompt clinical evaluation of any lump improve early detection outcomes.",
        "source": "WHO & National Cancer Institute (NCI)",
    },
    {
        "topic": "Malaria Blood Smear",
        "content": "Malaria is caused by Plasmodium parasites transmitted by Anopheles mosquitoes. Microscopic examination of Giemsa-stained blood smears detects parasitized red blood cells. Common symptoms include cyclic fever, chills, headache, and fatigue.",
        "source": "World Health Organization (WHO) — Malaria Fact Sheet",
    },
    {
        "topic": "Pneumonia & Chest X-Rays",
        "content": "Pneumonia is an infection that inflames air sacs in one or both lungs, often causing cough, fever, chills, and shortness of breath. Chest X-rays typically show localized opacities or consolidation in affected lung fields.",
        "source": "CDC & NIH NHLBI — Pneumonia Overview",
    },
    {
        "topic": "Explainable AI (SHAP & Grad-CAM)",
        "content": "SHAP (SHapley Additive exPlanations) quantifies how much each clinical measurement pushes a tabular model's prediction toward higher or lower risk. Grad-CAM highlights the spatial regions in a medical image that most influenced a convolutional neural network's output.",
        "source": "HealthIQ Research Documentation",
    },
    {
        "topic": "Healthy Daily Habits (Water, Sleep, Activity)",
        "content": "Adults generally benefit from 7-9 hours of quality sleep per night, at least 150 minutes of moderate aerobic activity per week, balanced nutrition rich in fiber and lean protein, and adequate daily hydration (around 2-3 liters depending on climate and activity).",
        "source": "WHO Physical Activity & Sleep Foundation Guidelines",
    },
    {
        "topic": "Minor Cuts, Scratches & First Aid",
        "content": "For minor scratches or superficial cuts: wash hands first, gently rinse the wound with clean cool water, pat dry, apply a thin layer of plain petroleum jelly or mild antiseptic, and cover with a sterile bandage. Seek medical attention for deep wounds, uncontrolled bleeding, animal bites, or signs of infection (spreading redness, pus, warmth, or fever).",
        "source": "American Red Cross & Mayo Clinic First Aid Guidelines",
    },
]

_vectorizer = TfidfVectorizer(stop_words="english")
_docs = [f"{item['topic']} {item['content']}" for item in KNOWLEDGE_BASE]
_matrix = _vectorizer.fit_transform(_docs)

DISCLAIMER = "HealthIQ provides educational information only and cannot diagnose conditions or prescribe medication. Please consult a licensed physician."

SYSTEM_PROMPT = (
    "You are HealthIQ, a friendly, empathetic AI medical assistant. "
    "Keep your answers clear, concise, and easy for a regular person to read (around 4-8 lines unless they ask for detail). "
    "NEVER use Markdown tables (|---|), ### headings, horizontal lines (---), or **bold** asterisks. "
    "Write in plain, natural text using short paragraphs and simple bullet points starting with '• ' when listing things. "
    "If an image is uploaded, gently describe what you see, give 2-3 safe general first-aid tips, and mention when to see a doctor. "
    "Use the Retrieved Medical Context when relevant. Never definitively diagnose or prescribe medication."
)

VISION_KEYWORDS = ("qwen3.8", "muse-spark", "vision", "scout", "maverick", "llama-4", "vl", "pixtral", "multimodal")

_cached_groq_models: List[str] = []


def _compress_image(image_bytes: bytes, max_dim: int = 768) -> str:
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img.thumbnail((max_dim, max_dim))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=82)
    return base64.b64encode(buf.getvalue()).decode("utf-8")


def _get_active_groq_models(groq_key: str) -> List[str]:
    global _cached_groq_models
    if _cached_groq_models:
        return _cached_groq_models
    try:
        r = requests.get(
            "https://api.groq.com/openai/v1/models",
            headers={"Authorization": f"Bearer {groq_key}"},
            timeout=10,
        )
        r.raise_for_status()
        skip = ("whisper", "tts", "playai", "guard", "embed", "rerank", "moderation", "audio", "speech", "orpheus")
        ids = [
            m["id"]
            for m in r.json().get("data", [])
            if m.get("id") and not any(s in m["id"].lower() for s in skip)
        ]

        def speed_rank(model_id: str) -> int:
            low = model_id.lower()
            if any(k in low for k in ("instant", "8b", "7b", "20b", "mini", "fast")):
                return 0
            if any(k in low for k in ("27b", "32b", "17b")):
                return 1
            return 2

        ids.sort(key=speed_rank)
        _cached_groq_models = ids
        return ids
    except Exception as e:
        print("GROQ LIST MODELS ERROR:", e)
        return []


def _call_groq(
    query: str,
    context: str,
    image_bytes: Optional[bytes] = None,
    mime_type: Optional[str] = None,
    language: str = "English",
) -> Optional[str]:
    groq_key = os.getenv("GROQ_API_KEY")
    if not groq_key:
        return None

    available = _get_active_groq_models(groq_key)
    if not available:
        return None

    user_text = query.strip()
    if not user_text:
        user_text = (
            "Please look at this uploaded image and tell me what you notice and what general care steps I should consider."
            if image_bytes
            else "Hello"
        )

    lang_instruction = (
        f"\nIMPORTANT: Write your entire response clearly in {language}."
        if language and language.lower() != "english"
        else ""
    )
    user_prompt = f"Retrieved Medical Context:\n{context or 'None'}{lang_instruction}\n\nUser Message: {user_text}"

    if image_bytes:
        vision_models = [m for m in available if any(k in m.lower() for k in VISION_KEYWORDS)]
        if not vision_models:
            return (
                "Your current Groq API account does not have a vision-enabled model active right now, "
                "so I cannot visually inspect this photo yet."
            )
        img_b64 = _compress_image(image_bytes, max_dim=640)
        content_items: List[Dict] = [
            {"type": "text", "text": user_prompt},
            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{img_b64}"}},
        ]
        models_to_try = vision_models[:2]
    else:
        content_items = None
        models_to_try = available[:2]

    for model_name in models_to_try:
        try:
            r = requests.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}"},
                json={
                    "model": model_name,
                    "max_tokens": 420,
                    "messages": [
                        {"role": "system", "content": SYSTEM_PROMPT},
                        {"role": "user", "content": content_items if image_bytes else user_prompt},
                    ],
                },
                timeout=20,
            )
            if r.status_code != 200:
                print(f"GROQ ({model_name}) {r.status_code}:", r.text)
                continue
            return r.json()["choices"][0]["message"]["content"]
        except Exception as e:
            print(f"GROQ ({model_name}) ERROR:", e)

    return None


def answer_medical_question(
    query: str,
    image_bytes: Optional[bytes] = None,
    mime_type: Optional[str] = None,
    language: str = "English",
) -> Dict:
    clean = query.strip().lower().strip("!.?")

    if not image_bytes and language.lower() == "english" and clean in {
        "hi", "hello", "hey", "hii", "hiii", "good morning", "good evening", "good afternoon", "how are you", "thanks", "thank you"
    }:
        return {
            "answer": "Hello! I'm doing great and ready to help. Ask me any health question, use the mic button to speak, or upload an image!",
            "references": [],
            "disclaimer": DISCLAIMER,
        }

    search_text = query.strip() or ("scratch cut injury wound first aid" if image_bytes else "")
    retrieved: List[Dict] = []
    if search_text:
        q_vec = _vectorizer.transform([search_text])
        sims = cosine_similarity(q_vec, _matrix)[0]
        top_indices = [int(i) for i in sims.argsort()[::-1][:2] if sims[i] >= 0.15]
        retrieved = [KNOWLEDGE_BASE[i] for i in top_indices]

    context_text = "\n".join(f"- {r['topic']}: {r['content']} (Source: {r['source']})" for r in retrieved)
    refs = [{"topic": r["topic"], "source": r["source"]} for r in retrieved]

    llm_reply = _call_groq(query, context_text, image_bytes=image_bytes, mime_type=mime_type, language=language)
    if llm_reply:
        return {"answer": llm_reply, "references": refs, "disclaimer": DISCLAIMER}

    if retrieved:
        return {
            "answer": " ".join(r["content"] for r in retrieved),
            "references": refs,
            "disclaimer": DISCLAIMER,
        }

    return {
        "answer": "Please ensure GROQ_API_KEY is configured in your backend terminal to enable AI chat.",
        "references": [],
        "disclaimer": DISCLAIMER,
    }


def extract_lab_report_values(
    disease: str,
    features: List[Dict],
    image_bytes: bytes,
) -> Dict:
    groq_key = os.getenv("GROQ_API_KEY")
    if not groq_key:
        return {"extracted": {}, "notes": "GROQ_API_KEY not set in backend."}

    available = _get_active_groq_models(groq_key)
    vision_models = [m for m in available if any(k in m.lower() for k in VISION_KEYWORDS)]
    if not vision_models:
        return {"extracted": {}, "notes": "No vision model available on current Groq key."}

    feature_desc = "\n".join(f'- "{f["name"]}": {f["label"]}' for f in features)
    prompt = (
        f"You are a clinical lab report OCR parser for a {disease} assessment form. "
        "Read the uploaded lab report image and extract ONLY the numeric values that match these exact keys:\n"
        f"{feature_desc}\n\n"
        "Rules:\n"
        "1. Only include keys clearly present on the lab report. Do NOT guess missing values.\n"
        "2. For sex/gender, use 1 for Male and 0 for Female.\n"
        "3. Reply ONLY with valid JSON in this exact format:\n"
        '{"extracted": {"key_name": 123.4}, "notes": "Brief 1-sentence summary of what was detected"}'
    )

    img_b64 = _compress_image(image_bytes, max_dim=1024)
    user_content = [
        {"type": "text", "text": prompt},
        {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{img_b64}"}},
    ]

    for model_name in vision_models[:2]:
        try:
            r = requests.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}"},
                json={
                    "model": model_name,
                    "max_tokens": 300,
                    "messages": [
                        {"role": "system", "content": "Output strictly valid JSON with numeric values only."},
                        {"role": "user", "content": user_content},
                    ],
                },
                timeout=25,
            )
            if r.status_code != 200:
                continue
            raw = r.json()["choices"][0]["message"]["content"]
            match = re.search(r"\{.*\}", raw, re.DOTALL)
            if match:
                parsed = json.loads(match.group(0))
                valid_keys = {f["name"] for f in features}
                clean_extracted = {}
                for k, v in (parsed.get("extracted") or {}).items():
                    if k in valid_keys and v is not None:
                        try:
                            clean_extracted[k] = float(v)
                        except (ValueError, TypeError):
                            pass
                return {
                    "extracted": clean_extracted,
                    "notes": str(parsed.get("notes", f"Extracted {len(clean_extracted)} value(s) from lab report.")),
                }
        except Exception as e:
            print(f"LAB EXTRACT ({model_name}) ERROR:", e)

    return {"extracted": {}, "notes": "Could not read values from this image. Try a clearer photo."}


COMMON_FOOD_CALORIES = {
    "idli": (58, "1 piece"),
    "dosa": (168, "1 plain dosa"),
    "masala dosa": (350, "1 dosa"),
    "poha": (250, "1 bowl"),
    "upma": (230, "1 bowl"),
    "roti": (105, "1 roti"),
    "chapati": (105, "1 chapati"),
    "paratha": (260, "1 paratha"),
    "rice": (205, "1 cup cooked"),
    "dal": (180, "1 bowl"),
    "dal rice": (385, "1 bowl"),
    "biryani": (490, "1 plate"),
    "chicken biryani": (520, "1 plate"),
    "veg biryani": (410, "1 plate"),
    "paneer": (265, "100g"),
    "paneer tikka": (310, "1 serving"),
    "egg": (78, "1 boiled egg"),
    "omelette": (155, "2 eggs"),
    "banana": (105, "1 medium"),
    "apple": (95, "1 medium"),
    "oats": (190, "1 bowl"),
    "milk": (122, "1 glass"),
    "coffee": (65, "1 cup"),
    "tea": (55, "1 cup chai"),
    "samosa": (260, "1 piece"),
    "sandwich": (280, "1 sandwich"),
    "salad": (150, "1 bowl"),
    "curd": (100, "1 bowl"),
    "chicken curry": (320, "1 bowl"),
}


def analyze_food_calories(
    food_text: str = "",
    image_bytes: Optional[bytes] = None,
    mime_type: Optional[str] = None,
) -> Dict:
    clean = food_text.strip().lower()

    if clean and not image_bytes:
        qty_match = re.match(r"^\s*(\d+(?:\.\d+)?)\s+(.*)$", clean)
        qty = float(qty_match.group(1)) if qty_match else 1.0
        item_part = qty_match.group(2).strip() if qty_match else clean
        item_singular = item_part.rstrip("s")

        for key, (kcal, unit_desc) in sorted(COMMON_FOOD_CALORIES.items(), key=lambda x: -len(x[0])):
            if key in item_part or key == item_singular:
                total_kcal = round(kcal * qty)
                return {
                    "food_name": food_text.strip().title(),
                    "calories": total_kcal,
                    "notes": f"Auto-estimated ({qty:g} × {unit_desc})",
                }

    groq_key = os.getenv("GROQ_API_KEY")
    if not groq_key:
        return {"food_name": food_text.strip() or "Meal", "calories": 300, "notes": "Estimated average meal"}

    available = _get_active_groq_models(groq_key)
    if not available:
        return {"food_name": food_text.strip() or "Meal", "calories": 300, "notes": "Estimated meal"}

    prompt = (
        "Identify the food item(s) and estimate total calories. "
        "Reply ONLY with valid JSON in this exact format and nothing else: "
        '{"food_name": "Short Meal Name", "calories": 350, "notes": "Brief portion & macro note"}'
    )
    if food_text.strip():
        prompt += f"\nFood description: {food_text.strip()}"

    if image_bytes:
        models_to_try = [m for m in available if any(k in m.lower() for k in VISION_KEYWORDS)][:2]
        if not models_to_try:
            return {"food_name": "Uploaded Meal", "calories": 350, "notes": "Estimated standard serving"}
        img_b64 = _compress_image(image_bytes, max_dim=512)
        user_content = [
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{img_b64}"}},
        ]
    else:
        models_to_try = available[:2]
        user_content = prompt

    for model_name in models_to_try:
        try:
            r = requests.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}"},
                json={
                    "model": model_name,
                    "max_tokens": 180,
                    "messages": [
                        {"role": "system", "content": "You are a precise nutritionist API that outputs strictly JSON."},
                        {"role": "user", "content": user_content},
                    ],
                },
                timeout=20,
            )
            if r.status_code != 200:
                continue
            raw = r.json()["choices"][0]["message"]["content"]
            match = re.search(r"\{.*\}", raw, re.DOTALL)
            if match:
                parsed = json.loads(match.group(0))
                return {
                    "food_name": str(parsed.get("food_name", food_text or "Recognized Meal")),
                    "calories": int(float(parsed.get("calories", 300))),
                    "notes": str(parsed.get("notes", "AI-estimated calories")),
                }
        except Exception as e:
            print(f"FOOD ANALYZE ({model_name}) ERROR:", e)

    return {"food_name": food_text.strip().title() or "Recognized Meal", "calories": 300, "notes": "Estimated standard serving"}