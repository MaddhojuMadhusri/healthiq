import React, { useMemo, useState } from "react";
import "./HealthTrackers.css";

const TRACKER_META = [
  {
    key: "water",
    title: "Hydration",
    subtitle: "Smart liquid intake & daily flask",
    unit: "L",
    goal: 2.5,
    gradient: "linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)",
    wide: false,
  },
  {
    key: "sleep",
    title: "Sleep & Recovery",
    subtitle: "Bedtime, wake cycle & rest quality",
    unit: "hrs",
    goal: 8,
    gradient: "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)",
    wide: false,
  },
  {
    key: "nutrition",
    title: "AI Nutrition",
    subtitle: "Snap a meal or tap foods for auto-calories",
    unit: "kcal",
    goal: 2000,
    gradient: "linear-gradient(135deg, #f97316 0%, #ea580c 100%)",
    wide: false,
  },
  {
    key: "activity",
    title: "Active Movement",
    subtitle: "Workouts, walking & energy burn",
    unit: "min",
    goal: 45,
    gradient: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
    wide: true,
  },
  {
    key: "medicine",
    title: "Medicine Vault",
    subtitle: "Daily prescriptions & supplements",
    unit: "doses",
    goal: 2,
    gradient: "linear-gradient(135deg, #ec4899 0%, #be185d 100%)",
    wide: false,
  },
  {
    key: "symptoms",
    title: "Symptom Pulse",
    subtitle: "Track how you feel & severity level",
    unit: "avg / 10",
    goal: 10,
    gradient: "linear-gradient(135deg, #f59e0b 0%, #b45309 100%)",
    wide: false,
  },
];

const DRINKS = [
  { name: "Pure Water", ml: 250, icon: "💧", factor: 1.0 },
  { name: "Water Bottle", ml: 500, icon: "🍼", factor: 1.0 },
  { name: "Coconut Water", ml: 300, icon: "🥥", factor: 1.1 },
  { name: "Green Tea", ml: 200, icon: "🍵", factor: 0.95 },
  { name: "Coffee", ml: 150, icon: "☕", factor: 0.8 },
  { name: "Fresh Juice", ml: 250, icon: "🧃", factor: 0.9 },
];

const QUICK_FOODS = [
  { name: "2 Idlis + Sambar", kcal: 190, tag: "Breakfast" },
  { name: "Masala Dosa", kcal: 350, tag: "South Indian" },
  { name: "Poha Bowl", kcal: 250, tag: "Light" },
  { name: "2 Rotis + Dal", kcal: 390, tag: "Balanced" },
  { name: "Chicken Biryani", kcal: 520, tag: "High Energy" },
  { name: "Paneer Tikka", kcal: 310, tag: "High Protein" },
  { name: "Oats & Milk", kcal: 240, tag: "Fiber" },
  { name: "2 Boiled Eggs", kcal: 156, tag: "Protein" },
  { name: "Banana", kcal: 105, tag: "Snack" },
  { name: "Grilled Sandwich", kcal: 280, tag: "Quick" },
];

const ACTIVITIES = [
  { name: "Brisk Walk", icon: "🚶", kcalPerMin: 4.5 },
  { name: "Running", icon: "🏃", kcalPerMin: 10 },
  { name: "Yoga / Stretch", icon: "🧘", kcalPerMin: 3.5 },
  { name: "Cycling", icon: "🚴", kcalPerMin: 8 },
  { name: "Gym / Weights", icon: "🏋️", kcalPerMin: 6.5 },
  { name: "Swimming", icon: "🏊", kcalPerMin: 9 },
];

const PRESET_MEDS = ["Vitamin D3", "Multivitamin", "Omega-3", "Metformin", "BP Tablet", "Iron / B12"];
const SYMPTOM_TAGS = ["Headache", "Fatigue", "Fever", "Cough", "Body Ache", "Nausea", "Stress", "Dizziness"];

function ClayBadge({ type }) {
  switch (type) {
    case "water":
      return (
        <div className="ht-clay-badge">
          <svg width="38" height="38" viewBox="0 0 48 48" fill="none">
            <path d="M24 6C24 6 11 21 11 30C11 37.2 16.8 43 24 43C31.2 43 37 37.2 37 30C37 21 24 6 24 6Z" fill="url(#wGrad)" stroke="#fff" strokeWidth="2.2" />
            <ellipse cx="19" cy="28" rx="3" ry="6" fill="rgba(255,255,255,0.55)" transform="rotate(-15 19 28)" />
            <defs>
              <linearGradient id="wGrad" x1="12" y1="8" x2="36" y2="42">
                <stop stopColor="#e0f2fe" />
                <stop offset="1" stopColor="#38bdf8" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      );
    case "sleep":
      return (
        <div className="ht-clay-badge">
          <svg width="38" height="38" viewBox="0 0 48 48" fill="none">
            <path d="M31 11C22.5 11 16 17.5 16 26C16 34.5 22.5 41 31 41C34.2 41 37.2 40 39.6 38.2C32.2 37.6 26.5 31.4 26.5 24C26.5 18.4 29.8 13.6 34.5 11.4C33.4 11.1 32.2 11 31 11Z" fill="url(#sGrad)" stroke="#fff" strokeWidth="2" />
            <circle cx="14" cy="14" r="2.2" fill="#fef08a" />
            <circle cx="36" cy="18" r="1.8" fill="#fef08a" />
            <defs>
              <linearGradient id="sGrad" x1="16" y1="11" x2="39" y2="41">
                <stop stopColor="#fef9c3" />
                <stop offset="1" stopColor="#facc15" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      );
    case "nutrition":
      return (
        <div className="ht-clay-badge">
          <svg width="38" height="38" viewBox="0 0 48 48" fill="none">
            <circle cx="24" cy="25" r="15" fill="url(#nGrad)" stroke="#fff" strokeWidth="2.2" />
            <circle cx="24" cy="25" r="9.5" fill="rgba(255,255,255,0.35)" />
            <path d="M24 10C24 10 27 5 32 7" stroke="#bbf7d0" strokeWidth="3" strokeLinecap="round" />
            <defs>
              <linearGradient id="nGrad" x1="10" y1="10" x2="38" y2="40">
                <stop stopColor="#ffedd5" />
                <stop offset="1" stopColor="#fb923c" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      );
    case "activity":
      return (
        <div className="ht-clay-badge">
          <svg width="38" height="38" viewBox="0 0 48 48" fill="none">
            <path d="M26 7L12 26H23L21 41L36 21H25L26 7Z" fill="url(#aGrad)" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
            <defs>
              <linearGradient id="aGrad" x1="14" y1="8" x2="34" y2="40">
                <stop stopColor="#fef08a" />
                <stop offset="1" stopColor="#34d399" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      );
    case "medicine":
      return (
        <div className="ht-clay-badge">
          <svg width="38" height="38" viewBox="0 0 48 48" fill="none">
            <rect x="11" y="18" width="26" height="12" rx="6" transform="rotate(-35 24 24)" fill="url(#mGrad)" stroke="#fff" strokeWidth="2.2" />
            <line x1="20" y1="18" x2="28" y2="30" stroke="#fff" strokeWidth="2.2" />
            <defs>
              <linearGradient id="mGrad" x1="12" y1="14" x2="36" y2="34">
                <stop stopColor="#fce7f3" />
                <stop offset="1" stopColor="#f472b6" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      );
    default:
      return (
        <div className="ht-clay-badge">
          <svg width="38" height="38" viewBox="0 0 48 48" fill="none">
            <path d="M8 25H16L20 14L27 34L31 25H40" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );
  }
}

export default function HealthTrackers({ API, headers, logs, onRefresh, onDeleteLog, onExportCSV }) {
  const [activeTracker, setActiveTracker] = useState(null);
  const [saving, setSaving] = useState(false);

  // Sleep state
  const [bedTime, setBedTime] = useState("23:00");
  const [wakeTime, setWakeTime] = useState("07:00");
  const [sleepQuality, setSleepQuality] = useState("Deep & Rested");

  // Nutrition state
  const [foodQuery, setFoodQuery] = useState("");
  const [analyzingFood, setAnalyzingFood] = useState(false);
  const [detectedFood, setDetectedFood] = useState(null);

  // Activity state
  const [selectedActivity, setSelectedActivity] = useState(ACTIVITIES[0]);
  const [activityMins, setActivityMins] = useState(30);

  // Medicine state
  const [medName, setMedName] = useState("Vitamin D3");
  const [medTime, setMedTime] = useState("Morning");
  const [reminderClock, setReminderClock] = useState("09:00");
const [reminders, setReminders] = useState(() => {
  try {
    return JSON.parse(localStorage.getItem("hiq_med_reminders") || "[]");
  } catch {
    return [];
  }
});
const [activeAlert, setActiveAlert] = useState("");

React.useEffect(() => {
  localStorage.setItem("hiq_med_reminders", JSON.stringify(reminders));
}, [reminders]);

React.useEffect(() => {
  const timer = setInterval(() => {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const todayStr = now.toDateString();
    reminders.forEach((rem) => {
      if (rem.time === hhmm && rem.lastFired !== todayStr) {
        setActiveAlert(`⏰ Time to take ${rem.name} (${rem.time})!`);
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("HealthIQ Medicine Reminder", {
            body: `Time to take ${rem.name} (${rem.time})`,
          });
        }
        setReminders((prev) =>
          prev.map((r) => (r.id === rem.id ? { ...r, lastFired: todayStr } : r))
        );
      }
    });
  }, 15000);
  return () => clearInterval(timer);
}, [reminders]);

async function addPillReminder() {
  if (!medName.trim()) return;
  if ("Notification" in window && Notification.permission === "default") {
    await Notification.requestPermission();
  }
  setReminders((prev) => [
    ...prev,
    { id: Date.now(), name: medName.trim(), time: reminderClock, lastFired: "" },
  ]);
}

  // Symptoms state
  const [symptomTag, setSymptomTag] = useState("Headache");
  const [severity, setSeverity] = useState(3);
  const [symptomNote, setSymptomNote] = useState("");

  const todayKey = new Date().toDateString();

  const { todayTotals, streakDays } = useMemo(() => {
    const totals = { water: 0, sleep: 0, nutrition: 0, activity: 0, medicine: 0, symptomsSum: 0, symptomsCount: 0 };
    const uniqueDays = new Set();

    logs.forEach((l) => {
      const d = new Date(l.logged_at);
      uniqueDays.add(d.toDateString());
      if (d.toDateString() === todayKey) {
        const val = Number(l.value || 0);
        if (l.tracker_type === "symptoms") {
          totals.symptomsSum += val;
          totals.symptomsCount += 1;
        } else if (totals[l.tracker_type] !== undefined) {
          totals[l.tracker_type] += val;
        }
      }
    });

    // Compute consecutive days streak
    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 60; i++) {
      if (uniqueDays.has(cursor.toDateString())) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else if (i === 0) {
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    return { todayTotals: totals, streakDays: streak };
  }, [logs, todayKey]);

  async function saveEntry(tracker_type, value, unit, notes) {
    setSaving(true);
    await fetch(`${API}/api/trackers`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ tracker_type, value, unit, notes }),
    });
    await onRefresh();
    setSaving(false);
  }

  function calcSleepHours(start, end) {
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    let diff = eh * 60 + em - (sh * 60 + sm);
    if (diff <= 0) diff += 24 * 60;
    return Number((diff / 60).toFixed(1));
  }

  async function handleFoodLookup(e) {
    e.preventDefault();
    if (!foodQuery.trim()) return;
    setAnalyzingFood(true);
    const res = await fetch(`${API}/api/nutrition/analyze`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ food_text: foodQuery.trim() }),
    });
    setDetectedFood(await res.json());
    setAnalyzingFood(false);
  }

  async function handleFoodPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzingFood(true);
    const fd = new FormData();
    fd.append("image", file);
    if (foodQuery.trim()) fd.append("food_text", foodQuery.trim());
    const res = await fetch(`${API}/api/nutrition/analyze`, {
      method: "POST",
      headers,
      body: fd,
    });
    setDetectedFood(await res.json());
    setAnalyzingFood(false);
  }

  function getCardMetric(key) {
    if (key === "water") return Number(todayTotals.water.toFixed(2));
    if (key === "sleep") return Number(todayTotals.sleep.toFixed(1));
    if (key === "nutrition") return Math.round(todayTotals.nutrition);
    if (key === "activity") return Math.round(todayTotals.activity);
    if (key === "medicine") return Math.round(todayTotals.medicine);
    if (key === "symptoms") {
      return todayTotals.symptomsCount
        ? Number((todayTotals.symptomsSum / todayTotals.symptomsCount).toFixed(1))
        : 0;
    }
    return 0;
  }

  // ================= MAIN BENTO HUB VIEW =================
  if (!activeTracker) {
    return (
      <>
        <div className="ht-hub-header">
          <div>
            <h2 className="page-title" style={{ marginBottom: 4 }}>Personal Health Trackers</h2>
            <p className="page-sub" style={{ marginBottom: 0 }}>
              Tap any interactive tracker card to log today&apos;s habits and view progress.
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <div className="ht-streak-pill">🔥 {streakDays} Day Streak</div>
            <button className="btn btn-outline" onClick={onExportCSV}>Export CSV</button>
          </div>
        </div>

        <div className="ht-bento-grid">
          {TRACKER_META.map((t) => {
            const val = getCardMetric(t.key);
            const pct = Math.min(100, Math.round((val / t.goal) * 100));
            return (
              <button
                key={t.key}
                type="button"
                className={`ht-bento-card ${t.wide ? "wide" : ""}`}
                style={{ background: t.gradient }}
                onClick={() => setActiveTracker(t.key)}
              >
                <div className="ht-card-top">
                  <div>
                    <div className="ht-card-title">{t.title}</div>
                    <div className="ht-card-sub">{t.subtitle}</div>
                  </div>
                  <ClayBadge type={t.key} />
                </div>

                <div className="ht-card-bottom">
                  <div className="ht-metric-row">
                    <span className="ht-metric-val">
                      {val} <span style={{ fontSize: 14, fontWeight: 600 }}>{t.unit}</span>
                    </span>
                    <span className="ht-metric-goal">
                      {t.key === "symptoms" ? `${todayTotals.symptomsCount} logged today` : `Goal: ${t.goal} ${t.unit}`}
                    </span>
                  </div>
                  <div className="ht-progress-track">
                    <div className="ht-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </>
    );
  }

  // ================= DEDICATED SUB-PAGE VIEW =================
  const current = TRACKER_META.find((t) => t.key === activeTracker);
  const filteredLogs = logs.filter((l) => l.tracker_type === activeTracker);
  const todayVal = getCardMetric(activeTracker);

  return (
    <>
      <div className="ht-back-bar">
        <button type="button" className="ht-back-btn" onClick={() => setActiveTracker(null)}>
          ← Back to All Trackers
        </button>
        <button className="btn btn-outline" onClick={onExportCSV}>Export CSV</button>
      </div>

      <div className="ht-hero-banner" style={{ background: current.gradient }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 26 }}>{current.title}</h2>
          <p style={{ margin: "6px 0 0", opacity: 0.92 }}>{current.subtitle}</p>
        </div>
        <ClayBadge type={current.key} />
      </div>

      {/* 1. WATER TRACKER PAGE */}
      {activeTracker === "water" && (
        <div className="card">
          <div className="ht-water-layout">
            <div className="ht-flask-wrap">
              <div className="ht-flask">
                <div
                  className="ht-flask-liquid"
                  style={{ height: `${Math.min(100, (todayVal / 2.5) * 100)}%` }}
                />
                <div className="ht-flask-label">
                  <span>{Math.min(100, Math.round((todayVal / 2.5) * 100))}%</span>
                  <span style={{ fontSize: 12 }}>{todayVal} / 2.5 L</span>
                </div>
              </div>
              <p style={{ fontSize: 13, color: "#64748b", marginTop: 10 }}>Today&apos;s Hydration Flask</p>
            </div>

            <div>
              <h3 style={{ marginTop: 0 }}>One-Tap Drink Logger</h3>
              <p style={{ color: "#64748b", fontSize: 13, marginBottom: 14 }}>
                Tap a beverage to instantly add its hydration equivalent to your daily flask.
              </p>
              <div className="ht-tap-grid">
                {DRINKS.map((d) => {
                  const effectiveL = Number(((d.ml / 1000) * d.factor).toFixed(2));
                  return (
                    <button
                      key={d.name}
                      type="button"
                      className="ht-tap-tile"
                      disabled={saving}
                      onClick={() => saveEntry("water", effectiveL, "Liters", `${d.name} (${d.ml}ml)`)}
                    >
                      <span style={{ fontSize: 24 }}>{d.icon}</span>
                      <strong>{d.name}</strong>
                      <span style={{ fontSize: 12, color: "#0284c7", fontWeight: 700 }}>
                        +{d.ml} ml ({effectiveL} L)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. SLEEP TRACKER PAGE */}
      {activeTracker === "sleep" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Log Last Night&apos;s Sleep</h3>
          <div className="grid-3">
            <div>
              <label>Bedtime</label>
              <input type="time" value={bedTime} onChange={(e) => setBedTime(e.target.value)} />
            </div>
            <div>
              <label>Wake-up Time</label>
              <input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
              <span style={{ fontSize: 13, color: "#64748b" }}>Auto-Calculated Duration</span>
              <strong style={{ fontSize: 28, color: "#4338ca" }}>{calcSleepHours(bedTime, wakeTime)} hrs</strong>
            </div>
          </div>

          <label>How did you feel waking up?</label>
          <div className="ht-pill-row">
            {["Deep & Rested 😌", "Good 🙂", "Light Sleep 😐", "Restless 😣", "Exhausted 🥱"].map((q) => (
              <button
                key={q}
                type="button"
                className={`ht-pill ${sleepQuality === q ? "active" : ""}`}
                onClick={() => setSleepQuality(q)}
              >
                {q}
              </button>
            ))}
          </div>

          <button
            className="btn"
            disabled={saving}
            onClick={() =>
              saveEntry("sleep", calcSleepHours(bedTime, wakeTime), "Hours", `${bedTime} → ${wakeTime} | ${sleepQuality}`)
            }
          >
            Save Sleep Log
          </button>
        </div>
      )}

      {/* 3. AI NUTRITION TRACKER PAGE (AUTO-CALORIES) */}
      {activeTracker === "nutrition" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>AI Food & Calorie Recognition</h3>
          <p style={{ color: "#64748b", fontSize: 13, marginBottom: 14 }}>
            Upload a meal photo or type any dish—HealthIQ automatically detects the food and calculates calories for you.
          </p>

          <div className="ht-ai-food-box">
            <form onSubmit={handleFoodLookup} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                style={{ flex: 1, minWidth: 200, marginBottom: 0 }}
                placeholder="Type any meal (e.g. 2 idlis, chicken biryani, 3 rotis)..."
                value={foodQuery}
                onChange={(e) => setFoodQuery(e.target.value)}
              />
              <button className="btn" disabled={analyzingFood}>
                {analyzingFood ? "Detecting..." : "Auto-Calculate"}
              </button>
              <label className="btn btn-outline" style={{ marginBottom: 0, cursor: "pointer" }}>
                📷 Snap / Upload Food
                <input type="file" accept="image/*" style={{ display: "none" }} onChange={handleFoodPhoto} />
              </label>
            </form>

            {detectedFood && (
              <div
                style={{
                  marginTop: 14,
                  padding: 14,
                  background: "#ffffff",
                  borderRadius: 14,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div>
                  <strong style={{ fontSize: 16 }}>{detectedFood.food_name}</strong>
                  <div style={{ fontSize: 13, color: "#ea580c", fontWeight: 700 }}>
                    {detectedFood.calories} kcal — <span style={{ color: "#64748b", fontWeight: 400 }}>{detectedFood.notes}</span>
                  </div>
                </div>
                <button
                  className="btn"
                  disabled={saving}
                  onClick={async () => {
                    await saveEntry("nutrition", detectedFood.calories, "kcal", `${detectedFood.food_name} (${detectedFood.notes})`);
                    setDetectedFood(null);
                    setFoodQuery("");
                  }}
                >
                  + Log {detectedFood.calories} kcal
                </button>
              </div>
            )}
          </div>

          <label>Or One-Tap Common Meals (Auto-Calorie)</label>
          <div className="ht-tap-grid" style={{ marginTop: 8 }}>
            {QUICK_FOODS.map((f) => (
              <button
                key={f.name}
                type="button"
                className="ht-tap-tile"
                disabled={saving}
                onClick={() => saveEntry("nutrition", f.kcal, "kcal", f.name)}
              >
                <strong>{f.name}</strong>
                <span style={{ fontSize: 12, color: "#ea580c", fontWeight: 700 }}>{f.kcal} kcal</span>
                <span style={{ fontSize: 11, color: "#64748b" }}>{f.tag}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. ACTIVITY TRACKER PAGE */}
      {activeTracker === "activity" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Select Your Workout</h3>
          <div className="ht-tap-grid" style={{ marginBottom: 16 }}>
            {ACTIVITIES.map((a) => (
              <button
                key={a.name}
                type="button"
                className={`ht-tap-tile ${selectedActivity.name === a.name ? "selected" : ""}`}
                onClick={() => setSelectedActivity(a)}
              >
                <span style={{ fontSize: 24 }}>{a.icon}</span>
                <strong>{a.name}</strong>
                <span style={{ fontSize: 12, color: "#059669" }}>~{a.kcalPerMin} kcal/min</span>
              </button>
            ))}
          </div>

          <label>Duration: <strong>{activityMins} minutes</strong> (~{Math.round(activityMins * selectedActivity.kcalPerMin)} kcal burned)</label>
          <div className="ht-pill-row">
            {[15, 20, 30, 45, 60, 90].map((m) => (
              <button
                key={m}
                type="button"
                className={`ht-pill ${activityMins === m ? "active" : ""}`}
                onClick={() => setActivityMins(m)}
              >
                {m} min
              </button>
            ))}
          </div>

          <button
            className="btn"
            disabled={saving}
            onClick={() =>
              saveEntry(
                "activity",
                activityMins,
                "Minutes",
                `${selectedActivity.name} (~${Math.round(activityMins * selectedActivity.kcalPerMin)} kcal burned)`
              )
            }
          >
            Log {selectedActivity.name}
          </button>
        </div>
      )}

      {/* 5. MEDICINE TRACKER PAGE */}
      {activeTracker === "medicine" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Daily Medicine & Supplements</h3>
          <label>Quick-Tap Preset or Type Your Own</label>
          <div className="ht-pill-row">
            {PRESET_MEDS.map((m) => (
              <button
                key={m}
                type="button"
                className={`ht-pill ${medName === m ? "active" : ""}`}
                onClick={() => setMedName(m)}
              >
                💊 {m}
              </button>
            ))}
          </div>

          <div className="grid-2">
            <div>
              <label>Medicine / Supplement Name</label>
              <input value={medName} onChange={(e) => setMedName(e.target.value)} placeholder="e.g. Vitamin D3" />
            </div>
            <div>
              <label>Schedule Slot</label>
              <div className="ht-pill-row" style={{ marginTop: 4 }}>
                {["Morning", "Afternoon", "Night"].map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    className={`ht-pill ${medTime === slot ? "active" : ""}`}
                    onClick={() => setMedTime(slot)}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            className="btn"
            disabled={saving || !medName.trim()}
            onClick={() => saveEntry("medicine", 1, "Dose", `${medName.trim()} (${medTime})`)}
          >
            ✓ Mark Dose Taken
          </button>
          {activeAlert && (
         <div
           style={{
             marginTop: 14,
             padding: 12,
             borderRadius: 12,
             background: "#fef3c7",
             color: "#92400e",
             fontWeight: 700,
             display: "flex",
             justifyContent: "space-between",
             alignItems: "center",
           }}
         >
           <span>{activeAlert}</span>
           <button type="button" className="btn btn-outline" onClick={() => setActiveAlert("")}>Dismiss</button>
         </div>
       )}

       <hr style={{ margin: "20px 0", border: "none", borderTop: "1px solid #e2e8f0" }} />
       <h4 style={{ marginTop: 0 }}>🔔 Daily Browser Pill Reminders</h4>
       <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
         <input
           type="time"
           value={reminderClock}
           onChange={(e) => setReminderClock(e.target.value)}
           style={{ width: 150, marginBottom: 0 }}
         />
         <button type="button" className="btn btn-outline" onClick={addPillReminder}>
           + Set Daily Reminder
         </button>
         <button
           type="button"
           className="btn btn-outline"
           onClick={() => {
             setActiveAlert(`⏰ Reminder Demo: Time to take ${medName || "your medicine"}!`);
             if ("Notification" in window && Notification.permission === "granted") {
               new Notification("HealthIQ Medicine Reminder", {
                 body: `Time to take ${medName || "your medicine"}!`,
               });
             }
           }}
         >
           Test Alert
         </button>
       </div>

       {reminders.length > 0 && (
         <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
           {reminders.map((r) => (
             <div
               key={r.id}
               style={{
                 display: "flex",
                 justifyContent: "space-between",
                 alignItems: "center",
                 padding: "8px 12px",
                 borderRadius: 10,
                 border: "1px solid #cbd5e1",
               }}
             >
               <span>
                 ⏰ <strong>{r.time}</strong> — {r.name}
               </span>
               <button
                 type="button"
                 className="btn btn-danger"
                 onClick={() => setReminders(reminders.filter((x) => x.id !== r.id))}
               >
                 Remove
               </button>
             </div>
           ))}
         </div>
       )}
        </div>
      )}

      {/* 6. SYMPTOMS TRACKER PAGE */}
      {activeTracker === "symptoms" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>How Are You Feeling?</h3>
          <div className="ht-pill-row">
            {SYMPTOM_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`ht-pill ${symptomTag === tag ? "active" : ""}`}
                onClick={() => setSymptomTag(tag)}
              >
                {tag}
              </button>
            ))}
          </div>

          <label style={{ marginTop: 12 }}>
            Severity Level: <strong>{severity} / 10</strong>{" "}
            ({severity <= 3 ? "Mild 🙂" : severity <= 6 ? "Moderate 😐" : "Severe 😣"})
          </label>
          <input
            type="range"
            min="1"
            max="10"
            value={severity}
            className="ht-severity-slider"
            onChange={(e) => setSeverity(Number(e.target.value))}
          />

          <label style={{ marginTop: 12 }}>Optional Notes</label>
          <input
            placeholder="Triggers, duration, or extra details..."
            value={symptomNote}
            onChange={(e) => setSymptomNote(e.target.value)}
          />

          <button
            className="btn"
            disabled={saving}
            onClick={() => {
              saveEntry("symptoms", severity, "Severity (1-10)", `${symptomTag}${symptomNote ? ` — ${symptomNote}` : ""}`);
              setSymptomNote("");
            }}
          >
            Log Symptom
          </button>
        </div>
      )}

      {/* FILTERED RECENT LOGS FOR THIS TRACKER */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Recent {current.title} History</h3>
        {filteredLogs.length === 0 && (
          <p style={{ color: "#64748b", margin: 0 }}>No entries yet. Use the controls above to log your first entry!</p>
        )}
        {filteredLogs.map((l) => (
          <div
            key={l.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "10px 0",
              borderBottom: "1px solid #e2e8f0",
            }}
          >
            <div>
              <strong>{l.value ?? "-"} {l.unit}</strong> {l.notes ? `— ${l.notes}` : ""}
              <div style={{ fontSize: 12, color: "#64748b" }}>{new Date(l.logged_at).toLocaleString()}</div>
            </div>
            <button className="btn btn-danger" onClick={() => onDeleteLog(l.id)}>Delete</button>
          </div>
        ))}
      </div>
    </>
  );
}