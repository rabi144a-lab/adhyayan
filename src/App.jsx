import React, { useState, useEffect } from "react";
import { auth, db } from "./firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection, doc, onSnapshot, query, where, updateDoc, increment, arrayUnion
} from "firebase/firestore";
import { THEMES } from "./themes";
import AuthScreen from "./components/AuthScreen";
import ExamRunner from "./components/ExamRunner";
import AdminPanel from "./components/AdminPanel";
import {
  BookOpen, Trophy, ClipboardList, ShieldCheck, Coins, Lock, Crown, LogOut, Play
} from "lucide-react";

const ADMIN_EMAIL = "rabi144a@gmail.com";

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [settings, setSettings] = useState({ themeId: "indigo", showLeaderboard: true });
  const [exams, setExams] = useState([]);
  const [results, setResults] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [tab, setTab] = useState("exams");
  const [activeExam, setActiveExam] = useState(null);

  const theme = THEMES[settings.themeId] || THEMES.indigo;
  const isAdmin = user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubSettings = onSnapshot(doc(db, "settings", "app"), (snap) => {
      if (snap.exists()) setSettings((prev) => ({ ...prev, ...snap.data() }));
    });
    const unsubProfile = onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (snap.exists()) setProfile(snap.data());
    });
    const unsubExams = onSnapshot(collection(db, "exams"), (snap) => {
      setExams(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    const unsubResults = onSnapshot(
      query(collection(db, "results"), where("uid", "==", user.uid)),
      (snap) => setResults(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const unsubLb = onSnapshot(collection(db, "leaderboard"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.score || 0) - (a.score || 0));
      setLeaderboard(list);
    });

    return () => {
      unsubSettings();
      unsubProfile();
      unsubExams();
      unsubResults();
      unsubLb();
    };
  }, [user]);

  const unlockVipExam = async (exam) => {
    const cost = exam.vipCost || 0;
    if ((profile?.tokens || 0) < cost) {
      return alert(`You need ${cost} tokens to unlock this VIP exam.`);
    }
    if (!window.confirm(`Spend ${cost} tokens to unlock "${exam.title}"?`)) return;
    await updateDoc(doc(db, "users", user.uid), {
      tokens: increment(-cost),
      unlockedVipExams: arrayUnion(exam.id),
    });
  };

  if (!authReady) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${theme.bg} ${theme.text}`}>
        Loading Adhyayan...
      </div>
    );
  }

  if (!user) return <AuthScreen theme={theme} />;

  if (activeExam) {
    return (
      <ExamRunner
        exam={activeExam}
        user={user}
        userProfile={profile}
        theme={theme}
        onExit={() => setActiveExam(null)}
      />
    );
  }

  return (
    <div className={`min-h-screen ${theme.bg} ${theme.text}`}>
      {/* Header */}
      <header className={`sticky top-0 z-10 border-b px-5 py-4 flex items-center justify-between backdrop-blur-xl ${theme.surface}`}>
        <div className="flex items-center gap-2.5">
          <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${theme.gradient} flex items-center justify-center`}>
            <BookOpen className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight">Adhyayan</h1>
            <p className={`text-[11px] ${theme.muted}`}>{profile?.name || user.email}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${theme.accentSoft}`}>
            <Coins className="w-3.5 h-3.5" /> {profile?.tokens ?? 0}
          </div>
          <button onClick={() => signOut(auth)} className="p-2 rounded-xl hover:bg-white/10" title="Sign Out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="p-5 max-w-2xl mx-auto pb-24">
        {tab === "exams" && (
          <div className="space-y-3.5">
            <h2 className="text-lg font-bold mb-2">Available Mock Tests</h2>
            {exams.length === 0 && (
              <div className={`rounded-3xl border p-8 text-center text-sm ${theme.card} ${theme.muted}`}>
                No exams published yet.
              </div>
            )}
            {exams.map((ex) => {
              const unlocked = !ex.isVip || isAdmin || (profile?.unlockedVipExams || []).includes(ex.id);
              return (
                <div key={ex.id} className={`rounded-3xl border p-5 flex items-center justify-between gap-4 shadow-lg ${theme.card}`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{ex.title}</span>
                      {ex.isVip && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 text-amber-400 px-2 py-0.5 text-[10px] font-bold">
                          <Crown className="w-3 h-3" /> VIP
                        </span>
                      )}
                    </div>
                    <div className={`text-xs mt-1 ${theme.muted}`}>
                      {ex.questions?.length || 0} Qs • {ex.duration} mins • +{ex.tokenReward ?? 10} Tokens
                    </div>
                  </div>
                  {unlocked ? (
                    <button
                      onClick={() => setActiveExam(ex)}
                      className={`rounded-2xl px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 shrink-0 ${theme.accent}`}
                    >
                      <Play className="w-3.5 h-3.5" /> Start
                    </button>
                  ) : (
                    <button
                      onClick={() => unlockVipExam(ex)}
                      className="rounded-2xl px-4 py-2.5 text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center gap-1.5 shrink-0"
                    >
                      <Lock className="w-3.5 h-3.5" /> {ex.vipCost}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === "results" && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold mb-2">My Private Results</h2>
            {results.length === 0 && (
              <div className={`rounded-3xl border p-8 text-center text-sm ${theme.card} ${theme.muted}`}>
                You haven't taken any exams yet.
              </div>
            )}
            {results.map((r) => (
              <div key={r.id} className={`rounded-3xl border p-4 flex items-center justify-between ${theme.card}`}>
                <div>
                  <div className="font-semibold text-sm">{r.examTitle}</div>
                  <div className={`text-xs mt-0.5 ${theme.muted}`}>
                    ✓ {r.correct} • ✗ {r.wrong} • Skipped {r.skipped}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-extrabold">{r.score} / {r.total}</div>
                  {r.earnedTokens > 0 && <div className="text-[11px] text-emerald-400">+{r.earnedTokens} tokens</div>}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "leaderboard" && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold mb-2">Leaderboard</h2>
            {!(settings.showLeaderboard ?? true) && !isAdmin ? (
              <div className={`rounded-3xl border p-8 text-center text-sm ${theme.card} ${theme.muted}`}>
                Leaderboard is currently hidden by Admin.
              </div>
            ) : leaderboard.length === 0 ? (
              <div className={`rounded-3xl border p-8 text-center text-sm ${theme.card} ${theme.muted}`}>
                No scores yet.
              </div>
            ) : (
              leaderboard.map((entry, idx) => (
                <div key={entry.id} className={`rounded-2xl border p-4 flex items-center justify-between ${theme.card}`}>
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold ${idx < 3 ? theme.accent : theme.surface}`}>
                      #{idx + 1}
                    </div>
                    <div>
                      <div className="text-sm font-semibold">{entry.userName}</div>
                      <div className={`text-[11px] ${theme.muted}`}>{entry.examTitle}</div>
                    </div>
                  </div>
                  <div className="font-bold text-sm">{entry.score} / {entry.total}</div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "admin" && isAdmin && (
          <AdminPanel exams={exams} settings={settings} theme={theme} />
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className={`fixed bottom-0 inset-x-0 border-t px-4 py-2.5 flex justify-around backdrop-blur-xl ${theme.surface}`}>
        <button onClick={() => setTab("exams")} className={`flex flex-col items-center gap-1 text-[11px] font-medium ${tab === "exams" ? "text-indigo-400" : theme.muted}`}>
          <BookOpen className="w-5 h-5" /> Exams
        </button>
        <button onClick={() => setTab("results")} className={`flex flex-col items-center gap-1 text-[11px] font-medium ${tab === "results" ? "text-indigo-400" : theme.muted}`}>
          <ClipboardList className="w-5 h-5" /> Results
        </button>
        {((settings.showLeaderboard ?? true) || isAdmin) && (
          <button onClick={() => setTab("leaderboard")} className={`flex flex-col items-center gap-1 text-[11px] font-medium ${tab === "leaderboard" ? "text-indigo-400" : theme.muted}`}>
            <Trophy className="w-5 h-5" /> Ranks
          </button>
        )}
        {isAdmin && (
          <button onClick={() => setTab("admin")} className={`flex flex-col items-center gap-1 text-[11px] font-medium ${tab === "admin" ? "text-indigo-400" : theme.muted}`}>
            <ShieldCheck className="w-5 h-5" /> Admin
          </button>
        )}
      </nav>
    </div>
  );
}
