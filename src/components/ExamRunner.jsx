import React, { useState, useEffect, useCallback } from "react";
import { db } from "../firebase";
import {
  addDoc, collection, doc, updateDoc, arrayUnion, increment, serverTimestamp, setDoc
} from "firebase/firestore";
import { Clock, ChevronLeft, ChevronRight, CheckCircle2, Award, X } from "lucide-react";

export default function ExamRunner({ exam, user, userProfile, theme, onExit }) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState((exam.duration || 15) * 60);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const questions = exam.questions || [];
  const currentQ = questions[currentIdx];

  const handleSubmit = useCallback(async () => {
    if (submitting || result) return;
    setSubmitting(true);

    let correct = 0, wrong = 0, skipped = 0;
    questions.forEach((q, idx) => {
      const picked = answers[idx];
      if (picked === undefined) skipped++;
      else if (picked === q.correctIndex) correct++;
      else wrong++;
    });

    const markPerQ = Number(exam.marksPerCorrect ?? 1);
    const neg = Number(exam.negativeMarks ?? exam.negativeMark ?? 0);
    const score = Number((correct * markPerQ - wrong * neg).toFixed(2));
    const total = Number((questions.length * markPerQ).toFixed(2));
    const percentage = total > 0 ? Math.max(0, Math.min(100, (score / total) * 100)) : 0;
    const isFirstAttempt = !(userProfile?.attemptedExams || []).includes(exam.id);
    const earnedTokens = isFirstAttempt ? Math.round(((Number(exam.tokenReward) || 0) * percentage) / 100) : 0;

    try {
      await addDoc(collection(db, "results"), {
        uid: user.uid,
        userName: userProfile?.name || user.email,
        examId: exam.id,
        examTitle: exam.title,
        score, total, percentage: Number(percentage.toFixed(1)), correct, wrong, skipped, earnedTokens,
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, "leaderboard", `${exam.id}_${user.uid}`), {
        uid: user.uid,
        userName: userProfile?.name || "Student",
        examId: exam.id,
        examTitle: exam.title,
        score, total,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      if (isFirstAttempt) {
        await updateDoc(doc(db, "users", user.uid), {
          tokens: increment(earnedTokens),
          attemptedExams: arrayUnion(exam.id),
        });
      }
      setResult({ score, total, correct, wrong, skipped, earnedTokens, isFirstAttempt });
    } catch (err) {
      alert("Error saving result: " + err.message);
    } finally {
      setSubmitting(false);
    }
  }, [answers, exam, questions, result, submitting, user, userProfile]);

  useEffect(() => {
    if (result) return;
    if (timeLeft <= 0) { handleSubmit(); return; }
    const timer = setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearInterval(timer);
  }, [timeLeft, result, handleSubmit]);

  const formatTime = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  if (result) {
    return (
      <div className={`min-h-screen p-5 flex items-center justify-center ${theme.bg} ${theme.text}`}>
        <div className={`w-full max-w-md rounded-3xl border p-6 text-center shadow-2xl ${theme.card}`}>
          <div className={`w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br ${theme.gradient} flex items-center justify-center mb-4`}>
            <Award className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-2xl font-bold">Exam Completed!</h2>
          <p className={`text-sm mt-1 ${theme.muted}`}>{exam.title}</p>
          <div className="my-6 grid grid-cols-3 gap-3">
            <div className={`rounded-2xl border p-3 ${theme.surface}`}>
              <div className="text-lg font-bold text-emerald-400">{result.correct}</div>
              <div className={`text-xs ${theme.muted}`}>Correct</div>
            </div>
            <div className={`rounded-2xl border p-3 ${theme.surface}`}>
              <div className="text-lg font-bold text-rose-400">{result.wrong}</div>
              <div className={`text-xs ${theme.muted}`}>Wrong</div>
            </div>
            <div className={`rounded-2xl border p-3 ${theme.surface}`}>
              <div className="text-lg font-bold text-amber-400">{result.skipped}</div>
              <div className={`text-xs ${theme.muted}`}>Skipped</div>
            </div>
          </div>
          <div className={`rounded-2xl border p-4 mb-5 ${theme.accentSoft}`}>
            <div className="text-xs uppercase opacity-80">Final Score</div>
            <div className="text-3xl font-extrabold mt-1">{result.score} / {result.total}</div>
            {result.earnedTokens > 0 && (
              <div className="mt-2 text-xs font-semibold">+{result.earnedTokens} Tokens Earned!</div>
            )}
          </div>
          <button onClick={onExit} className={`w-full rounded-2xl py-3.5 text-sm font-semibold ${theme.accent}`}>
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen flex flex-col ${theme.bg} ${theme.text}`}>
      <div className={`sticky top-0 z-10 border-b px-4 py-3 flex items-center justify-between backdrop-blur-lg ${theme.surface}`}>
        <button onClick={onExit} className="p-2 rounded-xl hover:bg-white/10"><X className="w-5 h-5" /></button>
        <div className="text-center">
          <div className="text-sm font-semibold truncate max-w-[160px]">{exam.title}</div>
          <div className={`text-xs ${theme.muted}`}>Q {currentIdx + 1} of {questions.length}</div>
        </div>
        <div className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold border ${timeLeft < 60 ? "bg-red-500/20 text-red-400 border-red-500/30" : theme.accentSoft}`}>
          <Clock className="w-3.5 h-3.5" /> {formatTime(timeLeft)}
        </div>
      </div>

      <div className="flex-1 p-5 max-w-2xl w-full mx-auto">
        {currentQ && (
          <div className={`rounded-3xl border p-6 shadow-xl ${theme.card}`}>
            <p className="text-base font-medium leading-relaxed mb-6">{currentIdx + 1}. {currentQ.question}</p>
            <div className="space-y-3">
              {currentQ.options.map((opt, oIdx) => {
                const selected = answers[currentIdx] === oIdx;
                return (
                  <button
                    key={oIdx}
                    onClick={() => setAnswers({ ...answers, [currentIdx]: oIdx })}
                    className={`w-full text-left rounded-2xl border px-4 py-3.5 text-sm transition flex items-center justify-between ${
                      selected ? `${theme.accentSoft} ring-2 ring-indigo-500/40 font-medium` : `${theme.surface} hover:opacity-90`
                    }`}
                  >
                    <span><span className="font-bold mr-2">{String.fromCharCode(65 + oIdx)}.</span>{opt}</span>
                    {selected && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-2 justify-center">
          {questions.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentIdx(idx)}
              className={`w-9 h-9 rounded-xl text-xs font-bold border ${
                idx === currentIdx ? theme.accent : answers[idx] !== undefined ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40" : theme.surface
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      </div>

      <div className={`border-t p-4 flex items-center justify-between gap-3 ${theme.surface}`}>
        <button disabled={currentIdx === 0} onClick={() => setCurrentIdx((i) => i - 1)} className={`flex-1 rounded-2xl border py-3 text-sm font-medium flex items-center justify-center gap-1 disabled:opacity-40 ${theme.card}`}>
          <ChevronLeft className="w-4 h-4" /> Prev
        </button>
        {currentIdx < questions.length - 1 ? (
          <button onClick={() => setCurrentIdx((i) => i + 1)} className={`flex-1 rounded-2xl py-3 text-sm font-semibold flex items-center justify-center gap-1 ${theme.accent}`}>
            Next <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button disabled={submitting} onClick={handleSubmit} className="flex-1 rounded-2xl py-3 text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white">
            {submitting ? "Submitting..." : "Submit Exam"}
          </button>
        )}
      </div>
    </div>
  );
}
