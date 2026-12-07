import React, { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";

const TRACKERS = [
  { key: "water", label: "Water Intake", unit: "Liters" },
  { key: "sleep", label: "Sleep Duration", unit: "Hours" },
  { key: "medicine", label: "Medicine Intake", unit: "Dose" },
  { key: "activity", label: "Physical Activity", unit: "Minutes" },
  { key: "nutrition", label: "Nutrition / Meals", unit: "kcal" },
  { key: "symptoms", label: "Symptoms", unit: "Severity (1-10)" },
];

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("hiq_token") || "");
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "", age: "", gender: "" });
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState("overview");
  const [modelsInfo, setModelsInfo] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [logs, setLogs] = useState([]);
  const [analytics, setAnalytics] = useState(null);

  // Tabular state
  const [selectedDisease, setSelectedDisease] = useState("diabetes");
  const [featureValues, setFeatureValues] = useState({});
  const [tabResult, setTabResult] = useState(null);
  const [loadingTab, setLoadingTab] = useState(false);

  // Image state
  const [imageDisease, setImageDisease] = useState("malaria");
  const [imageFile, setImageFile] = useState(null);
  const [imgResult, setImgResult] = useState(null);
  const [loadingImg, setLoadingImg] = useState(false);

  // Tracker state
  const [trackerType, setTrackerType] = useState("water");
  const [trackerVal, setTrackerVal] = useState("");
  const [trackerNotes, setTrackerNotes] = useState("");

  // Chatbot state
  const [chatInput, setChatInput] = useState("");
  const [chatImage, setChatImage] = useState(null);
  const [chatImagePreview, setChatImagePreview] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "bot",
      text: "Hello! I am the HealthIQ Medical Assistant. Ask me any health question, use the mic to speak, or upload a photo of a scratch, rash, or injury.",
      refs: [],
    },
  ]);

  // Profile state
  const [profileForm, setProfileForm] = useState({ name: "", age: "", gender: "" });
  const [profileMsg, setProfileMsg] = useState("");

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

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
    setProfileForm({ name: me.name || "", age: me.age || "", gender: me.gender || "" });
    const mod = await modRes.json();
    setModelsInfo(mod);
    initDefaults(mod, "diabetes");
    setAssessments(await assRes.json());
    setLogs(await logRes.json());
    setAnalytics(await anaRes.json());
  }

  function initDefaults(mod, diseaseKey) {
    const feats = mod?.tabular?.[diseaseKey]?.features || [];
    const defaults = {};
    feats.forEach((f) => {
      defaults[f.name] = f.default;
    });
    setFeatureValues(defaults);
  }

  useEffect(() => {
    if (token) loadDashboardData(token);
  }, [token]);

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

  async function addTrackerLog(e) {
    e.preventDefault();
    const meta = TRACKERS.find((t) => t.key === trackerType);
    await fetch(`${API}/api/trackers`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        tracker_type: trackerType,
        value: trackerVal ? Number(trackerVal) : null,
        unit: meta?.unit || "",
        notes: trackerNotes,
      }),
    });
    setTrackerVal("");
    setTrackerNotes("");
    const [logRes, anaRes] = await Promise.all([
      fetch(`${API}/api/trackers`, { headers }),
      fetch(`${API}/api/trackers/analytics`, { headers }),
    ]);
    setLogs(await logRes.json());
    setAnalytics(await anaRes.json());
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
    recognition.lang = "en-US";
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
      { role: "bot", text: data.answer, refs: data.references || [], disclaimer: data.disclaimer },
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
        gender: profileForm.gender,
      }),
    });
    if (res.ok) {
      setUser(await res.json());
      setProfileMsg("Profile updated successfully.");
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

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">HealthIQ AI</div>
        {navItems.map(([key, label]) => (
          <button key={key} className={`nav-btn ${tab === key ? "active" : ""}`} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
        <button className="nav-btn logout-btn" onClick={logout}>Logout</button>
      </aside>

      <main className="main">
        {tab === "overview" && (
          <>
            <h2 className="page-title">Welcome, {user?.name}</h2>
            <p className="page-sub">Explainable Multimodal AI Framework for Multi-Disease Prediction & Medical Assistance</p>
            <div className="grid-3">
              <div className="card"><h3>7 Trained Models</h3><p>5 Tabular (RF/XGBoost + SHAP) & 2 CNNs (MobileNetV2 + Grad-CAM)</p></div>
              <div className="card"><h3>{assessments.length}</h3><p>Total AI Assessments Completed</p></div>
              <div className="card"><h3>{logs.length}</h3><p>Personal Health Tracker Entries</p></div>
            </div>
            {modelsInfo && (
              <div className="card">
                <h3>Validated Model Performance Summary</h3>
                <div className="grid-2">
                  {Object.entries(modelsInfo.tabular).map(([k, v]) => (
                    <div key={k} style={{ padding: 12, background: "#f8fafc", borderRadius: 10 }}>
                      <strong>{v.title}</strong>
                      <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                        Best: {v.best_model} | ROC-AUC: <strong>{v.metrics[v.best_model].roc_auc}</strong> | Acc: {v.metrics[v.best_model].accuracy}
                      </div>
                    </div>
                  ))}
                  {Object.entries(modelsInfo.image).map(([k, v]) => (
                    <div key={k} style={{ padding: 12, background: "#eff6ff", borderRadius: 10 }}>
                      <strong>{v.title}</strong>
                      <div style={{ fontSize: 13, color: "#1e40af", marginTop: 4 }}>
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
            <p className="page-sub">Select a clinical model and inspect SHAP feature explanations.</p>
            <div className="card">
              <label style={{ marginBottom: 8 }}>Select Disease Module</label>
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
                      initDefaults(modelsInfo, key);
                      setTabResult(null);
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
                <h3>{tabResult.title} — Result</h3>
                <p style={{ marginBottom: 14 }}>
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
            <h2 className="page-title">Explainable AI Assessment History</h2>
            <p className="page-sub">All saved SHAP and Grad-CAM predictions from your account.</p>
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
            <h2 className="page-title">Intelligent Medical Chatbot</h2>
            <p className="page-sub">Type, speak, or upload a photo (e.g., scratch, rash, or injury) for AI-assisted medical guidance.</p>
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
                  placeholder={isListening ? "Listening... speak now" : "Ask anything or upload a photo..."}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                />
                <button className="btn" disabled={sendingChat}>Send</button>
              </form>
            </div>
          </>
        )}

        {tab === "trackers" && (
          <>
            <h2 className="page-title">Personal Health Trackers</h2>
            <p className="page-sub">Log Water, Sleep, Medicine, Activity, Nutrition, and Symptoms.</p>
            <div className="card">
              <form onSubmit={addTrackerLog} className="grid-3">
                <div>
                  <label>Tracker</label>
                  <select value={trackerType} onChange={(e) => setTrackerType(e.target.value)}>
                    {TRACKERS.map((t) => <option key={t.key} value={t.key}>{t.label} ({t.unit})</option>)}
                  </select>
                </div>
                <div>
                  <label>Value</label>
                  <input type="number" step="any" placeholder="e.g. 2.5" value={trackerVal} onChange={(e) => setTrackerVal(e.target.value)} />
                </div>
                <div>
                  <label>Notes</label>
                  <input placeholder="Optional notes..." value={trackerNotes} onChange={(e) => setTrackerNotes(e.target.value)} />
                </div>
                <div><button className="btn">Add Entry</button></div>
              </form>
            </div>

            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <h3>Recent Health Records</h3>
                <button className="btn btn-outline" onClick={downloadCSV}>Export CSV</button>
              </div>
              {logs.map((l) => (
                <div key={l.id} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid #e2e8f0" }}>
                  <div>
                    <strong>{l.tracker_type.toUpperCase()}</strong>: {l.value ?? "-"} {l.unit} {l.notes ? `— ${l.notes}` : ""}
                    <div style={{ fontSize: 12, color: "#64748b" }}>{new Date(l.logged_at).toLocaleString()}</div>
                  </div>
                  <button className="btn btn-danger" onClick={() => deleteLog(l.id)}>Delete</button>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === "analytics" && (
          <>
            <h2 className="page-title">Health Analytics</h2>
            <p className="page-sub">Summary of your tracked habits across all six modules.</p>
            <div className="grid-3">
              {TRACKERS.map((t) => {
                const stat = analytics?.by_tracker?.[t.key];
                return (
                  <div className="card" key={t.key}>
                    <h3>{t.label}</h3>
                    <p>Entries: <strong>{stat?.count || 0}</strong></p>
                    <p>Total: <strong>{stat?.total || 0} {t.unit}</strong></p>
                    <p>Latest: <strong>{stat?.latest_value ?? "-"} {t.unit}</strong></p>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === "profile" && (
          <>
            <h2 className="page-title">Profile & Privacy Settings</h2>
            <p className="page-sub">Manage your account details and data privacy preferences.</p>
            <div className="card" style={{ maxWidth: 480 }}>
              {profileMsg && <p style={{ color: "#15803d", marginBottom: 10 }}>{profileMsg}</p>}
              <form onSubmit={saveProfile}>
                <label>Name</label>
                <input value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} />
                <label>Age</label>
                <input type="number" value={profileForm.age} onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value })} />
                <label>Gender</label>
                <select value={profileForm.gender} onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}>
                  <option value="">Select</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
                <button className="btn">Save Profile</button>
              </form>
              <div className="disclaimer">
                Privacy Notice: Your health records and AI assessments are stored privately under your authenticated account and can be exported to CSV at any time.
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}