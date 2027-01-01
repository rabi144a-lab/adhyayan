import React, { useState, useEffect, useRef } from "react";
import { db } from "../firebase";
import {
  collection, addDoc, doc, setDoc, updateDoc, increment, arrayUnion, serverTimestamp
} from "firebase/firestore";
import { Bookmark, X, Clock } from "lucide-react";

function shuffleArr(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function ExamRunner({ exam, user, userProfile, practiceMode = false, dark = false, onClose }) {
  const [questions] = useState(() => {
    let qs = (exam.questions || []).map((q) => {
      const opts = q.options || [];
      if (exam.shuffleOptions && opts.length > 1) {
        const tagged = opts.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
        const mixed = shuffleArr(tagged);
        return {
          ...q,
          options: mixed.map((m) => m.text),
          correctIndex: mixed.findIndex((m) => m.isCorrect),
        };
      }
      return q;
    });
    if (exam.shuffleQuestions && qs.length > 1) qs = shuffleArr(qs);
    return qs;
  });

  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState({});
  const answersRef = useRef({});
  const [timeLeft, setTimeLeft] = useState((Number(exam.duration) || 15) * 60);
  const [submitting, setSubmitting] = useState(false);
  const [resultSummary, setResultSummary] = useState(null);
  const [savedNotesIdx, setSavedNotesIdx] = useState({});

  const c = {
    bg: dark ? "#0f172a" : "#f8fafc",
    card: dark ? "#1e293b" : "#ffffff",
    border: dark ? "#334155" : "#e2e8f0",
    text: dark ? "#f8fafc" : "#0f172a",
    muted: dark ? "#94a3b8" : "#64748b",
  };

  const pickAnswer = (qIdx, optIdx) => {
    if (practiceMode && answers[qIdx] !== undefined) return;
    setAnswers((p) => {
      const next = { ...p, [qIdx]: optIdx };
      answersRef.current = next;
      return next;
    });
  };

  useEffect(() => {
    if (resultSummary || practiceMode) return;
    const t = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          handleSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [resultSummary, practiceMode]);

  const handleExit = () => {
    if (resultSummary || practiceMode) return onClose();
    if (window.confirm("Are you sure you want to leave the exam? Your progress will be lost.")) {
      onClose();
    }
  };

  const handleBookmark = async (qIdx) => {
    const q = questions[qIdx];
    const qText = q.question || q.text || "";
    const correctAns = q.options?.[q.correctIndex] || "";
    try {
      await updateDoc(doc(db, "users", user.uid), {
        notes: arrayUnion({
          examId: exam.id,
          examTitle: exam.title,
          question: qText,
          correctAnswer: correctAns,
          explanation: q.explanation || "",
        }),
      });
      setSavedNotesIdx((p) => ({ ...p, [qIdx]: true }));
    } catch (e) {
      alert("Could not save note: " + e.message);
    }
  };

  const handleSubmit = async (force = false) => {
    if (submitting || resultSummary) return;
    if (practiceMode) return onClose();
    const currentAnswers = answersRef.current;

    if (!force) {
      const unanswered = questions.length - Object.keys(currentAnswers).length;
      const msg = unanswered > 0
        ? `You still have ${unanswered} unanswered question(s). Submit anyway?`
        : "Submit your exam now?";
      if (!window.confirm(msg)) return;
    }

    setSubmitting(true);

    let correct = 0, wrong = 0, skipped = 0;
    const mistakes = [];

    questions.forEach((q, idx) => {
      const picked = currentAnswers[idx];
      if (picked === undefined) {
        skipped++;
      } else if (picked === q.correctIndex) {
        correct++;
      } else {
        wrong++;
        mistakes.push({
          qNum: idx + 1,
          question: q.question || q.text || "",
          pickedText: q.options?.[picked] || "",
          correctText: q.options?.[q.correctIndex] || "",
          explanation: q.explanation || "",
        });
      }
    });

    const markPerQ = Number(exam.marksPerCorrect ?? 1);
    const neg = Number(exam.negativeMarks ?? exam.negativeMark ?? 0);
    const score = Number((correct * markPerQ - wrong * neg).toFixed(2));
    const total = Number((questions.length * markPerQ).toFixed(2));
    const percentage = total > 0 ? Math.max(0, Math.min(100, (score / total) * 100)) : 0;
    const isFirstAttempt = !(userProfile?.attemptedExams || []).includes(exam.id);
    const earnedTokens = isFirstAttempt ? Math.round(((Number(exam.tokenReward) || 0) * percentage) / 100) : 0;

    // Calculate Daily Streak & Milestone Token Rewards (up to 1 Year)
    const todayStr = new Date().toISOString().slice(0, 10);
    const yestStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const lastDate = userProfile?.lastExamDate || "";
    let nextStreak = userProfile?.streak || 0;
    if (lastDate !== todayStr) {
      nextStreak = lastDate === yestStr ? nextStreak + 1 : 1;
    }
    const milestones = [
      { d: 1, t: 5 }, { d: 7, t: 10 }, { d: 15, t: 20 }, { d: 30, t: 30 },
      ...Array.from({ length: 22 }, (_, i) => ({ d: 45 + i * 15, t: 30 })),
      { d: 365, t: 50 },
    ];
    const claimed = userProfile?.claimedStreaks || [];
    const newlyEarned = milestones.filter((m) => nextStreak >= m.d && !claimed.includes(m.d));
    const streakBonus = newlyEarned.reduce((sum, m) => sum + m.t, 0);
    const nextClaimed = [...claimed, ...newlyEarned.map((m) => m.d)];

    try {
      await addDoc(collection(db, "results"), {
        uid: user.uid,
        userName: userProfile?.name || user.email,
        examId: exam.id,
        examTitle: exam.title,
        score, total, percentage: Number(percentage.toFixed(1)),
        correct, wrong, skipped, earnedTokens, mistakes,
        hiddenFromAdmin: false,
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, "leaderboard", `${exam.id}_${user.uid}`), {
        uid: user.uid,
        userName: userProfile?.name || "Student",
        examId: exam.id,
        examTitle: exam.title,
        score, total,
        updatedAt: serverTimestamp(),
      });

      const totalTokenGain = (isFirstAttempt ? earnedTokens : 0) + streakBonus;
      const userPatch = { streak: nextStreak, lastExamDate: todayStr, claimedStreaks: nextClaimed };
      if (totalTokenGain > 0) userPatch.tokens = increment(totalTokenGain);
      if (isFirstAttempt) userPatch.attemptedExams = arrayUnion(exam.id);
      await updateDoc(doc(db, "users", user.uid), userPatch);

      setResultSummary({ score, total, percentage: percentage.toFixed(1), correct, wrong, skipped, earnedTokens, mistakes });
    } catch (err) {
      alert("Submit error: " + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (resultSummary) {
    return (
      <div style={{ ...s.page, background: c.bg, color: c.text }}>
        <div style={{ ...s.card, background: c.card, borderColor: c.border }}>
          <h2 style={{ margin: 0, color: c.text }}>Exam Completed!</h2>
          <div style={{ fontSize: 28, fontWeight: 800, color: "#22c55e", margin: "12px 0" }}>
            {resultSummary.score} / {resultSummary.total} ({resultSummary.percentage}%)
          </div>
          <div style={{ fontSize: 14, color: c.muted, marginBottom: 10 }}>
            Correct: {resultSummary.correct} • Wrong: {resultSummary.wrong} • Skipped: {resultSummary.skipped}
          </div>
          <div style={{ background: dark ? "#312e81" : "#eef2ff", color: dark ? "#e0e7ff" : "#312e81", padding: 10, borderRadius: 10, fontWeight: 700 }}>
            Tokens Earned: +{resultSummary.earnedTokens} 🪙
          </div>
          <button style={{ ...s.primaryBtn, width: "100%", marginTop: 14 }} onClick={onClose}>
            Back to Dashboard
          </button>
        </div>

        {resultSummary.mistakes.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <h3 style={{ color: "#ef4444", marginBottom: 8 }}>Review Mistakes ({resultSummary.mistakes.length})</h3>
            {resultSummary.mistakes.map((m, i) => (
              <div key={i} style={{ ...s.card, background: c.card, borderColor: c.border, marginBottom: 10 }}>
                <div style={{ fontWeight: 700, color: c.text }}>Q{m.qNum}. {m.question}</div>
                <div style={{ fontSize: 13, color: "#ef4444", marginTop: 4 }}>Your Answer: {m.pickedText}</div>
                <div style={{ fontSize: 13, color: "#22c55e", fontWeight: 600 }}>Correct Answer: {m.correctText}</div>
                {m.explanation && <div style={{ fontSize: 12, color: c.muted, marginTop: 4 }}>Reason: {m.explanation}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const q = questions[current] || {};
  const qText = q.question || q.text || "";
  const mins = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const secs = String(timeLeft % 60).padStart(2, "0");
  const pickedNow = answers[current];

  return (
    <div style={{ ...s.page, background: c.bg, color: c.text }}>
      <div style={s.topBar}>
        <button style={s.iconBtn} onClick={handleExit}><X size={22} color={c.text} /></button>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontWeight: 800, color: c.text }}>
            {exam.title} {practiceMode && <span style={{ fontSize: 11, color: "#10b981" }}>(Practice)</span>}
          </div>
          <div style={{ fontSize: 12, color: c.muted }}>Q {current + 1} of {questions.length}</div>
        </div>
        <div style={{ ...s.timer, background: practiceMode ? "#dcfce7" : "#eef2ff", color: practiceMode ? "#15803d" : "#312e81" }}>
          {practiceMode ? "Practice" : <><Clock size={14} /> {mins}:{secs}</>}
        </div>
      </div>

      <div style={{ ...s.card, background: c.card, borderColor: c.border }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 14 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: c.text }}>{current + 1}. {qText}</div>
          <button
            style={{ ...s.bookmarkBtn, background: savedNotesIdx[current] ? "#dcfce7" : "#eef2ff" }}
            onClick={() => handleBookmark(current)}
            title="Save to Notes"
          >
            <Bookmark size={16} color={savedNotesIdx[current] ? "#15803d" : "#4f46e5"} />
          </button>
        </div>

        {q.imageUrl && (
          <img
            src={q.imageUrl}
            alt="Question visual"
            style={{ width: "100%", maxHeight: 220, objectFit: "contain", borderRadius: 10, border: `1px solid ${c.border}`, marginBottom: 12, background: c.bg }}
          />
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {(q.options || []).map((opt, idx) => {
            const active = pickedNow === idx;
            let bg = c.card, bd = c.border;
            if (practiceMode && pickedNow !== undefined) {
              if (idx === q.correctIndex) { bg = dark ? "#064e3b" : "#dcfce7"; bd = "#22c55e"; }
              else if (active) { bg = dark ? "#7f1d1d" : "#fee2e2"; bd = "#ef4444"; }
            } else if (active) {
              bg = dark ? "#312e81" : "#eef2ff"; bd = "#6366f1";
            }
            return (
              <button
                key={idx}
                style={{ ...s.optBtn, background: bg, borderColor: bd, color: c.text }}
                onClick={() => pickAnswer(current, idx)}
              >
                <strong style={{ color: active ? "#6366f1" : c.muted }}>{["A", "B", "C", "D"][idx]}.</strong> {opt}
              </button>
            );
          })}
        </div>

        {practiceMode && pickedNow !== undefined && (
          <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: dark ? "#0f172a" : "#f1f5f9", fontSize: 13 }}>
            <div style={{ fontWeight: 700, color: pickedNow === q.correctIndex ? "#22c55e" : "#ef4444" }}>
              {pickedNow === q.correctIndex ? "✓ Correct!" : `✗ Correct Answer: ${["A", "B", "C", "D"][q.correctIndex]}. ${q.options?.[q.correctIndex] || ""}`}
            </div>
            {q.explanation && <div style={{ color: c.muted, marginTop: 4 }}>Reason: {q.explanation}</div>}
          </div>
        )}
      </div>

      <div style={s.dots}>
        {questions.map((_, i) => (
          <button
            key={i}
            style={{
              ...s.dot,
              background: i === current ? "#2563eb" : answers[i] !== undefined ? "#dcfce7" : c.card,
              color: i === current ? "#fff" : answers[i] !== undefined ? "#15803d" : c.text,
              borderColor: c.border,
            }}
            onClick={() => setCurrent(i)}
          >
            {i + 1}
          </button>
        ))}
      </div>

      <div style={{ ...s.footer, background: c.card, borderTop: `1px solid ${c.border}` }}>
        <button style={{ ...s.secBtn, background: dark ? "#334155" : "#f1f5f9", color: c.text }} disabled={current === 0} onClick={() => setCurrent((x) => x - 1)}>
          ‹ Prev
        </button>
        {current < questions.length - 1 ? (
          <button style={s.primaryBtn} onClick={() => setCurrent((x) => x + 1)}>
            Next ›
          </button>
        ) : (
          <button style={{ ...s.primaryBtn, background: "#15803d" }} disabled={submitting} onClick={() => handleSubmit(false)}>
            {practiceMode ? "Finish Practice" : submitting ? "Submitting..." : "Submit Exam"}
          </button>
        )}
      </div>
    </div>
  );
}

const s = {
  page: { minHeight: "100vh", padding: 14, maxWidth: 640, margin: "0 auto", paddingBottom: 90 },
  topBar: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  iconBtn: { background: "transparent", border: "none", padding: 6 },
  timer: { display: "flex", alignItems: "center", gap: 4, padding: "6px 10px", borderRadius: 99, fontWeight: 700, fontSize: 13 },
  card: { borderRadius: 16, padding: 16, border: "1px solid", boxShadow: "0 2px 8px rgba(0,0,0,0.04)" },
  bookmarkBtn: { border: "none", borderRadius: 8, padding: 8, flexShrink: 0 },
  optBtn: { textAlign: "left", padding: "12px 14px", borderRadius: 12, border: "1.5px solid", fontSize: 15 },
  dots: { display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: 16 },
  dot: { width: 36, height: 36, borderRadius: 10, border: "1px solid", fontWeight: 700 },
  footer: { position: "fixed", bottom: 0, left: 0, right: 0, padding: "12px 16px", display: "flex", justifyContent: "space-between", gap: 12 },
  primaryBtn: { flex: 1, background: "#2563eb", color: "#fff", border: "none", borderRadius: 12, padding: "12px", fontWeight: 700, fontSize: 15 },
  secBtn: { flex: 1, border: "none", borderRadius: 12, padding: "12px", fontWeight: 700, fontSize: 15 },
};
