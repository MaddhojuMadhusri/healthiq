import React, { useEffect, useMemo, useRef, useState } from "react";
import HealthTrackers from "./HealthTrackers";
import HealthAnalytics from "./HealthAnalytics";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";

const DISEASE_TIPS = {
  diabetes: [
    "Aim for 30 minutes of brisk walking or moderate exercise most days to improve insulin sensitivity.",
    "Choose high-fiber foods (vegetables, whole grains, legumes) and limit sugary drinks or refined carbs.",
    "If your BMI or glucose is elevated, ask your doctor about an HbA1c or fasting blood glucose test.",
  ],
  heart: [
    "Keep blood pressure and cholesterol in check with a heart-healthy diet low in sodium and trans fats.",
    "Include at least 150 minutes of weekly aerobic activity and avoid smoking.",
    "Discuss any chest discomfort, shortness of breath, or high blood pressure readings with a cardiologist.",
  ],
  kidney: [
    "Stay well-hydrated and keep blood pressure and blood sugar tightly controlled.",
    "Limit excess salt, processed foods, and unnecessary over-the-counter painkillers (NSAIDs).",
    "Ask your doctor for routine eGFR and urine albumin tests to monitor kidney function.",
  ],
  liver: [
    "Maintain a healthy weight and limit alcohol, fried foods, and added sugars.",
    "Avoid taking unprescribed supplements or high-dose medications that stress the liver.",
    "Follow up with a physician if liver enzymes (ALT, AST, Bilirubin) remain elevated.",
  ],
  breast_cancer: [
    "Follow recommended age-appropriate screening guidelines (such as clinical exams or mammograms).",
    "Maintain regular physical activity, a balanced diet, and limit alcohol intake.",
    "Promptly consult a healthcare specialist for any new lumps, skin changes, or unusual symptoms.",
  ],
};

const LANG_LABELS = {
  English: {
    meaningTitle: "What This Result Means",
    incLabel: "Main factors increasing risk:",
    decLabel: "Main factors lowering risk:",
    nextSteps: "Suggested Next Steps",
  },
  Hindi: {
    meaningTitle: "इस परिणाम का क्या अर्थ है",
    incLabel: "जोखिम बढ़ाने वाले मुख्य कारक:",
    decLabel: "जोखिम कम करने वाले मुख्य कारक:",
    nextSteps: "सुझाए गए अगले कदम",
  },
  Telugu: {
    meaningTitle: "ఈ ఫలితం యొక్క అర్థం",
    incLabel: "ప్రమాదాన్ని పెంచే ప్రధాన అంశాలు:",
    decLabel: "ప్రమాదాన్ని తగ్గించే ప్రధాన అంశాలు:",
    nextSteps: "సూచించిన తదుపరి చర్యలు",
  },
};

function buildReadableSummary(diseaseKey, result) {
  const contribs = result?.shap_contributions || [];
  const riskFactors = contribs.filter((c) => c.shap_value > 0).slice(0, 3);
  const protectiveFactors = contribs.filter((c) => c.shap_value < 0).slice(0, 3);

  const riskNote =
    result.risk_percent >= 50
      ? `Your estimated risk is ${result.risk_percent}% (Elevated). Consider scheduling a check-up to review these markers with a doctor.`
      : result.risk_percent >= 35
      ? `Your estimated risk is ${result.risk_percent}% (Borderline / Moderate-Low). While below 50%, small lifestyle improvements can make a meaningful difference.`
      : `Your estimated risk is ${result.risk_percent}% (Low). Your entered clinical markers currently point toward a lower risk profile.`;

  return {
    riskNote,
    riskFactors,
    protectiveFactors,
    tips: DISEASE_TIPS[diseaseKey] || [],
  };
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("hiq_token") || "");
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "", age: "", gender: "" });
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState("overview");
  const [theme, setTheme] = useState(localStorage.getItem("hiq_theme") || "light");
  const [language, setLanguage] = useState(localStorage.getItem("hiq_lang") || "English");

  const [modelsInfo, setModelsInfo] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [logs, setLogs] = useState([]);
  const [analytics, setAnalytics] = useState(null);

  // Tabular state
  const [selectedDisease, setSelectedDisease] = useState("diabetes");
  const [featureValues, setFeatureValues] = useState({});
  const [tabResult, setTabResult] = useState(null);
  const [loadingTab, setLoadingTab] = useState(false);
  const [extractingReport, setExtractingReport] = useState(false);
  const [reportNote, setReportNote] = useState("");

  // Image state
  const [imageDisease, setImageDisease] = useState("malaria");
  const [imageFile, setImageFile] = useState(null);
  const [imgResult, setImgResult] = useState(null);
  const [loadingImg, setLoadingImg] = useState(false);

  // Chatbot state
  const [chatInput, setChatInput] = useState("");
  const [chatImage, setChatImage] = useState(null);
  const [chatImagePreview, setChatImagePreview] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "bot",
      text: "Hello! I am the HealthIQ Medical Assistant. Ask me any health question in English, Hindi, or Telugu, use the mic to speak, or upload a photo.",
      refs: [],
    },
  ]);

  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sendingChat]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("hiq_theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("hiq_lang", language);
  }, [language]);

  const toggleTheme = () => setTheme((prev) => (prev === "light" ? "dark" : "light"));

  // Smart Profile Baselines state
  const [profileForm, setProfileForm] = useState({
    name: "",
    age: "",
    gender: "",
    height_cm: "",
    weight_kg: "",
    blood_group: "",
    allergies: "",
  });
  const [profileMsg, setProfileMsg] = useState("");

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  function applyProfileDefaults(mod, diseaseKey, profileUser) {
    const feats = mod?.tabular?.[diseaseKey]?.features || [];
    const defaults = {};
    feats.forEach((f) => {
      defaults[f.name] = f.default;
    });

    if (profileUser) {
      if (profileUser.age && defaults.age !== undefined) {
        defaults.age = profileUser.age;
      }
      if (profileUser.bmi && defaults.bmi !== undefined) {
        defaults.bmi = profileUser.bmi;
      }
      if (profileUser.gender) {
        const gNum = profileUser.gender === "Male" ? 1 : profileUser.gender === "Female" ? 0 : null;
        if (gNum !== null) {
          if (defaults.sex !== undefined) defaults.sex = gNum;
          if (defaults.gender !== undefined) defaults.gender = gNum;
        }
      }
    }
    setFeatureValues(defaults);
  }

  async function loadDashboardData(activeToken) {
    const h = { Authorization: `Bearer ${activeToken}` };
    const [meRes, modRes, assRes, logRes, anaRes] = await Promise.all([
      fetch(`${API}/api/auth/me`, { headers: h }),
      fetch(`${API}/api/models/info`),
      fetch(`${API}/api/assessments`, { headers: h }),
      fetch(`${API}/api/trackers`, { headers: h }),
      fetch(`${API}/api/trackers/analytics`, { headers: h }),
    ]);
    if (!meRes.ok) {
      logout();
      return;
    }
    const me = await meRes.json();
    setUser(me);
    setProfileForm({
      name: me.name || "",
      age: me.age || "",
      gender: me.gender || "",
      height_cm: me.height_cm || "",
      weight_kg: me.weight_kg || "",
      blood_group: me.blood_group || "",
      allergies: me.allergies || "",
    });
    const mod = await modRes.json();
    setModelsInfo(mod);
    applyProfileDefaults(mod, "diabetes", me);
    setAssessments(await assRes.json());
    setLogs(await logRes.json());
    setAnalytics(await anaRes.json());
  }

  useEffect(() => {
    if (token) loadDashboardData(token);
  }, [token]);

  // Unified HealthIQ Wellness Score (0-100)
  const wellnessScore = useMemo(() => {
    const todayKey = new Date().toDateString();
    let water = 0;
    let sleep = 0;
    let activity = 0;

    logs.forEach((l) => {
      if (new Date(l.logged_at).toDateString() === todayKey) {
        const v = Number(l.value || 0);
        if (l.tracker_type === "water") water += v;
        if (l.tracker_type === "sleep") sleep += v;
        if (l.tracker_type === "activity") activity += v;
      }
    });

    const waterPts = Math.min(20, Math.round((water / 2.5) * 20));
    const sleepPts = Math.min(20, Math.round((sleep / 8.0) * 20));
    const activityPts = Math.min(20, Math.round((activity / 45.0) * 20));

    let riskPts = 32; // neutral baseline if no assessment yet
    if (assessments.length > 0) {
      const latestProb = Number(assessments[0].probability || 0);
      riskPts = Math.max(0, Math.round((1 - latestProb) * 40));
    }

    const total = Math.min(100, waterPts + sleepPts + activityPts + riskPts);
    return { total, waterPts, sleepPts, activityPts, riskPts };
  }, [logs, assessments]);

  async function handleAuth(e) {
    e.preventDefault();
    setAuthError("");
    const endpoint = authMode === "login" ? "/api/auth/login" : "/api/auth/register";
    const body =
      authMode === "login"
        ? { email: authForm.email, password: authForm.password }
        : {
            name: authForm.name,
            email: authForm.email,
            password: authForm.password,
            age: authForm.age ? Number(authForm.age) : null,
            gender: authForm.gender || null,
          };
    const res = await fetch(`${API}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.detail || "Authentication failed");
      return;
    }
    localStorage.setItem("hiq_token", data.token);
    setToken(data.token);
  }

  function logout() {
    localStorage.removeItem("hiq_token");
    setToken("");
    setUser(null);
  }

  async function handleLabReportUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtractingReport(true);
    setReportNote("");
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API}/api/predict/extract-report/${selectedDisease}`, {
      method: "POST",
      headers,
      body: fd,
    });
    const data = await res.json();
    setExtractingReport(false);
    if (data.extracted && Object.keys(data.extracted).length > 0) {
      setFeatureValues((prev) => ({ ...prev, ...data.extracted }));
    }
    setReportNote(data.notes || "Lab report processed.");
  }

  async function runTabular(e) {
    e.preventDefault();
    setLoadingTab(true);
    const numeric = {};
    Object.entries(featureValues).forEach(([k, v]) => {
      numeric[k] = Number(v);
    });
    const res = await fetch(`${API}/api/predict/tabular/${selectedDisease}`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ features: numeric }),
    });
    const data = await res.json();
    setTabResult(data);
    setLoadingTab(false);
    const assRes = await fetch(`${API}/api/assessments`, { headers });
    setAssessments(await assRes.json());
  }

  async function runImage(e) {
    e.preventDefault();
    if (!imageFile) return;
    setLoadingImg(true);
    const fd = new FormData();
    fd.append("file", imageFile);
    const res = await fetch(`${API}/api/predict/image/${imageDisease}`, {
      method: "POST",
      headers,
      body: fd,
    });
    const data = await res.json();
    setImgResult(data);
    setLoadingImg(false);
    const assRes = await fetch(`${API}/api/assessments`, { headers });
    setAssessments(await assRes.json());
  }

  async function deleteLog(id) {
    await fetch(`${API}/api/trackers/${id}`, { method: "DELETE", headers });
    setLogs(logs.filter((l) => l.id !== id));
  }

  async function downloadCSV() {
    const res = await fetch(`${API}/api/trackers/export`, { headers });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "healthiq_records.csv";
    a.click();
  }

  // Doctor-Ready 1-Page Clinical PDF Summary
  function exportDoctorPDF() {
    const win = window.open("", "_blank", "width=850,height=950");
    if (!win) return;
    const latestAss = assessments[0];
    const topShap = latestAss?.details?.shap_contributions?.slice(0, 5) || [];
    win.document.write(`
      <html>
        <head>
          <title>HealthIQ Clinical Summary — ${user?.name || "Patient"}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 32px; color: #0f172a; line-height: 1.5; }
            .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 20px; }
            .box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; margin-bottom: 16px; }
            .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; }
            th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; font-size: 13px; }
            th { background: #eff6ff; }
          </style>
        </head>
        <body>
          <div class="hdr">
            <div>
              <h1 style="margin:0;color:#1e3a8a;">HealthIQ Clinical Health Summary</h1>
              <div style="font-size:13px;color:#475569;">Explainable Multimodal AI Platform — Physician Reference Sheet</div>
            </div>
            <div style="text-align:right;font-size:13px;">
              <strong>Generated:</strong> ${new Date().toLocaleDateString()}<br/>
              <strong>Wellness Score:</strong> ${wellnessScore.total} / 100
            </div>
          </div>

          <div class="box">
            <h3 style="margin-top:0;">Patient Baseline Profile</h3>
            <div class="grid">
              <div><strong>Name:</strong> ${user?.name || "-"}</div>
              <div><strong>Age / Gender:</strong> ${user?.age || "-"} / ${user?.gender || "-"}</div>
              <div><strong>Blood Group:</strong> ${user?.blood_group || "-"}</div>
              <div><strong>Height:</strong> ${user?.height_cm ? `${user.height_cm} cm` : "-"}</div>
              <div><strong>Weight:</strong> ${user?.weight_kg ? `${user.weight_kg} kg` : "-"}</div>
              <div><strong>BMI:</strong> ${user?.bmi ? `${user.bmi} kg/m²` : "-"}</div>
            </div>
            <div style="margin-top:8px;"><strong>Known Allergies:</strong> ${user?.allergies || "None reported"}</div>
          </div>

          <div class="box">
            <h3 style="margin-top:0;">Latest AI Clinical Assessment</h3>
            ${
              latestAss
                ? `<p><strong>Module:</strong> ${latestAss.disease_key.toUpperCase()} | <strong>Prediction:</strong> ${latestAss.prediction_label} (${(latestAss.probability * 100).toFixed(1)}%)</p>`
                : "<p>No assessments completed yet.</p>"
            }
            ${
              topShap.length > 0
                ? `<table><tr><th>Clinical Feature</th><th>Measured Value</th><th>SHAP Impact</th></tr>
                   ${topShap.map((s) => `<tr><td>${s.label}</td><td>${s.value}</td><td>${s.shap_value > 0 ? `+${s.shap_value}` : s.shap_value}</td></tr>`).join("")}
                   </table>`
                : ""
            }
          </div>

          <div class="box">
            <h3 style="margin-top:0;">Tracked Habit Totals</h3>
            <table>
              <tr><th>Tracker</th><th>Entries</th><th>Cumulative Total</th><th>Latest Value</th></tr>
              ${Object.entries(analytics?.by_tracker || {})
                .map(([k, v]) => `<tr><td>${k.toUpperCase()}</td><td>${v.count}</td><td>${v.total} ${v.unit}</td><td>${v.latest_value ?? "-"} ${v.unit}</td></tr>`)
                .join("")}
            </table>
          </div>

          <p style="font-size:11px;color:#64748b;">Disclaimer: Generated by HealthIQ AI for clinical discussion support only; does not replace licensed medical diagnosis.</p>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  }

  function handleChatImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setChatImage(file);
    setChatImagePreview(URL.createObjectURL(file));
  }

  function clearChatImage() {
    setChatImage(null);
    setChatImagePreview("");
  }

  function toggleVoice() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert("Voice input works best in Chrome or Edge browsers.");
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = language === "Hindi" ? "hi-IN" : language === "Telugu" ? "te-IN" : "en-US";
    recognition.interimResults = false;
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setChatInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.start();
  }

  async function sendChat(e) {
    e.preventDefault();
    if (!chatInput.trim() && !chatImage) return;

    const q = chatInput.trim();
    const previewUrl = chatImagePreview;
    const attachedFile = chatImage;

    setMessages((m) => [
      ...m,
      { role: "user", text: q || "Uploaded an image for analysis", image: previewUrl },
    ]);
    setChatInput("");
    setChatImage(null);
    setChatImagePreview("");
    setSendingChat(true);

    const fd = new FormData();
    fd.append("message", q);
    fd.append("language", language);
    if (attachedFile) fd.append("image", attachedFile);

    const res = await fetch(`${API}/api/chat`, {
      method: "POST",
      headers,
      body: fd,
    });
    const data = await res.json();
    setSendingChat(false);
    setMessages((m) => [
      ...m,
      { role: "bot", text: data.answer, refs: data.references || [] },
    ]);
  }

  async function saveProfile(e) {
    e.preventDefault();
    const res = await fetch(`${API}/api/auth/profile`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: profileForm.name,
        age: profileForm.age ? Number(profileForm.age) : null,
        gender: profileForm.gender || null,
        height_cm: profileForm.height_cm ? Number(profileForm.height_cm) : null,
        weight_kg: profileForm.weight_kg ? Number(profileForm.weight_kg) : null,
        blood_group: profileForm.blood_group || null,
        allergies: profileForm.allergies || null,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      setUser(updated);
      applyProfileDefaults(modelsInfo, selectedDisease, updated);
      setProfileMsg("Profile & clinical baselines saved! Disease forms will now pre-fill automatically.");
    }
  }

  if (!token) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <h1>HealthIQ</h1>
          <p>Explainable Multimodal AI Healthcare Platform</p>
          {authError && <div className="error-box">{authError}</div>}
          <form onSubmit={handleAuth}>
            {authMode === "register" && (
              <>
                <label>Full Name</label>
                <input required value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} />
              </>
            )}
            <label>Email</label>
            <input type="email" required value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} />
            <label>Password</label>
            <input type="password" required value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} />
            {authMode === "register" && (
              <div className="grid-2">
                <div>
                  <label>Age</label>
                  <input type="number" value={authForm.age} onChange={(e) => setAuthForm({ ...authForm, age: e.target.value })} />
                </div>
                <div>
                  <label>Gender</label>
                  <select value={authForm.gender} onChange={(e) => setAuthForm({ ...authForm, gender: e.target.value })}>
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
            )}
            <button className="btn" style={{ width: "100%", marginTop: 6 }}>
              {authMode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>
          <p style={{ marginTop: 16, textAlign: "center" }}>
            {authMode === "login" ? "New to HealthIQ? " : "Already have an account? "}
            <button
              type="button"
              style={{ background: "none", border: "none", color: "#2563eb", fontWeight: 700, cursor: "pointer" }}
              onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}
            >
              {authMode === "login" ? "Register" : "Login"}
            </button>
          </p>
        </div>
      </div>
    );
  }

  const navItems = [
    ["overview", "Overview"],
    ["tabular", "Disease Assessments"],
    ["image", "Medical Image Analysis"],
    ["xai", "Explainable AI Results"],
    ["chat", "Medical AI Chatbot"],
    ["trackers", "Health Trackers"],
    ["analytics", "Health Analytics"],
    ["profile", "Profile & Privacy"],
  ];

  const currentMeta = modelsInfo?.tabular?.[selectedDisease];
  const liveProfileBmi =
    profileForm.height_cm && profileForm.weight_kg && Number(profileForm.height_cm) > 0
      ? (Number(profileForm.weight_kg) / ((Number(profileForm.height_cm) / 100) ** 2)).toFixed(1)
      : null;

  const ringRadius = 54;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (wellnessScore.total / 100) * ringCircumference;
  const langText = LANG_LABELS[language] || LANG_LABELS.English;

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">HealthIQ AI</div>
        {navItems.map(([key, label]) => (
          <button key={key} className={`nav-btn ${tab === key ? "active" : ""}`} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
        <button type="button" className="nav-btn theme-btn" onClick={toggleTheme}>
          {theme === "light" ? "🌙 Dark Mode" : "☀️ Light Mode"}
        </button>
        <button className="nav-btn logout-btn" onClick={logout}>Logout</button>
      </aside>

      <main className="main">
        {tab === "overview" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
              <div>
                <h2 className="page-title" style={{ marginBottom: 4 }}>Welcome, {user?.name}</h2>
                <p className="page-sub" style={{ marginBottom: 0 }}>
                  Explainable Multimodal AI Framework for Multi-Disease Prediction & Medical Assistance
                </p>
              </div>
              <button type="button" className="btn" onClick={exportDoctorPDF}>
                📄 Export Doctor-Ready PDF
              </button>
            </div>

            {/* UNIFIED HEALTHIQ WELLNESS RING (0-100) */}
            <div className="card" style={{ display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
              <div style={{ position: "relative", width: 136, height: 136, flexShrink: 0 }}>
                <svg width="136" height="136" viewBox="0 0 136 136">
                  <circle cx="68" cy="68" r={ringRadius} fill="none" stroke="#e2e8f0" strokeWidth="12" />
                  <circle
                    cx="68"
                    cy="68"
                    r={ringRadius}
                    fill="none"
                    stroke={wellnessScore.total >= 75 ? "#10b981" : wellnessScore.total >= 50 ? "#2563eb" : "#f59e0b"}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 68 68)"
                  />
                </svg>
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <strong style={{ fontSize: 28, lineHeight: 1 }}>{wellnessScore.total}</strong>
                  <span style={{ fontSize: 11, color: "#64748b", fontWeight: 700 }}>/ 100 SCORE</span>
                </div>
              </div>

              <div style={{ flex: 1, minWidth: 220 }}>
                <h3 style={{ marginBottom: 6 }}>HealthIQ Unified Wellness Ring</h3>
                <p style={{ fontSize: 13, color: "#64748b", marginBottom: 12 }}>
                  Combines today&apos;s Hydration, Sleep, and Activity consistency with your latest Clinical AI Risk profile.
                </p>
                <div className="grid-2" style={{ gap: 8 }}>
                  <div style={{ fontSize: 13 }}>💧 Hydration Score: <strong>{wellnessScore.waterPts} / 20</strong></div>
                  <div style={{ fontSize: 13 }}>🌙 Sleep Score: <strong>{wellnessScore.sleepPts} / 20</strong></div>
                  <div style={{ fontSize: 13 }}>⚡ Activity Score: <strong>{wellnessScore.activityPts} / 20</strong></div>
                  <div style={{ fontSize: 13 }}>🩺 Clinical Risk Stability: <strong>{wellnessScore.riskPts} / 40</strong></div>
                </div>
              </div>
            </div>

            <div className="grid-3">
              <div className="card"><h3>7 Trained Models</h3><p>5 Tabular (RF/XGBoost + SHAP) & 2 CNNs (MobileNetV2 + Grad-CAM)</p></div>
              <div className="card"><h3>{assessments.length}</h3><p>Total AI Assessments Completed</p></div>
              <div className="card">
                <h3>{user?.bmi ? `BMI: ${user.bmi}` : `${logs.length} Logs`}</h3>
                <p>{user?.blood_group ? `Blood Group: ${user.blood_group}` : "Complete Profile & Privacy for auto-BMI"}</p>
              </div>
            </div>

            {modelsInfo && (
              <div className="card">
                <h3>Validated Model Performance Summary</h3>
                <div className="grid-2">
                  {Object.entries(modelsInfo.tabular).map(([k, v]) => (
                    <div key={k} className="model-summary-tile">
                      <strong>{v.title}</strong>
                      <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
                        Best: {v.best_model} | ROC-AUC: <strong>{v.metrics[v.best_model].roc_auc}</strong> | Acc: {v.metrics[v.best_model].accuracy}
                      </div>
                    </div>
                  ))}
                  {Object.entries(modelsInfo.image).map(([k, v]) => (
                    <div key={k} className="model-summary-tile">
                      <strong>{v.title}</strong>
                      <div style={{ fontSize: 13, color: "#2563eb", marginTop: 4 }}>
                        {v.architecture} | ROC-AUC: <strong>{v.metrics.roc_auc}</strong> | Acc: {v.metrics.accuracy}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {tab === "tabular" && (
          <>
            <h2 className="page-title">Clinical Disease Assessments</h2>
            <p className="page-sub">Select a clinical model, auto-fill from a lab report photo, and inspect SHAP explanations.</p>
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
                <label style={{ marginBottom: 0 }}>Select Disease Module</label>
                <label className="btn btn-outline" style={{ marginBottom: 0, cursor: "pointer" }}>
                  {extractingReport ? "Reading Lab Report..." : "📄 Auto-Fill from Lab Report Photo"}
                  <input type="file" accept="image/*" style={{ display: "none" }} onChange={handleLabReportUpload} />
                </label>
              </div>

              {reportNote && (
                <div style={{ padding: 10, borderRadius: 8, background: "#eff6ff", color: "#1e40af", fontSize: 13, marginBottom: 12 }}>
                  {reportNote}
                </div>
              )}

              <div className="disease-tabs">
                {[
                  ["diabetes", "Diabetes"],
                  ["breast_cancer", "Breast Cancer"],
                  ["heart", "Heart Disease"],
                  ["kidney", "Chronic Kidney Disease"],
                  ["liver", "Liver Disease"],
                ].map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    className={`disease-chip ${selectedDisease === key ? "active" : ""}`}
                    onClick={() => {
                      setSelectedDisease(key);
                      applyProfileDefaults(modelsInfo, key, user);
                      setTabResult(null);
                      setReportNote("");
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <form onSubmit={runTabular}>
                <div className="grid-3">
                  {currentMeta?.features?.map((f) => (
                    <div key={f.name}>
                      <label>{f.label}</label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={featureValues[f.name] ?? ""}
                        onChange={(e) => setFeatureValues({ ...featureValues, [f.name]: e.target.value })}
                      />
                    </div>
                  ))}
                </div>
                <button className="btn" disabled={loadingTab}>
                  {loadingTab ? "Running Model + SHAP..." : "Run Prediction & SHAP Explanation"}
                </button>
              </form>
            </div>

            {tabResult && (
              <div className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                  <h3 style={{ margin: 0 }}>{tabResult.title} — Result</h3>
                  <div style={{ display: "flex", gap: 6 }}>
                    {["English", "Hindi", "Telugu"].map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        className={`disease-chip ${language === lang ? "active" : ""}`}
                        style={{ marginBottom: 0, padding: "4px 10px", fontSize: 12 }}
                        onClick={() => setLanguage(lang)}
                      >
                        {lang === "Hindi" ? "हिन्दी" : lang === "Telugu" ? "తెలుగు" : "English"}
                      </button>
                    ))}
                  </div>
                </div>

                <p style={{ margin: "12px 0 14px" }}>
                  Prediction:{" "}
                  <span className={`pill ${tabResult.prediction === "High Risk" ? "pill-high" : "pill-low"}`}>
                    {tabResult.prediction} ({tabResult.risk_percent}%)
                  </span>{" "}
                  | Model: <strong>{tabResult.model_used}</strong>
                </p>

                <h3>SHAP Feature Contributions (Red = Increases Risk, Green = Decreases Risk)</h3>
                {tabResult.shap_contributions.map((c) => {
                  const width = Math.min(100, Math.abs(c.shap_value) * 280);
                  return (
                    <div className="shap-row" key={c.feature}>
                      <div className="shap-label">{c.label} ({c.value})</div>
                      <div className="shap-bar-wrap">
                        <div className={c.shap_value >= 0 ? "shap-bar-pos" : "shap-bar-neg"} style={{ width: `${width}%` }} />
                      </div>
                      <div style={{ width: 65, textAlign: "right" }}>{c.shap_value > 0 ? `+${c.shap_value}` : c.shap_value}</div>
                    </div>
                  );
                })}

                {(() => {
                  const summary = buildReadableSummary(selectedDisease, tabResult);
                  return (
                    <div className="summary-box">
                      <h3 style={{ marginTop: 0, marginBottom: 8 }}>{langText.meaningTitle}</h3>
                      <p style={{ marginBottom: 12 }}>{summary.riskNote}</p>

                      {summary.riskFactors.length > 0 && (
                        <p style={{ marginBottom: 8, color: "#b91c1c" }}>
                          <strong>{langText.incLabel}</strong>{" "}
                          {summary.riskFactors.map((f) => `${f.label} (${f.value})`).join(", ")}
                        </p>
                      )}

                      {summary.protectiveFactors.length > 0 && (
                        <p style={{ marginBottom: 12, color: "#15803d" }}>
                          <strong>{langText.decLabel}</strong>{" "}
                          {summary.protectiveFactors.map((f) => `${f.label} (${f.value})`).join(", ")}
                        </p>
                      )}

                      <h4 style={{ marginBottom: 6 }}>{langText.nextSteps}</h4>
                      <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6 }}>
                        {summary.tips.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}

                <div className="disclaimer">{tabResult.disclaimer}</div>
              </div>
            )}
          </>
        )}

        {tab === "image" && (
          <>
            <h2 className="page-title">Medical Image Analysis (CNN + Grad-CAM)</h2>
            <p className="page-sub">Upload a blood smear image for Malaria or a chest X-ray for Pneumonia.</p>
            <div className="card">
              <form onSubmit={runImage}>
                <label style={{ marginBottom: 8 }}>Select Image Model</label>
                <div className="disease-tabs">
                  {[
                    ["malaria", "Malaria (Blood Smear)"],
                    ["pneumonia", "Pneumonia (Chest X-Ray)"],
                  ].map(([key, label]) => (
                    <button
                      type="button"
                      key={key}
                      className={`disease-chip ${imageDisease === key ? "active" : ""}`}
                      onClick={() => {
                        setImageDisease(key);
                        setImgResult(null);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label>Upload Medical Image (PNG / JPG)</label>
                <input type="file" accept="image/*" required onChange={(e) => setImageFile(e.target.files[0])} />
                <button className="btn" disabled={loadingImg}>
                  {loadingImg ? "Analyzing Image + Grad-CAM..." : "Analyze Image"}
                </button>
              </form>
            </div>

            {imgResult && (
              <div className="card">
                <h3>{imgResult.title}</h3>
                <p style={{ marginBottom: 12 }}>
                  Classification:{" "}
                  <span className={`pill ${imgResult.risk_percent >= 50 ? "pill-high" : "pill-low"}`}>
                    {imgResult.prediction} ({imgResult.risk_percent}% positive probability)
                  </span>
                </p>
                <img src={imgResult.gradcam_image} alt="Grad-CAM Overlay" style={{ width: 280, borderRadius: 12, border: "1px solid #cbd5e1" }} />
                <p style={{ marginTop: 10, fontSize: 13 }}>{imgResult.explanation}</p>
                <div className="disclaimer">{imgResult.disclaimer}</div>
              </div>
            )}
          </>
        )}

        {tab === "xai" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div>
                <h2 className="page-title">Explainable AI Assessment History</h2>
                <p className="page-sub">All saved SHAP and Grad-CAM predictions from your account.</p>
              </div>
              <button type="button" className="btn" onClick={exportDoctorPDF}>
                📄 Download Clinical Report PDF
              </button>
            </div>
            {assessments.length === 0 && <div className="card">No assessments yet. Run a tabular or image prediction first.</div>}
            {assessments.map((a) => (
              <div className="card" key={a.id}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>{a.disease_key.toUpperCase()} ({a.assessment_type})</strong>
                  <span className={`pill ${a.probability >= 0.5 ? "pill-high" : "pill-low"}`}>
                    {a.prediction_label} ({(a.probability * 100).toFixed(1)}%)
                  </span>
                </div>
                <p style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>{new Date(a.created_at).toLocaleString()}</p>
                {a.assessment_type === "image" && a.details?.gradcam_image && (
                  <img src={a.details.gradcam_image} alt="Grad-CAM" style={{ width: 160, marginTop: 10, borderRadius: 8 }} />
                )}
              </div>
            ))}
          </>
        )}

        {tab === "chat" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div>
                <h2 className="page-title">Intelligent Medical Chatbot</h2>
                <p className="page-sub">Type, speak, or upload a photo in English, Hindi, or Telugu.</p>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                {["English", "Hindi", "Telugu"].map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    className={`disease-chip ${language === lang ? "active" : ""}`}
                    onClick={() => setLanguage(lang)}
                  >
                    {lang === "Hindi" ? "हिन्दी" : lang === "Telugu" ? "తెలుగు" : "English"}
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="disclaimer" style={{ marginTop: 0, marginBottom: 14 }}>
                HealthIQ provides educational information only and cannot diagnose conditions or prescribe medication. Please consult a licensed physician.
              </div>
              <div className="quick-chips">
                {["What is normal fasting glucose?", "I got a small scratch, what should I do?", "Explain SHAP", "Vitamin D deficiency", "Thyroid symptoms"].map((q) => (
                  <button type="button" key={q} className="quick-chip" onClick={() => setChatInput(q)}>
                    {q}
                  </button>
                ))}
              </div>
              <div className="chat-box">
                {messages.map((m, i) => (
                  <div key={i} className={`msg ${m.role === "user" ? "msg-user" : "msg-bot"}`}>
                    {m.image && (
                      <img
                        src={m.image}
                        alt="Uploaded"
                        style={{ maxWidth: 200, borderRadius: 10, display: "block", marginBottom: 8 }}
                      />
                    )}
                    <div style={{ whiteSpace: "pre-wrap" }}>{m.text}</div>
                    {m.refs?.length > 0 && (
                      <div style={{ marginTop: 8, fontSize: 12, color: "#1d4ed8" }}>
                        <strong>References:</strong> {m.refs.map((r) => `${r.topic} (${r.source})`).join(" | ")}
                      </div>
                    )}
                  </div>
                ))}
                {sendingChat && <div className="msg msg-bot">Analyzing...</div>}
                <div ref={chatEndRef} />
              </div>

              {chatImagePreview && (
                <div className="chat-img-preview">
                  <img src={chatImagePreview} alt="Preview" />
                  <span style={{ fontSize: 13, flex: 1 }}>{chatImage?.name}</span>
                  <button type="button" className="btn btn-danger" onClick={clearChatImage}>Remove</button>
                </div>
              )}

              <form onSubmit={sendChat} style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
                <label className="icon-btn" title="Upload injury/medical photo" style={{ marginBottom: 0 }}>
                  📷
                  <input type="file" accept="image/*" style={{ display: "none" }} onChange={handleChatImage} />
                </label>
                <button
                  type="button"
                  className={`icon-btn ${isListening ? "listening" : ""}`}
                  title="Speak your question"
                  onClick={toggleVoice}
                >
                  {isListening ? "⏹️" : "🎤"}
                </button>
                <input
                  style={{ marginBottom: 0, flex: 1 }}
                  placeholder={isListening ? "Listening... speak now" : `Ask in ${language} or upload a photo...`}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                />
                <button className="btn" disabled={sendingChat}>Send</button>
              </form>
            </div>
          </>
        )}

        {tab === "trackers" && (
          <HealthTrackers
            API={API}
            headers={headers}
            logs={logs}
            onRefresh={async () => {
              const [logRes, anaRes] = await Promise.all([
                fetch(`${API}/api/trackers`, { headers }),
                fetch(`${API}/api/trackers/analytics`, { headers }),
              ]);
              setLogs(await logRes.json());
              setAnalytics(await anaRes.json());
            }}
            onDeleteLog={deleteLog}
            onExportCSV={downloadCSV}
          />
        )}

        {tab === "analytics" && (
          <HealthAnalytics logs={logs} assessments={assessments} user={user} analytics={analytics} />
        )}

        {tab === "profile" && (
          <>
            <h2 className="page-title">Smart Profile Baselines & Privacy</h2>
            <p className="page-sub">Your Age, Gender, and calculated BMI automatically pre-fill clinical disease assessment forms.</p>
            <div className="card" style={{ maxWidth: 620 }}>
              {profileMsg && <p style={{ color: "#15803d", fontWeight: 600, marginBottom: 12 }}>{profileMsg}</p>}
              <form onSubmit={saveProfile}>
                <div className="grid-2">
                  <div>
                    <label>Full Name</label>
                    <input value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} />
                  </div>
                  <div>
                    <label>Age (Years)</label>
                    <input type="number" value={profileForm.age} onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value })} />
                  </div>
                  <div>
                    <label>Gender</label>
                    <select value={profileForm.gender} onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}>
                      <option value="">Select</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label>Blood Group</label>
                    <select value={profileForm.blood_group} onChange={(e) => setProfileForm({ ...profileForm, blood_group: e.target.value })}>
                      <option value="">Select</option>
                      {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                        <option key={bg} value={bg}>{bg}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>Height (cm)</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="e.g. 170"
                      value={profileForm.height_cm}
                      onChange={(e) => setProfileForm({ ...profileForm, height_cm: e.target.value })}
                    />
                  </div>
                  <div>
                    <label>Weight (kg)</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="e.g. 68"
                      value={profileForm.weight_kg}
                      onChange={(e) => setProfileForm({ ...profileForm, weight_kg: e.target.value })}
                    />
                  </div>
                </div>

                {liveProfileBmi && (
                  <div style={{ padding: 10, borderRadius: 10, background: "#eff6ff", color: "#1e40af", marginBottom: 12, fontSize: 13 }}>
                    Auto-Calculated BMI: <strong>{liveProfileBmi} kg/m²</strong> (will pre-fill Disease Assessment forms)
                  </div>
                )}

                <label>Known Allergies / Medical Notes</label>
                <input
                  placeholder="e.g. Penicillin, Peanuts, Dust, None"
                  value={profileForm.allergies}
                  onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}
                />

                <button className="btn">Save Clinical Baselines</button>
              </form>
              <div className="disclaimer">
                Privacy Notice: Your health records and AI assessments are stored privately under your authenticated account and can be exported to CSV or Clinical PDF at any time.
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}