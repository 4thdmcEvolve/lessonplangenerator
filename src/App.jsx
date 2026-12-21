import { useState, useEffect } from "react";

const NAVY = "#1B3A6B";
const GOLD = "#C9A84C";
const DARK = "#0d1b2a";

function useMediaQuery(query) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(query);
    setMatches(media.matches);
    const listener = (e) => setMatches(e.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [query]);
  return matches;
}

const MathCheck = ({ check }) => {
  if (!check) return null;
  if (check.status === "unfinished") {
    return <div style={{ marginTop: 8 }}><strong>The final number check did not finish.</strong> Check the calculations before using with students.</div>;
  }
  return (
    <div style={{ marginTop: 8 }}>
      <div>
        Final number check: {check.checked} {check.checked === 1 ? "calculation" : "calculations"} rechecked by calculator
        {check.corrected > 0 ? `, ${check.corrected} corrected before you saw it` : ""}.
        {check.unreadable > 0 ? ` ${check.unreadable} could not be checked by calculator.` : ""}
      </div>
      {check.wrong.length > 0 && (
        <div style={{ marginTop: 6, color: "#b35900", background: "#fff4e5", borderRadius: 6, padding: "8px 10px" }}>
          <strong>Fix these before using with students:</strong>
          {check.wrong.map((w, i) => (
            <div key={i}>"{w.quote}" {w.claim ? "is backwards. The calculator says" : "should be"} {w.correct}</div>
          ))}
        </div>
      )}
    </div>
  );
};

const CheckNotes = ({ notes }) => notes ? (
  <details style={{ marginTop: 8 }}>
    <summary style={{ cursor: "pointer", fontWeight: 700 }}>See what was checked and anything flagged</summary>
    <div style={{ whiteSpace: "pre-wrap", marginTop: 8, maxHeight: 260, overflowY: "auto" }}>{notes}</div>
  </details>
) : null;

export default function App() {
  const isDesktop = useMediaQuery("(min-width: 768px)");

  const [subject, setSubject] = useState("");
  const [grade, setGrade] = useState("");
  const [topic, setTopic] = useState("");
  const [duration, setDuration] = useState("60");
  const [learningStyle, setLearningStyle] = useState("mixed");
  const [standard, setStandard] = useState("");
  const [extras, setExtras] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [verificationRan, setVerificationRan] = useState(false);
  const [verificationType, setVerificationType] = useState("");
  const [computationalPassed, setComputationalPassed] = useState(null);
  const [verificationNotes, setVerificationNotes] = useState("");
  const [mathCheck, setMathCheck] = useState(null);
  const [remaining, setRemaining] = useState(null);
  const [limit, setLimit] = useState(null);

  const [unlocked, setUnlocked] = useState(
    typeof window !== "undefined" && localStorage.getItem("toolkit_unlocked") === "yes"
  );
  const [pwInput, setPwInput] = useState("");
  const [authChecking, setAuthChecking] = useState(false);
  const [authError, setAuthError] = useState("");

  // Returning subscribers skip the code screen, so load their remaining count.
  useEffect(() => {
    const saved = localStorage.getItem("toolkit_password");
    if (!unlocked || !saved) return;
    fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: saved }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) { setRemaining(d.remaining); setLimit(d.limit); } })
      .catch(() => {});
  }, []);

  const tryUnlock = async () => {
    if (!pwInput.trim() || authChecking) return;
    setAuthChecking(true);
    setAuthError("");
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pwInput.trim() }),
      });
      if (r.ok) {
        const data = await r.json();
        localStorage.setItem("toolkit_password", pwInput.trim());
        localStorage.setItem("toolkit_unlocked", "yes");
        setRemaining(data.remaining);
        setLimit(data.limit);
        setUnlocked(true);
      } else if (r.status === 401) {
        setAuthError("That access code did not match. Check it and try again.");
      } else {
        setAuthError("We could not check your code right now. Try again in a minute.");
      }
    } catch (err) {
      setAuthError("Connection error. Try again.");
    } finally {
      setAuthChecking(false);
    }
  };

  const generate = async () => {
    if (!subject || !grade || !topic) {
      setError("Please fill in Subject, Grade Level, and Topic.");
      return;
    }
    setError("");
    setResult("");
    setLoading(true);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          grade,
          topic,
          duration,
          learningStyle,
          standard,
          extras,
          toolkitPassword: localStorage.getItem("toolkit_password") || "",
        }),
      });
      const json = await res.json();
      if (json.error) {
        if (json.error.code === "AUTH_REQUIRED") {
          localStorage.removeItem("toolkit_unlocked");
          localStorage.removeItem("toolkit_password");
          setUnlocked(false);
          setError("That access code is no longer valid. Please re-enter.");
          return;
        }
        if (json.error.code === "LIMIT_REACHED") {
          setError(json.error.message);
          setRemaining(0);
          return;
        }
        setError("Error: " + json.error.message); return;
      }
      if (!json.text) { setError("Nothing returned. Please try again."); return; }
      setResult(json.text);
      setVerificationRan(json.verificationRan);
      setVerificationType(json.verificationType || "");
      setComputationalPassed(
        json.computationalPassed === false && json.mathCheck?.status === "clean" && json.mathCheck.checked > 0 && !json.mathCheck.unreadable
          ? "recheck"
          : json.computationalPassed
      );
      setVerificationNotes(json.verificationNotes || "");
      setMathCheck(json.mathCheck || null);
      if (json.remaining !== undefined) setRemaining(json.remaining);
      if (json.limit !== undefined) setLimit(json.limit);
    } catch (e) {
      setError("Request failed: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  const copy = () => {
    navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const reset = () => {
    setResult("");
    setError("");
    setVerificationRan(false);
    setVerificationType("");
    setComputationalPassed(null);
  };

  const renderResult = (text) =>
    text.split("\n").map((line, i) => {
      const t = line.trim();
      if (!t) return <div key={i} style={{ height: 8 }} />;
      if (/^\d+\.\s/.test(t) || /^#{1,3}\s/.test(t)) {
        return (
          <div key={i} style={{ fontWeight: 800, fontSize: 15, color: NAVY, borderLeft: `4px solid ${GOLD}`, paddingLeft: 12, margin: "18px 0 8px" }}>
            {t.replace(/^#+\s*/, "").replace(/\*\*/g, "")}
          </div>
        );
      }
      if (t.startsWith("-") || t.startsWith("•")) {
        return (
          <div key={i} style={{ display: "flex", gap: 10, margin: "5px 0 5px 12px", fontSize: 14, color: "#333", lineHeight: 1.6 }}>
            <span style={{ color: GOLD, fontWeight: 900, flexShrink: 0 }}>•</span>
            <span>{t.replace(/^[-•]\s*/, "").replace(/\*\*/g, "")}</span>
          </div>
        );
      }
      return <div key={i} style={{ fontSize: 14, color: "#444", lineHeight: 1.7, margin: "3px 0" }}>{t.replace(/\*\*/g, "")}</div>;
    });

  const Label = ({ text, required }) => (
    <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 11, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", marginBottom: 7 }}>
      {text} {required && <span style={{ color: GOLD }}>*</span>}
    </div>
  );

  const inp = (extra = {}) => ({
    width: "100%",
    background: "rgba(255,255,255,0.07)",
    border: "1px solid rgba(255,255,255,0.15)",
    borderRadius: isDesktop ? 8 : 10,
    color: "#fff",
    padding: isDesktop ? "11px 14px" : "14px 16px",
    fontSize: isDesktop ? 14 : 16,
    outline: "none",
    fontFamily: "inherit",
    boxSizing: "border-box",
    WebkitAppearance: "none",
    ...extra,
  });

  const RemainingBadge = () => remaining !== null ? (
    <div style={{ color: remaining <= 2 ? "#ffb066" : "rgba(255,255,255,0.4)", fontSize: 11, letterSpacing: 1 }}>
      {remaining} of {limit} generations left
    </div>
  ) : null;

  if (!unlocked) {
    return (
      <div style={{
        position: "fixed", inset: 0, zIndex: 9999,
        background: `linear-gradient(160deg, ${DARK} 0%, ${NAVY} 100%)`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "'Segoe UI', system-ui, sans-serif", padding: 20,
      }}>
        <div style={{
          maxWidth: 380, width: "100%", textAlign: "center",
          background: "rgba(255,255,255,0.04)", border: "1px solid rgba(201,168,76,0.25)",
          borderRadius: 12, padding: "40px 32px",
        }}>
          <div style={{
            display: "inline-block", border: `1px solid ${GOLD}`, color: GOLD,
            fontSize: 10, letterSpacing: 4, padding: "4px 14px", marginBottom: 20,
            fontWeight: 700, borderRadius: 2, textTransform: "uppercase",
            fontFamily: "monospace",
          }}>4THDMC | EVOLVE LLC</div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 26, fontWeight: 900, color: "#fff", marginBottom: 10 }}>
            Lesson Plan Generator
          </div>
          <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, marginBottom: 28, lineHeight: 1.5 }}>
            Enter your access code to continue.
          </div>
          <input
            type="password"
            value={pwInput}
            disabled={authChecking}
            onChange={(e) => { setPwInput(e.target.value); setAuthError(""); }}
            onKeyDown={(e) => { if (e.key === "Enter") tryUnlock(); }}
            placeholder="Access code"
            style={{
              width: "100%", boxSizing: "border-box", padding: "13px 16px",
              background: "rgba(255,255,255,0.07)",
              border: `1px solid ${authError ? "rgba(255,80,80,0.5)" : "rgba(255,255,255,0.2)"}`,
              borderRadius: 8, color: "#fff", fontSize: 15, outline: "none",
              marginBottom: authError ? 8 : 16, opacity: authChecking ? 0.6 : 1,
            }}
          />
          {authError && (
            <div style={{ color: "#ff9090", fontSize: 12, marginBottom: 16, textAlign: "left" }}>
              {authError}
            </div>
          )}
          <button
            disabled={authChecking || !pwInput.trim()}
            onClick={tryUnlock}
            style={{
              width: "100%", padding: 14,
              background: authChecking ? "rgba(201,168,76,0.5)" : GOLD,
              color: DARK, border: "none", borderRadius: 8, fontWeight: 900,
              fontSize: 14, letterSpacing: 2,
              cursor: authChecking ? "wait" : "pointer", textTransform: "uppercase",
            }}
          >{authChecking ? "Checking..." : "Unlock Tool"}</button>
          <div style={{ color: "rgba(255,255,255,0.3)", fontSize: 12, marginTop: 20, lineHeight: 1.5 }}>
            Not a subscriber yet? Visit brrteaching.com to join.
          </div>
        </div>
      </div>
    );
  }

  // ── MOBILE LAYOUT ──────────────────────────────────────────────────────
  if (!isDesktop) {
    return (
      <div style={{ minHeight: "100vh", background: `linear-gradient(160deg, ${DARK}, ${NAVY})`, fontFamily: "'Segoe UI', system-ui, sans-serif", padding: "0 0 80px" }}>

        <div style={{ borderBottom: "1px solid rgba(255,255,255,0.08)", padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontWeight: 900, fontSize: 14, color: "#fff", letterSpacing: 1 }}>
            4THDMC <span style={{ color: GOLD }}>|</span> EVOLVE LLC
          </div>
          <RemainingBadge />
        </div>

        <div style={{ textAlign: "center", padding: "32px 20px 24px" }}>
          <div style={{ display: "inline-block", border: `1px solid ${GOLD}`, color: GOLD, fontSize: 10, letterSpacing: 4, padding: "5px 14px", marginBottom: 14, fontWeight: 700, borderRadius: 2 }}>
            4THDMC | EVOLVE LLC
          </div>
          <div style={{ fontSize: "clamp(32px, 9vw, 52px)", fontWeight: 900, color: "#fff", lineHeight: 1.1, letterSpacing: 1 }}>
            LESSON PLAN<br /><span style={{ color: GOLD }}>GENERATOR</span>
          </div>
          <div style={{ width: 40, height: 3, background: GOLD, margin: "14px auto 10px" }} />
          <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 13, fontStyle: "italic" }}>
            "Begin Anyway. Evolve Always. Repeat Forever."
          </div>
        </div>

        {!result && (
          <div style={{ maxWidth: 480, margin: "0 auto", padding: "0 16px" }}>
            <div style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 16, padding: "24px 18px" }}>
              <div style={{ color: GOLD, fontWeight: 700, fontSize: 12, letterSpacing: 3, textTransform: "uppercase", marginBottom: 22 }}>Build Your Lesson Plan</div>

              <div style={{ marginBottom: 16 }}>
                <Label text="Subject" required />
                <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="e.g. Business Management" style={inp()} />
              </div>

              <div style={{ marginBottom: 16 }}>
                <Label text="Grade Level" required />
                <select value={grade} onChange={e => setGrade(e.target.value)} style={inp({ background: "#162d52", color: grade ? "#fff" : "rgba(255,255,255,0.35)" })}>
                  <option value="">Select grade...</option>
                  {["K","1st","2nd","3rd","4th","5th","6th","7th","8th","9th","10th","11th","12th","College"].map(g => <option key={g} value={g}>{g} Grade</option>)}
                </select>
              </div>

              <div style={{ marginBottom: 16 }}>
                <Label text="Topic / Lesson Title" required />
                <input value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g. Introduction to Accounting" style={inp()} />
              </div>

              <div style={{ marginBottom: 20 }}>
                <Label text="Class Duration" />
                <div style={{ display: "flex", gap: 8 }}>
                  {["30","45","60","75","90"].map(d => (
                    <button key={d} onClick={() => setDuration(d)} style={{
                      flex: 1, padding: "13px 4px", borderRadius: 8,
                      border: `1px solid ${duration === d ? GOLD : "rgba(255,255,255,0.2)"}`,
                      background: duration === d ? "rgba(201,168,76,0.18)" : "transparent",
                      color: duration === d ? GOLD : "rgba(255,255,255,0.55)",
                      fontWeight: 700, fontSize: 14, cursor: "pointer"
                    }}>{d}m</button>
                  ))}
                </div>
              </div>

              <button onClick={() => setShowAdvanced(!showAdvanced)} style={{
                width: "100%", padding: "12px 16px", marginBottom: 20,
                background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 10, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between"
              }}>
                <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 13, fontWeight: 600 }}>
                  Advanced Options
                </span>
                <span style={{ color: GOLD, fontSize: 14 }}>{showAdvanced ? "▲" : "▼"}</span>
              </button>

              {showAdvanced && (
                <div style={{ marginBottom: 20, padding: "16px", background: "rgba(255,255,255,0.02)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.08)" }}>
                  <div style={{ marginBottom: 14 }}>
                    <Label text="Learning Style" />
                    <select value={learningStyle} onChange={e => setLearningStyle(e.target.value)} style={inp({ background: "#162d52" })}>
                      <option value="mixed">Mixed / Balanced</option>
                      <option value="visual">Visual Learners</option>
                      <option value="auditory">Auditory Learners</option>
                      <option value="kinesthetic">Kinesthetic / Hands-On</option>
                      <option value="reading">Reading / Writing</option>
                    </select>
                  </div>
                  <div style={{ marginBottom: 14 }}>
                    <Label text="Standards (optional)" />
                    <input value={standard} onChange={e => setStandard(e.target.value)} placeholder="e.g. CCSS.ELA-LITERACY.RL.6.4" style={inp()} />
                  </div>
                  <div>
                    <Label text="Special Notes (optional)" />
                    <textarea value={extras} onChange={e => setExtras(e.target.value)} placeholder="IEP accommodations, class size, technology..." rows={3} style={{ ...inp(), resize: "vertical" }} />
                  </div>
                </div>
              )}

              {error && <div style={{ background: "rgba(255,80,80,0.12)", border: "1px solid rgba(255,80,80,0.3)", color: "#ff9090", padding: "12px 14px", borderRadius: 8, fontSize: 14, marginBottom: 16 }}>{error}</div>}

              <button onClick={generate} disabled={loading || remaining === 0} style={{
                width: "100%", padding: 18, background: (loading || remaining === 0) ? "rgba(201,168,76,0.4)" : GOLD,
                color: DARK, border: "none", borderRadius: 10, fontWeight: 900,
                fontSize: 17, letterSpacing: 2, cursor: (loading || remaining === 0) ? "not-allowed" : "pointer", textTransform: "uppercase"
              }}>
                {loading ? "Generating..." : remaining === 0 ? "Monthly Limit Reached" : "GENERATE LESSON PLAN"}
              </button>
              <div style={{ textAlign: "center", color: "rgba(255,255,255,0.35)", fontSize: 12, marginTop: 10, lineHeight: 1.5 }}>
                {loading
                  ? "This can take 2 to 3 minutes — it's running multiple accuracy checks behind the scenes. No need to refresh or click again."
                  : "Generation includes built-in fact and math verification, so it may take longer than a typical AI tool (up to 3 minutes)."}
              </div>
            </div>
          </div>
        )}

        {result && (
          <div style={{ maxWidth: 480, margin: "0 auto", padding: "0 16px" }}>
            <div style={{ background: "#fff", borderRadius: 16, padding: "24px 18px", boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }}>
              <div style={{ marginBottom: 18, paddingBottom: 14, borderBottom: `2px solid ${GOLD}` }}>
                <div style={{ display: "inline-block", background: "rgba(201,168,76,0.12)", border: `1px solid ${GOLD}`, color: GOLD, fontSize: 10, fontWeight: 700, letterSpacing: 2, padding: "4px 10px", borderRadius: 20, marginBottom: 8, textTransform: "uppercase" }}>Ready to Use</div>
                <div style={{ fontWeight: 900, fontSize: 19, color: NAVY, lineHeight: 1.2 }}>{topic}</div>
                <div style={{ color: "#999", fontSize: 12, marginTop: 4 }}>{grade} Grade · {subject} · {duration} min</div>
              </div>
              <div>{renderResult(result)}</div>
              <div style={{
                background: computationalPassed === false ? "rgba(255,176,102,0.12)" : "rgba(255,255,255,0.5)",
                border: computationalPassed === false ? "1px solid rgba(255,176,102,0.5)" : "1px solid rgba(0,0,0,0.08)",
                borderRadius: 10, padding: "12px 14px", marginTop: 18, fontSize: 12,
                color: computationalPassed === false ? "#b35900" : "#777", lineHeight: 1.6,
              }}>
                {!verificationRan && <span>No factual or computational content needed verification for this topic.</span>}
                {verificationRan && computationalPassed === false && (
                  <><strong>The sample math could not be confirmed two ways before writing.</strong> Look over the examples before using with students.</>
                )}
                {verificationRan && computationalPassed !== false && (
                  <><strong style={{ color: NAVY }}>
                    {computationalPassed === "recheck" ? "Every calculation in this lesson was rechecked by calculator." : verificationType === "both" ? "Facts checked by web search and math solved two ways before writing this lesson." : verificationType === "math" ? "Math solved two ways before writing this lesson." : "Facts checked by web search before writing this lesson."}
                  </strong></>
                )}
              <MathCheck check={mathCheck} />
              {verificationRan && <CheckNotes notes={verificationNotes} />}
              </div>
              <div style={{ background: "rgba(201,168,76,0.08)", border: `1px solid ${GOLD}`, borderRadius: 10, padding: "14px 16px", marginTop: 12, fontSize: 13, color: "#444", lineHeight: 1.6 }}>
                <strong style={{ color: NAVY }}>Need differentiation strategies for this lesson?</strong> Paste this lesson plan into the{" "}
                <a href="https://diffhelp.4thdmc.space/" target="_blank" rel="noopener noreferrer" style={{ color: NAVY, fontWeight: 700, textDecoration: "underline" }}>
                  Differentiation Helper
                </a>{" "}
                to get specific adaptations for struggling learners, advanced students, and different learning styles.
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
                <button onClick={copy} style={{ padding: 15, background: NAVY, color: "#fff", border: "none", borderRadius: 10, fontWeight: 700, fontSize: 15, cursor: "pointer" }}>
                  {copied ? "Copied!" : "Copy to Clipboard"}
                </button>
                <button onClick={reset} style={{ padding: 15, background: "transparent", color: NAVY, border: `1px solid ${NAVY}`, borderRadius: 10, fontWeight: 700, fontSize: 15, cursor: "pointer" }}>
                  New Lesson Plan
                </button>
              </div>
            </div>
          </div>
        )}

        <div style={{ textAlign: "center", marginTop: 48, color: "rgba(255,255,255,0.18)", fontSize: 10, letterSpacing: 3, textTransform: "uppercase", padding: "0 16px 24px" }}>
          <div>© 2026 <span style={{ color: "rgba(201,168,76,0.55)" }}>4THDMC | EVOLVE LLC</span> · All Rights Reserved</div>
          <div style={{ marginTop: 6, fontSize: 9, letterSpacing: 2, color: "rgba(255,255,255,0.12)" }}>Brandon Russell · The Multiplier · Chattanooga, TN</div>
        </div>
      </div>
    );
  }

  // ── DESKTOP LAYOUT ─────────────────────────────────────────────────────
  return (
    <div style={{ minHeight: "100vh", background: `linear-gradient(135deg, ${DARK} 0%, ${NAVY} 60%, ${DARK} 100%)`, fontFamily: "'Segoe UI', system-ui, sans-serif" }}>

      <div style={{ borderBottom: "1px solid rgba(255,255,255,0.08)", padding: "16px 48px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ fontWeight: 900, fontSize: 18, color: "#fff", letterSpacing: 1 }}>
          4THDMC <span style={{ color: GOLD }}>|</span> EVOLVE LLC
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <RemainingBadge />
          <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 12, fontStyle: "italic" }}>
            Lesson Plan Generator
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "40px 40px 80px", display: "grid", gridTemplateColumns: result ? "1fr 1fr" : "1fr", gap: 32, alignItems: "start" }}>

        <div>
          <div style={{ marginBottom: 32 }}>
            <div style={{ fontSize: 42, fontWeight: 900, color: "#fff", lineHeight: 1, letterSpacing: 1 }}>
              LESSON PLAN<br /><span style={{ color: GOLD }}>GENERATOR</span>
            </div>
            <div style={{ width: 40, height: 3, background: GOLD, margin: "14px 0 12px" }} />
            <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 14, fontStyle: "italic" }}>
              "Begin Anyway. Evolve Always. Repeat Forever."
            </div>
          </div>

          <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: 28 }}>
            <div style={{ color: GOLD, fontWeight: 700, fontSize: 12, letterSpacing: 3, textTransform: "uppercase", marginBottom: 24 }}>Lesson Details</div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
              <div>
                <Label text="Subject" required />
                <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="e.g. Business Management" style={inp()} />
              </div>
              <div>
                <Label text="Grade Level" required />
                <select value={grade} onChange={e => setGrade(e.target.value)} style={inp({ background: "#162d52", color: grade ? "#fff" : "rgba(255,255,255,0.35)" })}>
                  <option value="">Select grade...</option>
                  {["K","1st","2nd","3rd","4th","5th","6th","7th","8th","9th","10th","11th","12th","College"].map(g => <option key={g} value={g}>{g} Grade</option>)}
                </select>
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <Label text="Topic / Lesson Title" required />
              <input value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g. Introduction to Accounting Principles" style={inp()} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
              <div>
                <Label text="Duration" />
                <select value={duration} onChange={e => setDuration(e.target.value)} style={inp({ background: "#162d52" })}>
                  {["30","45","60","75","90"].map(d => <option key={d} value={d}>{d} minutes</option>)}
                </select>
              </div>
              <div>
                <Label text="Learning Style" />
                <select value={learningStyle} onChange={e => setLearningStyle(e.target.value)} style={inp({ background: "#162d52" })}>
                  <option value="mixed">Mixed / Balanced</option>
                  <option value="visual">Visual Learners</option>
                  <option value="auditory">Auditory Learners</option>
                  <option value="kinesthetic">Kinesthetic / Hands-On</option>
                  <option value="reading">Reading / Writing</option>
                </select>
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <Label text="Standards or Objectives (optional)" />
              <input value={standard} onChange={e => setStandard(e.target.value)} placeholder="e.g. CCSS.ELA-LITERACY.RL.6.4 or custom objective" style={inp()} />
            </div>

            <div style={{ marginBottom: 24 }}>
              <Label text="Special Notes (optional)" />
              <textarea value={extras} onChange={e => setExtras(e.target.value)} placeholder="e.g. IEP accommodations, class size, available technology..." rows={3} style={{ ...inp(), resize: "vertical" }} />
            </div>

            {error && (
              <div style={{ background: "rgba(255,80,80,0.1)", border: "1px solid rgba(255,80,80,0.3)", color: "#ff9090", padding: "12px 16px", borderRadius: 8, fontSize: 13, marginBottom: 16, lineHeight: 1.5 }}>
                {error}
              </div>
            )}

            <button onClick={generate} disabled={loading || remaining === 0} style={{
              width: "100%", padding: "16px", background: (loading || remaining === 0) ? "rgba(201,168,76,0.4)" : GOLD,
              color: DARK, border: "none", borderRadius: 8, fontWeight: 900,
              fontSize: 16, letterSpacing: 3, cursor: (loading || remaining === 0) ? "not-allowed" : "pointer", textTransform: "uppercase",
              transition: "all 0.2s", boxShadow: (loading || remaining === 0) ? "none" : "0 4px 20px rgba(201,168,76,0.25)"
            }}>
              {loading ? "Generating Your Lesson Plan..." : remaining === 0 ? "Monthly Limit Reached" : "GENERATE LESSON PLAN"}
            </button>
            <div style={{ textAlign: "center", color: "rgba(255,255,255,0.35)", fontSize: 12, marginTop: 10, lineHeight: 1.5 }}>
              {loading
                ? "This can take 2 to 3 minutes — it's running multiple accuracy checks behind the scenes. No need to refresh or click again."
                : "Generation includes built-in fact and math verification, so it may take longer than a typical AI tool (up to 3 minutes)."}
            </div>
          </div>
        </div>

        {result && (
          <div style={{ background: "#fff", borderRadius: 14, padding: "32px 28px", boxShadow: "0 24px 60px rgba(0,0,0,0.4)", position: "sticky", top: 24, maxHeight: "85vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20, paddingBottom: 16, borderBottom: `2px solid ${GOLD}`, flexWrap: "wrap", gap: 10 }}>
              <div>
                <div style={{ background: "rgba(201,168,76,0.12)", border: `1px solid ${GOLD}`, color: GOLD, fontSize: 10, fontWeight: 700, letterSpacing: 2, padding: "4px 10px", borderRadius: 20, marginBottom: 8, display: "inline-block", textTransform: "uppercase" }}>Ready to Use</div>
                <div style={{ fontWeight: 900, fontSize: 20, color: NAVY, lineHeight: 1.2 }}>{topic}</div>
                <div style={{ color: "#999", fontSize: 12, marginTop: 4 }}>{grade} Grade · {subject} · {duration} min</div>
              </div>
            </div>

            <div>{renderResult(result)}</div>

            <div style={{
              background: computationalPassed === false ? "rgba(255,176,102,0.12)" : "rgba(255,255,255,0.5)",
              border: computationalPassed === false ? "1px solid rgba(255,176,102,0.5)" : "1px solid rgba(0,0,0,0.08)",
              borderRadius: 10, padding: "12px 14px", marginTop: 20, fontSize: 12,
              color: computationalPassed === false ? "#b35900" : "#777", lineHeight: 1.6,
            }}>
              {!verificationRan && <span>No factual or computational content needed verification for this topic.</span>}
              {verificationRan && computationalPassed === false && (
                <><strong>The sample math could not be confirmed two ways before writing.</strong> Look over the examples before using with students.</>
              )}
              {verificationRan && computationalPassed !== false && (
                <><strong style={{ color: NAVY }}>
                  {computationalPassed === "recheck" ? "Every calculation in this lesson was rechecked by calculator." : verificationType === "both" ? "Facts checked by web search and math solved two ways before writing this lesson." : verificationType === "math" ? "Math solved two ways before writing this lesson." : "Facts checked by web search before writing this lesson."}
                </strong></>
              )}
              <MathCheck check={mathCheck} />
              {verificationRan && <CheckNotes notes={verificationNotes} />}
            </div>

            <div style={{ background: "rgba(201,168,76,0.08)", border: `1px solid ${GOLD}`, borderRadius: 10, padding: "14px 16px", marginTop: 12, fontSize: 13, color: "#444", lineHeight: 1.6 }}>
              <strong style={{ color: NAVY }}>Need differentiation strategies for this lesson?</strong> Paste this lesson plan into the{" "}
              <a href="https://diffhelp.4thdmc.space/" target="_blank" rel="noopener noreferrer" style={{ color: NAVY, fontWeight: 700, textDecoration: "underline" }}>
                Differentiation Helper
              </a>{" "}
              to get specific adaptations for struggling learners, advanced students, and different learning styles.
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
              <button onClick={copy} style={{ flex: 1, padding: "12px 16px", background: NAVY, color: "#fff", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer", letterSpacing: 1, textTransform: "uppercase" }}>
                {copied ? "Copied!" : "Copy"}
              </button>
              <button onClick={reset} style={{ flex: 1, padding: "12px 16px", background: "transparent", color: NAVY, border: `1px solid ${NAVY}`, borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer", textTransform: "uppercase" }}>
                Reset
              </button>
            </div>
          </div>
        )}
      </div>

      <div style={{ textAlign: "center", paddingBottom: 32, color: "rgba(255,255,255,0.18)", fontSize: 10, letterSpacing: 3, textTransform: "uppercase" }}>
        <div>© 2026 <span style={{ color: "rgba(201,168,76,0.55)" }}>4THDMC | EVOLVE LLC</span> · All Rights Reserved</div>
        <div style={{ marginTop: 6, fontSize: 9, letterSpacing: 2, color: "rgba(255,255,255,0.12)" }}>Brandon Russell · The Multiplier · Chattanooga, TN</div>
      </div>
    </div>
  );
}
