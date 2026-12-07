import React, { useMemo, useState } from "react";

const CHART_METRICS = [
  { key: "water", label: "Hydration (L)", color: "#0284c7", goal: 2.5 },
  { key: "sleep", label: "Sleep (hrs)", color: "#4f46e5", goal: 8 },
  { key: "nutrition", label: "Calories Intake (kcal)", color: "#ea580c", goal: 2000 },
  { key: "activity", label: "Active Movement (min)", color: "#059669", goal: 45 },
  { key: "symptoms", label: "Symptom Severity (/10)", color: "#dc2626", goal: 10 },
];

export default function HealthAnalytics({ logs, assessments, user, analytics }) {
  const [selectedMetric, setSelectedMetric] = useState("water");

  // Build last 7 days buckets
  const dailyData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push({
        key: d.toDateString(),
        shortLabel: d.toLocaleDateString("en-US", { weekday: "short" }),
        dateNum: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        water: 0,
        sleep: 0,
        nutrition: 0,
        activity: 0,
        burned: 0,
        symptomsSum: 0,
        symptomsCount: 0,
      });
    }

    const map = Object.fromEntries(days.map((d) => [d.key, d]));

    logs.forEach((l) => {
      const bucket = map[new Date(l.logged_at).toDateString()];
      if (!bucket) return;
      const val = Number(l.value || 0);
      if (l.tracker_type === "symptoms") {
        bucket.symptomsSum += val;
        bucket.symptomsCount += 1;
      } else if (bucket[l.tracker_type] !== undefined) {
        bucket[l.tracker_type] = Number((bucket[l.tracker_type] + val).toFixed(2));
      }
      if (l.tracker_type === "activity") {
        bucket.burned += Math.round(val * 6.5);
      }
    });

    return days.map((d) => ({
      ...d,
      symptoms: d.symptomsCount ? Number((d.symptomsSum / d.symptomsCount).toFixed(1)) : 0,
    }));
  }, [logs]);

  // Cross-Module Smart Nudges
  const smartNudges = useMemo(() => {
    const nudges = [];
    const today = dailyData[dailyData.length - 1];
    const avgSleep = dailyData.reduce((s, d) => s + d.sleep, 0) / 7;
    const avgWater = dailyData.reduce((s, d) => s + d.water, 0) / 7;

    if (today?.symptoms >= 5 && today?.water < 1.5) {
      nudges.push({
        level: "warn",
        title: "Dehydration & Symptom Alert",
        text: `You logged moderate-to-high symptoms (${today.symptoms}/10) today while hydration is at ${today.water} L. Increasing water intake can help ease headaches and fatigue.`,
      });
    }

    if (avgSleep > 0 && avgSleep < 6.5) {
      nudges.push({
        level: "warn",
        title: "Weekly Sleep Deficit Detected",
        text: `Your 7-day sleep average is ${avgSleep.toFixed(1)} hrs (below the 7–9 hr clinical guideline). Chronic short sleep elevates metabolic and cardiovascular stress.`,
      });
    }

    const highRiskAss = assessments.find((a) => a.probability >= 0.5);
    if (highRiskAss) {
      nudges.push({
        level: "alert",
        title: `Elevated ${highRiskAss.disease_key.replace("_", " ").toUpperCase()} Risk Follow-Up`,
        text: `Your latest assessment showed ${(highRiskAss.probability * 100).toFixed(1)}% risk. Keep logging daily activity and nutrition, and export your Clinical Report PDF for a physician consult.`,
      });
    }

    if (user?.bmi && user.bmi >= 25) {
      nudges.push({
        level: "info",
        title: `BMI Baseline Insight (${user.bmi} kg/m²)`,
        text: "Your profile BMI is in the overweight/elevated range. Aiming for 45 min/day in Active Movement supports healthier insulin and heart markers.",
      });
    }

    if (nudges.length === 0) {
      nudges.push({
        level: "good",
        title: "All Tracked Signals Balanced",
        text: `7-day average hydration is ${avgWater.toFixed(1)} L/day with steady habits. Keep logging daily to maintain your HealthIQ Wellness Score!`,
      });
    }

    return nudges;
  }, [dailyData, assessments, user]);

  const activeMeta = CHART_METRICS.find((m) => m.key === selectedMetric);
  const maxVal = Math.max(activeMeta.goal, ...dailyData.map((d) => d[selectedMetric] || 0), 1);

  return (
    <>
      <h2 className="page-title">Health Analytics & Smart Correlations</h2>
      <p className="page-sub">7-day visual habit trends and cross-module clinical insights.</p>

      {/* CROSS-MODULE SMART NUDGES */}
      <div className="card">
        <h3>AI Cross-Module Smart Nudges</h3>
        <div style={{ display: "grid", gap: 10 }}>
          {smartNudges.map((n, i) => {
            const bg =
              n.level === "alert" ? "#fef2f2" : n.level === "warn" ? "#fffbeb" : n.level === "info" ? "#eff6ff" : "#f0fdf4";
            const border =
              n.level === "alert" ? "#ef4444" : n.level === "warn" ? "#f59e0b" : n.level === "info" ? "#3b82f6" : "#10b981";
            return (
              <div
                key={i}
                style={{
                  padding: "12px 16px",
                  borderRadius: 12,
                  background: bg,
                  borderLeft: `4px solid ${border}`,
                  color: "#1e293b",
                }}
              >
                <strong>{n.title}</strong>
                <div style={{ fontSize: 13, marginTop: 4, color: "#334155" }}>{n.text}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* INTERACTIVE 7-DAY TREND CHART */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>7-Day Interactive Trend Chart</h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {CHART_METRICS.map((m) => (
              <button
                key={m.key}
                type="button"
                className={`disease-chip ${selectedMetric === m.key ? "active" : ""}`}
                style={{ marginBottom: 0 }}
                onClick={() => setSelectedMetric(m.key)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="analytics-chart-box">
          {dailyData.map((d) => {
            const val = d[selectedMetric] || 0;
            const heightPct = Math.min(100, Math.round((val / maxVal) * 100));
            return (
              <div key={d.key} className="analytics-bar-col">
                <span className="analytics-bar-val">{val}</span>
                <div className="analytics-bar-track">
                  <div
                    className="analytics-bar-fill"
                    style={{ height: `${Math.max(heightPct, val > 0 ? 8 : 2)}%`, background: activeMeta.color }}
                    title={`${d.dateNum}: ${val}`}
                  />
                </div>
                <strong style={{ fontSize: 12 }}>{d.shortLabel}</strong>
                <span style={{ fontSize: 11, color: "#64748b" }}>{d.dateNum}</span>
              </div>
            );
          })}
        </div>
        <div style={{ fontSize: 12, color: "#64748b", marginTop: 10 }}>
          Daily target benchmark: <strong>{activeMeta.goal}</strong> ({activeMeta.label})
        </div>
      </div>

      {/* CALORIE INTAKE VS ACTIVE BURN */}
      <div className="card">
        <h3>7-Day Calorie Intake vs. Active Burn</h3>
        <div className="grid-3" style={{ marginBottom: 0 }}>
          {dailyData.slice(-3).map((d) => (
            <div key={d.key} style={{ padding: 14, borderRadius: 12, border: "1px solid #e2e8f0" }}>
              <strong>{d.shortLabel} ({d.dateNum})</strong>
              <div style={{ fontSize: 13, marginTop: 6, color: "#ea580c" }}>
                Intake: <strong>{d.nutrition} kcal</strong>
              </div>
              <div style={{ fontSize: 13, marginTop: 2, color: "#059669" }}>
                Burned: <strong>{d.burned} kcal</strong> ({d.activity} min)
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SUMMARY STAT CARDS */}
      <div className="grid-3">
        {CHART_METRICS.map((m) => {
          const stat = analytics?.by_tracker?.[m.key];
          return (
            <div className="card" key={m.key}>
              <h3>{m.label}</h3>
              <p>Total Entries: <strong>{stat?.count || 0}</strong></p>
              <p>Cumulative: <strong>{stat?.total || 0}</strong></p>
              <p>Latest Logged: <strong>{stat?.latest_value ?? "-"}</strong></p>
            </div>
          );
        })}
      </div>
    </>
  );
}