import React, { useState } from "react";
import { db } from "../firebase";
import {
  addDoc, collection, deleteDoc, doc, getDocs, setDoc, serverTimestamp
} from "firebase/firestore";
import { THEMES } from "../themes";
import { Palette, Trash2, Download, Plus, Eye, EyeOff, Crown } from "lucide-react";

export default function AdminPanel({ exams, settings, theme }) {
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState(15);
  const [negativeMark, setNegativeMark] = useState(0.25);
  const [tokenReward, setTokenReward] = useState(10);
  const [isVip, setIsVip] = useState(false);
  const [vipCost, setVipCost] = useState(20);
  const [questions, setQuestions] = useState([]);
  const [qText, setQText] = useState("");
  const [opts, setOpts] = useState(["", "", "", ""]);
  const [correctIdx, setCorrectIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  const changeTheme = async (themeId) => {
    await setDoc(doc(db, "settings", "app"), { themeId }, { merge: true });
  };

  const toggleLeaderboard = async () => {
    await setDoc(
      doc(db, "settings", "app"),
      { showLeaderboard: !(settings.showLeaderboard ?? true) },
      { merge: true }
    );
  };

  const wipeLeaderboard = async () => {
    if (!window.confirm("Delete ALL leaderboard entries?")) return;
    const snap = await getDocs(collection(db, "leaderboard"));
    await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, "leaderboard", d.id))));
    alert("Leaderboard cleared.");
  };

  const addQuestion = () => {
    if (!qText.trim() || opts.some((o) => !o.trim())) {
      return alert("Fill in the question and all 4 options.");
    }
    setQuestions([...questions, { question: qText.trim(), options: opts.map((o) => o.trim()), correctIndex: Number(correctIdx) }]);
    setQText("");
    setOpts(["", "", "", ""]);
    setCorrectIdx(0);
  };

  const createExam = async (e) => {
    e.preventDefault();
    if (!title.trim() || questions.length === 0) return alert("Add a title and at least 1 question.");
    setSaving(true);
    try {
      await addDoc(collection(db, "exams"), {
        title: title.trim(),
        duration: Number(duration),
        negativeMark: Number(negativeMark),
        tokenReward: Number(tokenReward),
        isVip,
        vipCost: isVip ? Number(vipCost) : 0,
        questions,
        createdAt: serverTimestamp(),
      });
      setTitle("");
      setQuestions([]);
      alert("Exam published!");
    } catch (err) {
      alert("Error: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const exportQuestions = (exam) => {
    const blob = new Blob([JSON.stringify(exam.questions, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${exam.title.replace(/\s+/g, "_")}_questions.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteExam = async (id) => {
    if (!window.confirm("Delete this exam permanently?")) return;
    await deleteDoc(doc(db, "exams", id));
  };

  return (
    <div className="space-y-6 pb-24">
      {/* Admin Theme Studio */}
      <div className={`rounded-3xl border p-5 ${theme.card}`}>
        <div className="flex items-center gap-2 mb-3">
          <Palette className="w-5 h-5 text-indigo-400" />
          <h3 className="font-bold">Admin Theme Studio</h3>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {Object.values(THEMES).map((t) => (
            <button
              key={t.id}
              onClick={() => changeTheme(t.id)}
              className={`rounded-2xl border p-3 text-left text-xs font-semibold transition ${
                settings.themeId === t.id ? `${theme.accentSoft} ring-2 ring-indigo-500/40` : theme.surface
              }`}
            >
              <div className={`w-full h-3 rounded-full bg-gradient-to-r ${t.gradient} mb-2`} />
              {t.name}
            </button>
          ))}
        </div>
      </div>

      {/* Leaderboard Controls */}
      <div className={`rounded-3xl border p-5 ${theme.card}`}>
        <h3 className="font-bold mb-3">Leaderboard Controls</h3>
        <div className="flex gap-3">
          <button
            onClick={toggleLeaderboard}
            className={`flex-1 rounded-2xl py-3 px-4 text-xs font-semibold flex items-center justify-center gap-2 border ${theme.surface}`}
          >
            {settings.showLeaderboard ?? true ? <Eye className="w-4 h-4 text-emerald-400" /> : <EyeOff className="w-4 h-4 text-amber-400" />}
            {settings.showLeaderboard ?? true ? "Visible (Tap to Hide)" : "Hidden (Tap to Show)"}
          </button>
          <button
            onClick={wipeLeaderboard}
            className="rounded-2xl py-3 px-4 text-xs font-semibold bg-rose-600/20 text-rose-400 border border-rose-500/30 flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" /> Wipe
          </button>
        </div>
      </div>

      {/* Create New Exam */}
      <form onSubmit={createExam} className={`rounded-3xl border p-5 space-y-4 ${theme.card}`}>
        <h3 className="font-bold">Create New Exam</h3>
        <input
          placeholder="Exam Title (e.g., WBBSE Grammar Mock 1)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={`w-full rounded-2xl border px-4 py-3 text-sm outline-none ${theme.surface}`}
        />
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className={`text-[11px] ${theme.muted}`}>Mins</label>
            <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} className={`w-full rounded-xl border px-3 py-2 text-sm ${theme.surface}`} />
          </div>
          <div>
            <label className={`text-[11px] ${theme.muted}`}>Neg Mark</label>
            <input type="number" step="0.25" value={negativeMark} onChange={(e) => setNegativeMark(e.target.value)} className={`w-full rounded-xl border px-3 py-2 text-sm ${theme.surface}`} />
          </div>
          <div>
            <label className={`text-[11px] ${theme.muted}`}>Reward</label>
            <input type="number" value={tokenReward} onChange={(e) => setTokenReward(e.target.value)} className={`w-full rounded-xl border px-3 py-2 text-sm ${theme.surface}`} />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={isVip} onChange={(e) => setIsVip(e.target.checked)} />
            <Crown className="w-4 h-4 text-amber-400" /> VIP Exam
          </label>
          {isVip && (
            <input
              type="number"
              placeholder="Token Cost"
              value={vipCost}
              onChange={(e) => setVipCost(e.target.value)}
              className={`w-28 rounded-xl border px-3 py-1.5 text-xs ${theme.surface}`}
            />
          )}
        </div>

        {/* Question Builder */}
        <div className={`rounded-2xl border p-4 space-y-2.5 ${theme.surface}`}>
          <div className="text-xs font-semibold">Add Question ({questions.length} added)</div>
          <input
            placeholder="Question text..."
            value={qText}
            onChange={(e) => setQText(e.target.value)}
            className={`w-full rounded-xl border px-3 py-2 text-xs ${theme.card}`}
          />
          {opts.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="radio"
                name="correct"
                checked={correctIdx === idx}
                onChange={() => setCorrectIdx(idx)}
              />
              <input
                placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                value={opt}
                onChange={(e) => {
                  const next = [...opts];
                  next[idx] = e.target.value;
                  setOpts(next);
                }}
                className={`flex-1 rounded-xl border px-3 py-2 text-xs ${theme.card}`}
              />
            </div>
          ))}
          <button type="button" onClick={addQuestion} className={`w-full rounded-xl py-2 text-xs font-semibold flex items-center justify-center gap-1 ${theme.accentSoft} border`}>
            <Plus className="w-4 h-4" /> Add Question to Exam
          </button>
        </div>

        <button type="submit" disabled={saving} className={`w-full rounded-2xl py-3.5 text-sm font-semibold ${theme.accent}`}>
          {saving ? "Publishing..." : `Publish Exam (${questions.length} Qs)`}
        </button>
      </form>

      {/* Existing Exams */}
      <div className={`rounded-3xl border p-5 space-y-3 ${theme.card}`}>
        <h3 className="font-bold">Manage Exams ({exams.length})</h3>
        {exams.map((ex) => (
          <div key={ex.id} className={`rounded-2xl border p-3.5 flex items-center justify-between ${theme.surface}`}>
            <div>
              <div className="text-sm font-semibold">{ex.title}</div>
              <div className={`text-xs ${theme.muted}`}>{ex.questions?.length || 0} Qs • {ex.duration}m</div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => exportQuestions(ex)} className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400" title="Export JSON">
                <Download className="w-4 h-4" />
              </button>
              <button onClick={() => deleteExam(ex.id)} className="p-2 rounded-xl bg-rose-500/15 text-rose-400" title="Delete">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
