import React, { useState, useEffect } from "react";
import { auth, db } from "./firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection, doc, onSnapshot, query, where, updateDoc, setDoc, increment, arrayUnion, addDoc, deleteDoc, serverTimestamp
} from "firebase/firestore";
import { THEMES } from "./themes";
import AuthScreen from "./components/AuthScreen";
import ExamRunner from "./components/ExamRunner";
import AdminPanel from "./components/AdminPanel";
import {
  BookOpen, Trophy, Bell, User, ShieldCheck, Coins, Lock, Crown, LogOut, Play, Share2, Trash2, Plus, KeyRound, Clock, Headphones, Phone, Mail, Edit3, Check, Sun, Moon, RotateCcw, Flame
} from "lucide-react";

const ADMIN_EMAIL = "adhyayan631@gmail.com";
const APP_VERSION = "1.1.0";

const EXTRA_ICONS = ["🏅", "🌟", "💎", "🛡️", "🚀"];
const STREAK_BADGES = [
  { days: 1, label: "1 Day", reward: 5, icon: "🌱" },
  { days: 7, label: "7 Days", reward: 10, icon: "🔥" },
  { days: 15, label: "15 Days", reward: 20, icon: "⚡" },
  { days: 30, label: "30 Days", reward: 30, icon: "👑" },
  ...Array.from({ length: 22 }, (_, i) => ({
    days: 45 + i * 15,
    label: `${45 + i * 15} Days`,
    reward: 30,
    icon: EXTRA_ICONS[i % EXTRA_ICONS.length],
  })),
  { days: 365, label: "1 Year", reward: 50, icon: "🏆" },
];

export default function App() {
  const [dark, setDark] = useState(() => localStorage.getItem("adhyayan_dark") === "1");
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [settings, setSettings] = useState({
    themeId: "indigo",
    supportPhone: "",
    supportEmail: ADMIN_EMAIL,
    supportNote: "Need help with exams or tokens? Contact us.",
  });
  const [lbSettings, setLbSettings] = useState({ visible: true, activeExamId: "all", publishAt: "", removeAt: "" });
  const [exams, setExams] = useState([]);
  const [results, setResults] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [notices, setNotices] = useState([]);

  const [tab, setTab] = useState("exams");
  const [activeExam, setActiveExam] = useState(null);
  const [practiceMode, setPracticeMode] = useState(false);
  const [examFilter, setExamFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("All");
  const [joinCode, setJoinCode] = useState("");
  const [profileTab, setProfileTab] = useState("history");

  const [detailsForm, setDetailsForm] = useState({ name: "", phone: "", address: "", favouriteSubject: "" });
  const [savingDetails, setSavingDetails] = useState(false);

  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [postingNotice, setPostingNotice] = useState(false);
  const [editingCare, setEditingCare] = useState(false);
  const [careForm, setCareForm] = useState({ supportPhone: "", supportEmail: ADMIN_EMAIL, supportNote: "" });

  const theme = THEMES[settings.themeId] || THEMES.indigo;
  const isAdmin = user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const toggleDark = () => {
    setDark((prev) => {
      const next = !prev;
      localStorage.setItem("adhyayan_dark", next ? "1" : "0");
      return next;
    });
  };

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubs = [];

    unsubs.push(onSnapshot(doc(db, "settings", "app"), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setSettings((prev) => ({ ...prev, ...d }));
        setCareForm({
          supportPhone: d.supportPhone || "",
          supportEmail: d.supportEmail || ADMIN_EMAIL,
          supportNote: d.supportNote || "Need help with exams or tokens? Contact us.",
        });
      }
    }, () => {}));

    unsubs.push(onSnapshot(doc(db, "settings", "leaderboard"), (snap) => {
      if (snap.exists()) setLbSettings((prev) => ({ ...prev, ...snap.data() }));
    }, () => {}));

    unsubs.push(onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setProfile(d);
        setDetailsForm({
          name: d.name || "",
          phone: d.phone || "",
          address: d.address || "",
          favouriteSubject: d.favouriteSubject || "",
        });
      }
    }, () => {}));

    unsubs.push(onSnapshot(collection(db, "exams"), (snap) => {
      setExams(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => {}));

    unsubs.push(onSnapshot(query(collection(db, "results"), where("uid", "==", user.uid)), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setResults(list);
    }, () => {}));

    unsubs.push(onSnapshot(collection(db, "leaderboard"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
      setLeaderboard(list);
    }, () => {}));

    unsubs.push(onSnapshot(collection(db, "notices"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setNotices(list);
    }, () => {}));

    return () => unsubs.forEach((u) => u && u());
  }, [user]);

  const c = {
    bg: dark ? "#0f172a" : "#f8fafc",
    card: dark ? "#1e293b" : "#ffffff",
    border: dark ? "#334155" : "#e2e8f0",
    text: dark ? "#f8fafc" : "#0f172a",
    title: dark ? "#e0e7ff" : "#1e1b4b",
    muted: dark ? "#94a3b8" : "#64748b",
    inputBg: dark ? "#0f172a" : "#ffffff",
    pillBg: dark ? "#1e293b" : "#eef2ff",
    pillText: dark ? "#c7d2fe" : "#312e81",
  };

  if (!authReady) return <div style={{ padding: 40, textAlign: "center", color: "#4f46e5" }}>Loading Adhyayan...</div>;
  if (!user) return <AuthScreen theme={theme} />;

  if (activeExam) {
    return (
      <ExamRunner
        exam={activeExam}
        user={user}
        userProfile={profile}
        practiceMode={practiceMode}
        dark={dark}
        onClose={() => { setActiveExam(null); setPracticeMode(false); }}
      />
    );
  }

  const attemptedIds = profile?.attemptedExams || [];
  const unlockedIds = profile?.unlockedExams || [];
  const myNotes = profile?.notes || [];
  const tokens = profile?.tokens ?? 0;
  const streak = profile?.streak ?? 0;
  const totalsByUid = leaderboard.reduce((acc, item) => {
    acc[item.uid] = (acc[item.uid] || 0) + (Number(item.score) || 0);
    return acc;
  }, {});
  const rankedUids = Object.entries(totalsByUid).sort((x, y) => y[1] - x[1]).map(([uid]) => uid);
  const myRank = rankedUids.indexOf(user.uid) >= 0 ? rankedUids.indexOf(user.uid) + 1 : null;

  // Student Question Stats for Bar Graphic
  const totalCorrect = results.reduce((sum, r) => sum + (Number(r.correct) || 0), 0);
  const totalWrong = results.reduce((sum, r) => sum + (Number(r.wrong) || 0), 0);
  const totalSkipped = results.reduce((sum, r) => sum + (Number(r.skipped) || 0), 0);
  const totalAnswered = totalCorrect + totalWrong + totalSkipped;
  const correctPct = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  const wrongPct = totalAnswered > 0 ? Math.round((totalWrong / totalAnswered) * 100) : 0;
  const skippedPct = totalAnswered > 0 ? Math.max(0, 100 - correctPct - wrongPct) : 0;

  const getExamStatus = (ex) => {
    const attemptsUsed = Math.max(
      results.filter((r) => r.examId === ex.id).length,
      attemptedIds.includes(ex.id) ? 1 : 0
    );
    const maxAtt = Number(ex.maxAttempts) || 0;
    const limitReached = !isAdmin && maxAtt > 0 && attemptsUsed >= maxAtt;

    const now = Date.now();
    const startMs = ex.startTime ? new Date(ex.startTime).getTime() : 0;
    const endMs = ex.endTime ? new Date(ex.endTime).getTime() : 0;
    const isUpcoming = !isAdmin && startMs > 0 && now < startMs;
    const isEnded = !isAdmin && endMs > 0 && now > endMs;

    return { attemptsUsed, maxAtt, limitReached, isUpcoming, isEnded, startMs, endMs };
  };

  const handleUnlockAndStart = async (exam, isPractice = false) => {
    if (isPractice) {
      setPracticeMode(true);
      setActiveExam(exam);
      return;
    }
    const { limitReached, isUpcoming, isEnded, startMs, maxAtt } = getExamStatus(exam);
    if (isUpcoming) return alert(`This exam starts at ${new Date(startMs).toLocaleString()}.`);
    if (isEnded) return alert("This exam has ended.");
    if (limitReached) return alert(`Attempt limit reached (${maxAtt}/${maxAtt}). Use Practice Mode instead!`);

    if (exam.isVip && !isAdmin && !unlockedIds.includes(exam.id)) {
      const cost = Number(exam.vipCost) || 0;
      if (tokens < cost) return alert(`You need ${cost} tokens to unlock this VIP exam. You have ${tokens}.`);
      if (!window.confirm(`Unlock "${exam.title}" for ${cost} tokens?`)) return;
      await updateDoc(doc(db, "users", user.uid), {
        tokens: increment(-cost),
        unlockedExams: arrayUnion(exam.id),
      });
    }
    setPracticeMode(false);
    setActiveExam(exam);
  };

  const handleSaveDetails = async () => {
    if (!detailsForm.name.trim()) return alert("Please enter your name.");
    const cleanPhone = detailsForm.phone.replace(/\D/g, "");
    if (cleanPhone.length !== 10) return alert("Please enter a valid 10-digit phone number.");
    setSavingDetails(true);
    try {
      await setDoc(doc(db, "users", user.uid), {
        name: detailsForm.name.trim(),
        phone: cleanPhone,
        address: detailsForm.address.trim(),
        favouriteSubject: detailsForm.favouriteSubject.trim(),
        email: user.email,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      alert("Profile details saved!");
    } catch (e) {
      alert("Error saving details: " + e.message);
    } finally {
      setSavingDetails(false);
    }
  };

  const handleSaveCare = async () => {
    try {
      await setDoc(doc(db, "settings", "app"), {
        supportPhone: careForm.supportPhone.trim(),
        supportEmail: careForm.supportEmail.trim(),
        supportNote: careForm.supportNote.trim(),
      }, { merge: true });
      setEditingCare(false);
      alert("Customer care updated!");
    } catch (e) {
      alert("Error: " + e.message);
    }
  };

  const handleDeleteNote = async (idxToRemove) => {
    if (!window.confirm("Remove this question from your saved notes?")) return;
    const nextNotes = myNotes.filter((_, i) => i !== idxToRemove);
    await updateDoc(doc(db, "users", user.uid), { notes: nextNotes });
  };

    const handleShareApp = async () => {
    const link = settings.apkDownloadUrl || "https://github.com/rabi144a-lab/adhyayan/releases/latest/download/Adhyayan.apk";
    const text = "Download the Adhyayan Mock Test App here:\n" + link;
    if (navigator.share) {
      try { await navigator.share({ title: "Adhyayan App", text, url: link }); return; } catch {}
    }
    try {
      await navigator.clipboard.writeText(text);
      alert("App download link copied! Paste it on WhatsApp.");
    } catch {
      alert("Download Link: " + link);
    }
  };

  const handleShareExam = async (exam) => {
    const code = exam.code || exam.id.slice(0, 6).toUpperCase();
    const text = `Take the "${exam.title}" exam on Adhyayan!\nExam Code: ${code}\nOpen Adhyayan → Exam → Enter Code: ${code}`;
    if (navigator.share) {
      try { await navigator.share({ title: exam.title, text }); return; } catch {}
    }
    try {
      await navigator.clipboard.writeText(text);
      alert(`Share text copied!\nCode: ${code}`);
    } catch {
      alert(`Exam Code: ${code}`);
    }
  };

  const handleJoinByCode = () => {
    const cCode = joinCode.trim().toUpperCase();
    if (!cCode) return;
    const found = exams.find(
      (e) => (e.code && e.code.toUpperCase() === cCode) || e.id.slice(0, 6).toUpperCase() === cCode
    );
    if (!found) return alert("No exam found with that code.");
    setJoinCode("");
    handleUnlockAndStart(found, false);
  };

  const handlePostNotice = async () => {
    if (!noticeTitle.trim() || !noticeBody.trim()) return alert("Enter both title and message.");
    setPostingNotice(true);
    try {
      await addDoc(collection(db, "notices"), {
        title: noticeTitle.trim(),
        body: noticeBody.trim(),
        author: profile?.name || "Admin",
        createdAt: serverTimestamp(),
      });
      setNoticeTitle("");
      setNoticeBody("");
    } catch (e) {
      alert("Error: " + e.message);
    } finally {
      setPostingNotice(false);
    }
  };

  const handleDeleteNotice = async (id) => {
    if (!window.confirm("Delete this notice?")) return;
    await deleteDoc(doc(db, "notices", id));
  };

  const subjects = ["All", ...Array.from(new Set(exams.map((e) => (e.subject || "General").trim()).filter(Boolean)))];

  const filteredExams = exams.filter((ex) => {
    const sub = (ex.subject || "General").trim();
    if (subjectFilter !== "All" && sub !== subjectFilter) return false;
    if (examFilter === "normal") return !ex.isVip;
    if (examFilter === "vip") return Boolean(ex.isVip);
    if (examFilter === "completed") return attemptedIds.includes(ex.id);
    return true;
  });

  const nowMs = Date.now();
  const publishMs = lbSettings.publishAt ? new Date(lbSettings.publishAt).getTime() : 0;
  const removeMs = lbSettings.removeAt ? new Date(lbSettings.removeAt).getTime() : 0;
  const lbAllowed = lbSettings.visible !== false && (!publishMs || nowMs >= publishMs) && (!removeMs || nowMs <= removeMs);
  const visibleLeaderboard = leaderboard.filter(
    (item) => lbSettings.activeExamId === "all" || !lbSettings.activeExamId || item.examId === lbSettings.activeExamId
  );

  return (
    <div style={{ ...st.shell, background: c.bg, color: c.text }}>
      <header style={{ ...st.topBar, background: c.card, borderBottom: `1px solid ${c.border}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={st.logoBox}><BookOpen size={20} color="#fff" /></div>
          <div>
            <div style={{ ...st.brand, color: c.text }}>Adhyayan</div>
            <div style={{ ...st.subBrand, color: c.muted }}>{profile?.name || user.email}</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ ...st.tokenPill, background: c.pillBg, color: c.pillText }}>
            <Coins size={14} color="#6366f1" /> {tokens}
          </div>
          <button style={{ ...st.iconBtn, background: c.pillBg, borderRadius: 99 }} onClick={handleShareApp} title="Share App">
            <Share2 size={16} color="#4f46e5" />
          </button>
          <button style={{ ...st.iconBtn, background: c.pillBg, borderRadius: 99 }} onClick={toggleDark} title="Toggle Dark Mode">
            {dark ? <Sun size={17} color="#fbbf24" /> : <Moon size={17} color="#4f46e5" />}
          </button>
          <button style={st.iconBtn} onClick={() => signOut(auth)} title="Sign Out">
            <LogOut size={17} color={c.muted} />
          </button>
        </div>
      </header>

      <main style={st.main}>
        {settings.latestVersion && settings.latestVersion !== APP_VERSION && settings.apkDownloadUrl && (
          <div style={{ background: "linear-gradient(135deg,#059669,#10b981)", color: "#fff", borderRadius: 12, padding: "12px 14px", marginBottom: 12, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 14 }}>Update Available (v{settings.latestVersion})</div>
              <div style={{ fontSize: 11, opacity: 0.9 }}>New features & fixes are ready!</div>
            </div>
            <a href={settings.apkDownloadUrl} target="_blank" rel="noopener noreferrer" style={{ background: "#fff", color: "#047857", padding: "8px 12px", borderRadius: 8, fontWeight: 800, fontSize: 12, textDecoration: "none", whiteSpace: "nowrap" }}>
              Update Now
            </a>
          </div>
        )}
        {/* TAB 1: ADMIN OR MY PROFILE */}
        {tab === "home" && (
          isAdmin ? (
            <AdminPanel onSignOut={() => signOut(auth)} dark={dark} />
          ) : (
            <div style={st.col}>
              <div style={st.heroCard}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontSize: 12, opacity: 0.85, letterSpacing: 0.5, textTransform: "uppercase" }}>Student Profile</div>
                    <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>{profile?.name || "Student"}</div>
                    <div style={{ fontSize: 12, opacity: 0.85 }}>{user.email}</div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
                    {myRank && <span style={{ ...st.favBadge, background: "#fef3c7", color: "#92400e" }}>🏆 Rank #{myRank}</span>}
                    <span style={st.favBadge}><Flame size={12} style={{ display: "inline", verticalAlign: "-2px" }} /> {streak}d Streak</span>
                  </div>
                </div>
                <div style={st.statRow}>
                  <div style={st.statBox}><div style={st.statNum}>{tokens}</div><div style={st.statLbl}>Tokens</div></div>
                  <div style={st.statBox}><div style={st.statNum}>{results.length}</div><div style={st.statLbl}>Attended</div></div>
                  <div style={st.statBox}><div style={st.statNum}>{myNotes.length}</div><div style={st.statLbl}>Notes</div></div>
                </div>
              </div>

              {/* STREAK BADGES */}
              <div style={{ ...st.card, background: c.card, borderColor: c.border }}>
                <div style={{ fontWeight: 800, fontSize: 14, color: c.title, marginBottom: 8 }}>Streak Badges ({streak} {streak === 1 ? "Day" : "Days"})</div>
                <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
                  {STREAK_BADGES.map((b) => {
                    const unlocked = streak >= b.days;
                    return (
                      <div
                        key={b.days}
                        style={{
                          textAlign: "center",
                          minWidth: 74,
                          flexShrink: 0,
                          padding: "8px 6px",
                          borderRadius: 10,
                          border: `1px solid ${unlocked ? "#f59e0b" : c.border}`, background: unlocked ? (dark ? "#451a03" : "#fef3c7") : (dark ? "#0f172a" : "#f8fafc"), opacity: unlocked ? 1 : 0.55, }} > <div style={{ fontSize: 20 }}>{b.icon}</div> <div style={{ fontSize: 11, fontWeight: 700, color: unlocked ? (dark ? "#fde68a" : "#92400e") : c.muted, marginTop: 2 }}>{b.label}</div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: unlocked ? "#15803d" : c.muted }}>+{b.reward}🪙</div> </div> ); })} </div> </div>  {/* PERFORMANCE BAR GRAPHIC */} <div style={{ ...st.card, background: c.card, borderColor: c.border }}> <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}> <span style={{ fontWeight: 800, fontSize: 14, color: c.title }}>Question Accuracy</span> <span style={{ fontSize: 12, fontWeight: 700, color: "#15803d" }}>{totalAnswered} Qs Solved</span> </div> <div style={{ height: 14, borderRadius: 99, overflow: "hidden", display: "flex", background: dark ? "#0f172a" : "#e2e8f0" }}> {correctPct > 0 && <div style={{ width: `${correctPct}%`, background: "#22c55e" }} />}
                  {wrongPct > 0 && <div style={{ width: `${wrongPct}\%`, background: "#ef4444" }} />} {skippedPct > 0 && <div style={{ width: `${skippedPct}%`, background: "#94a3b8" }} />}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 8, color: c.muted }}>
                  <span style={{ color: "#22c55e", fontWeight: 700 }}>● Correct: {totalCorrect} ({correctPct}%)</span>
                  <span style={{ color: "#ef4444", fontWeight: 700 }}>● Wrong: {totalWrong} ({wrongPct}%)</span>
                  <span>● Skip: {totalSkipped}</span>
                </div>
              </div>

              <div style={st.segRow3}>
                <button style={{ ...st.segBtn, background: profileTab === "history" ? "#4f46e5" : c.card, color: profileTab === "history" ? "#fff" : c.muted, borderColor: c.border }} onClick={() => setProfileTab("history")}>
                  Scores ({results.length})
                </button>
                <button style={{ ...st.segBtn, background: profileTab === "practice" ? "#059669" : c.card, color: profileTab === "practice" ? "#fff" : c.muted, borderColor: c.border }} onClick={() => setProfileTab("practice")}>
                  Practice
                </button>
                <button style={{ ...st.segBtn, background: profileTab === "notes" ? "#4f46e5" : c.card, color: profileTab === "notes" ? "#fff" : c.muted, borderColor: c.border }} onClick={() => setProfileTab("notes")}>
                  Notes ({myNotes.length})
                </button>
                <button style={{ ...st.segBtn, background: profileTab === "details" ? "#4f46e5" : c.card, color: profileTab === "details" ? "#fff" : c.muted, borderColor: c.border }} onClick={() => setProfileTab("details")}>
                  Details
                </button>
              </div>

              {profileTab === "history" && (
                <div style={st.col}>
                  {results.length === 0 && <div style={{ ...st.empty, background: c.card, borderColor: c.border, color: c.muted }}>You haven't attended any exam yet.</div>}
                  {results.map((r) => (
                    <div key={r.id} style={{ ...st.card, background: c.card, borderColor: c.border }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ color: c.title }}>{r.examTitle}</strong>
                        <span style={st.scoreBadge}>{r.score} / {r.total}</span>
                      </div>
                      <div style={{ fontSize: 12, color: c.muted, marginTop: 6 }}>
                        Correct: {r.correct} • Wrong: {r.wrong} • Tokens Earned: +{r.earnedTokens ?? 0}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {profileTab === "notes" && (
                <div style={st.col}>
                  {myNotes.length === 0 && (
                    <div style={{ ...st.empty, background: c.card, borderColor: c.border, color: c.muted }}>No saved notes yet. Tap the bookmark icon during an exam to save questions here!</div>
                  )}
                  {myNotes.map((n, idx) => (
                    <div key={idx} style={{ ...st.card, background: c.card, borderColor: c.border }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "#6366f1", marginBottom: 4 }}>{n.examTitle}</div>
                        <button style={st.delIconBtn} onClick={() => handleDeleteNote(idx)} title="Delete Note">
                          <Trash2 size={14} color="#b91c1c" />
                        </button>
                      </div>
                      <div style={{ fontWeight: 700, color: c.text, marginBottom: 6 }}>{n.question}</div>
                      <div style={{ fontSize: 13, color: "#22c55e", fontWeight: 600 }}>Answer: {n.correctAnswer}</div>
                      {n.explanation && <div style={{ fontSize: 12, color: c.muted, marginTop: 4 }}>Reason: {n.explanation}</div>}
                    </div>
                  ))}
                </div>
              )}

              {profileTab === "details" && (
                <div style={{ ...st.card, background: c.card, borderColor: c.border }}>
                  <div style={{ fontWeight: 800, color: c.title, fontSize: 16, marginBottom: 12 }}>Personal Details</div>
                  <label style={{ ...st.fieldLabel, color: c.muted }}>Full Name</label>
                  <input
                    style={{ ...st.input, background: c.inputBg, color: c.text, borderColor: c.border }}
                    placeholder="Enter your full name"
                    value={detailsForm.name}
                    onChange={(e) => setDetailsForm({ ...detailsForm, name: e.target.value })}
                  />
                  <label style={{ ...st.fieldLabel, color: c.muted }}>Phone Number (10 Digits)</label>
                  <input
                    type="tel"
                    maxLength={10}
                    style={{ ...st.input, background: c.inputBg, color: c.text, borderColor: c.border }}
                    placeholder="10-digit mobile number"
                    value={detailsForm.phone}
                    onChange={(e) => setDetailsForm({ ...detailsForm, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })}
                  />
                  <label style={{ ...st.fieldLabel, color: c.muted }}>Address</label>
                  <textarea
                    rows={2}
                    style={{ ...st.input, background: c.inputBg, color: c.text, borderColor: c.border }}
                    placeholder="Village / Town, District"
                    value={detailsForm.address}
                    onChange={(e) => setDetailsForm({ ...detailsForm, address: e.target.value })}
                  />
                  <label style={{ ...st.fieldLabel, color: c.muted }}>Favourite Subject</label>
                  <input
                    style={{ ...st.input, background: c.inputBg, color: c.text, borderColor: c.border }}
                    placeholder="e.g., English, History, Science"
                    value={detailsForm.favouriteSubject}
                    onChange={(e) => setDetailsForm({ ...detailsForm, favouriteSubject: e.target.value })}
                  />
                  <button style={{ ...st.postBtn, background: "#4f46e5", marginTop: 6 }} disabled={savingDetails} onClick={handleSaveDetails}>
                    <Check size={16} /> {savingDetails ? "Saving..." : "Save Details"}
                  </button>
                </div>
              )}
            </div>
          )
        )}

        {/* TAB 2: EXAM */}
        {tab === "exams" && (
          <div style={st.col}>
            <div style={st.heroCard}>
              <div style={{ fontSize: 13, opacity: 0.9 }}>Welcome back,</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{profile?.name || "Student"}</div>
              <div style={{ display: "flex", gap: 14, marginTop: 10, fontSize: 13, flexWrap: "wrap" }}>
                <span>🪙 <b>{tokens}</b> Tokens</span>
                <span>🔥 <b>{streak}d</b> Streak</span>
                <span>📝 <b>{results.length}</b> Taken</span>
              </div>
            </div>

            <div style={{ ...st.codeBar, background: c.card, borderColor: c.border }}>
              <KeyRound size={18} color="#6366f1" />
              <input
                style={{ ...st.codeInput, background: "transparent", color: c.text }}
                placeholder="Enter Exam Code to join..."
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
              />
              <button style={st.codeBtn} onClick={handleJoinByCode}>Join</button>
            </div>

            <div style={st.filterRow}>
              {[
                { id: "all", label: "All" },
                { id: "normal", label: "Normal" },
                { id: "vip", label: "VIP 👑" },
                { id: "completed", label: "Done ✓" },
              ].map((f) => (
                <button
                  key={f.id}
                  style={{ ...st.filterPill, background: examFilter === f.id ? "#4f46e5" : c.card, color: examFilter === f.id ? "#fff" : c.muted, borderColor: c.border }}
                  onClick={() => setExamFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {subjects.length > 2 && (
              <div style={st.filterRow}>
                {subjects.map((sub) => (
                  <button
                    key={sub}
                    style={{ ...st.subPill, background: subjectFilter === sub ? c.pillBg : c.card, color: subjectFilter === sub ? c.pillText : c.muted, borderColor: c.border }}
                    onClick={() => setSubjectFilter(sub)}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}

            {filteredExams.length === 0 && <div style={{ ...st.empty, background: c.card, borderColor: c.border, color: c.muted }}>No exams in this category.</div>}

            {filteredExams.map((ex) => {
              const isUnlocked = !ex.isVip || isAdmin || unlockedIds.includes(ex.id);
              const { attemptsUsed, maxAtt, limitReached, isUpcoming, isEnded, startMs, endMs } = getExamStatus(ex);
              const code = ex.code || ex.id.slice(0, 6).toUpperCase();
              const disabled = limitReached || isUpcoming || isEnded;

              return (
                <div
                  key={ex.id}
                  style={{ ...st.examCard, background: c.card, borderColor: c.border, borderLeft: `4px solid ${ex.isVip ? "#f59e0b" : "#4f46e5"}` }} > <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}> <div> <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}> <strong style={{ fontSize: 16, color: c.text }}>{ex.title}</strong> {ex.isVip && <Crown size={15} color="#f59e0b" />} <span style={{ ...st.subjectTag, background: c.pillBg, color: c.pillText }}>{ex.subject || "General"}</span> {attemptsUsed > 0 && ( <span style={st.doneTag}> {maxAtt > 0 ? `${attemptsUsed}/${maxAtt}` : "Done"} </span> )} </div> <div style={{ fontSize: 12, color: c.muted, marginTop: 4 }}> {ex.questionCount || ex.questions?.length || 0} Qs • {ex.duration} min • Up to +{ex.tokenReward ?? 0} 🪙 </div> <div style={{ fontSize: 11, color: "#6366f1", marginTop: 3, fontWeight: 600 }}> Code: {code} </div> {(startMs > 0 || endMs > 0) && ( <div style={{ fontSize: 11, color: isEnded ? "#ef4444" : c.muted, marginTop: 3, display: "flex", alignItems: "center", gap: 4 }}> <Clock size={12} /> {isUpcoming ? `Starts: ${new Date(startMs).toLocaleString()}`
                            : isEnded
                            ? `Ended: ${new Date(endMs).toLocaleString()}` : endMs > 0 ? `Closes: ${new Date(endMs).toLocaleString()}`
                            : `Started: ${new Date(startMs).toLocaleString()}`} </div> )} </div> <button style={{ ...st.shareBtn, background: c.pillBg }} onClick={() => handleShareExam(ex)} title="Share Exam"> <Share2 size={16} color="#6366f1" /> </button> </div>  <div style={{ display: "flex", gap: 8 }}> <button disabled={disabled} style={{ ...st.startBtn, flex: 1, background: disabled ? "#64748b" : isUnlocked ? "#2563eb" : "#d97706", cursor: disabled ? "not-allowed" : "pointer", }} onClick={() => handleUnlockAndStart(ex, false)} > {isUpcoming ? ( "Upcoming" ) : isEnded ? ( "Closed" ) : limitReached ? ( `Completed (${attemptsUsed}/${maxAtt})` ) : isUnlocked ? ( <><Play size={15} /> Start Exam</> ) : ( <><Lock size={15} /> Unlock ({ex.vipCost || 0}🪙)</> )} </button>  {attemptsUsed > 0 && ( <button style={{ ...st.startBtn, background: "#059669", padding: "11px 14px" }} onClick={() => handleUnlockAndStart(ex, true)} > <RotateCcw size={15} /> Practice </button> )} </div> </div> ); })} </div> )}  {/* TAB 3: LEADERBOARD */} {tab === "leaderboard" && ( <div style={st.col}> <h2 style={{ ...st.secTitle, color: c.title }}>Leaderboard</h2> {!lbAllowed && !isAdmin ? ( <div style={{ ...st.empty, background: c.card, borderColor: c.border, color: c.muted }}> Leaderboard is currently hidden by the teacher. {lbSettings.publishAt ? ` Opens: ${new Date(lbSettings.publishAt).toLocaleString()}.` : ""}
              </div>
            ) : (
              <>
                {lbSettings.activeExamId && lbSettings.activeExamId !== "all" && (
                  <div style={{ fontSize: 12, color: "#6366f1", fontWeight: 700 }}>
                    Showing: {exams.find((e) => e.id === lbSettings.activeExamId)?.title || "Selected Exam"}
                  </div>
                )}
                {visibleLeaderboard.length === 0 && <div style={{ ...st.empty, background: c.card, borderColor: c.border, color: c.muted }}>No scores on the leaderboard yet.</div>}
                {visibleLeaderboard.map((lb, i) => (
                  <div key={lb.id} style={{ ...st.card, background: c.card, borderColor: c.border, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ ...st.rankCircle, background: i === 0 ? "#fef3c7" : c.pillBg, color: i === 0 ? "#b45309" : c.pillText }}>
                        #{i + 1}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, color: c.text }}>{lb.userName || "Student"}</div>
                        <div style={{ fontSize: 12, color: c.muted }}>{lb.examTitle}</div>
                      </div>
                    </div>
                    <strong style={{ color: "#22c55e", fontSize: 16 }}>{lb.score}</strong>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {/* TAB 4: NOTICE + COMPACT CUSTOMER CARE */}
        {tab === "notice" && (
          <div style={st.col}>
            <h2 style={{ ...st.secTitle, color: c.title }}>Notice Board</h2>
            {isAdmin && (
              <div style={{ ...st.card, background: c.card, borderColor: c.border }}>
                <div style={{ fontWeight: 700, color: c.title, marginBottom: 8 }}>Post a Notice (Admin Only)</div>
                <input style={{ ...st.input, background: c.inputBg, color: c.text, borderColor: c.border }} placeholder="Notice Title..." value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} />
                <textarea rows={3} style={{ ...st.input, background: c.inputBg, color: c.text, borderColor: c.border }} placeholder="Write your announcement..." value={noticeBody} onChange={(e) => setNoticeBody(e.target.value)} />
                <button style={st.postBtn} disabled={postingNotice} onClick={handlePostNotice}>
                  <Plus size={16} /> {postingNotice ? "Posting..." : "Post Notice"}
                </button>
              </div>
            )}
            {notices.length === 0 && <div style={{ ...st.empty, background: c.card, borderColor: c.border, color: c.muted }}>No notices posted yet.</div>}
            {notices.map((n) => (
              <div key={n.id} style={{ ...st.card, background: c.card, borderColor: c.border }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <strong style={{ color: c.title, fontSize: 16 }}>{n.title}</strong>
                  {isAdmin && (
                    <button style={st.delIconBtn} onClick={() => handleDeleteNotice(n.id)}>
                      <Trash2 size={15} color="#b91c1c" />
                    </button>
                  )}
                </div>
                <div style={{ fontSize: 14, color: c.text, marginTop: 6, whiteSpace: "pre-wrap" }}>{n.body}</div>
                <div style={{ fontSize: 11, color: c.muted, marginTop: 8 }}>
                  {n.createdAt?.seconds ? new Date(n.createdAt.seconds * 1000).toLocaleString() : "Just now"}
                </div>
              </div>
            ))}

            <div style={{ ...st.careCard, background: dark ? "#1e293b" : "linear-gradient(135deg,#f8fafc,#eef2ff)", borderColor: c.border }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 13, color: c.title }}>
                  <Headphones size={15} color="#6366f1" /> Customer Care
                </div>
                {isAdmin && (
                  <button style={{ ...st.careEditBtn, background: c.pillBg, color: c.pillText }} onClick={() => setEditingCare(!editingCare)}>
                    <Edit3 size={12} /> {editingCare ? "Cancel" : "Edit"}
                  </button>
                )}
              </div>

              {editingCare ? (
                <div style={{ marginTop: 8 }}>
                  <input style={{ ...st.careInput, background: c.inputBg, color: c.text, borderColor: c.border }} placeholder="Support Phone / WhatsApp" value={careForm.supportPhone} onChange={(e) => setCareForm({ ...careForm, supportPhone: e.target.value })} />
                  <input style={{ ...st.careInput, background: c.inputBg, color: c.text, borderColor: c.border }} placeholder="Support Email" value={careForm.supportEmail} onChange={(e) => setCareForm({ ...careForm, supportEmail: e.target.value })} />
                  <input style={{ ...st.careInput, background: c.inputBg, color: c.text, borderColor: c.border }} placeholder="Short help message" value={careForm.supportNote} onChange={(e) => setCareForm({ ...careForm, supportNote: e.target.value })} />
                  <button style={{ ...st.codeBtn, width: "100%", marginTop: 4 }} onClick={handleSaveCare}>Save Support Info</button>
                </div>
              ) : (
                <>
                  <div style={{ fontSize: 12, color: c.muted, marginTop: 4 }}>
                    {settings.supportNote || "Need help with exams or tokens? Contact us."}
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    {settings.supportPhone && (
                      <a href={`tel:${settings.supportPhone}`} style={{ ...st.carePill, background: c.card, color: c.title, borderColor: c.border }}> <Phone size={12} /> {settings.supportPhone} </a> )} {settings.supportEmail && ( <a href={`mailto:${settings.supportEmail}`} style={{ ...st.carePill, background: c.card, color: c.title, borderColor: c.border }}>
                        <Mail size={12} /> {settings.supportEmail}
                      </a>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </main>

      <nav style={{ ...st.bottomNav, background: c.card, borderTop: `1px solid ${c.border}` }}>
        <button style={{ ...st.navBtn, color: tab === "home" ? "#6366f1" : c.muted }} onClick={() => setTab("home")}>
          {isAdmin ? <ShieldCheck size={22} /> : <User size={22} />}
          <span>{isAdmin ? "Admin" : "My Profile"}</span>
        </button>
        <button style={{ ...st.navBtn, color: tab === "exams" ? "#6366f1" : c.muted }} onClick={() => setTab("exams")}>
          <BookOpen size={22} />
          <span>Exam</span>
        </button>
        <button style={{ ...st.navBtn, color: tab === "leaderboard" ? "#6366f1" : c.muted }} onClick={() => setTab("leaderboard")}>
          <Trophy size={22} />
          <span>Leaderboard</span>
        </button>
        <button style={{ ...st.navBtn, color: tab === "notice" ? "#6366f1" : c.muted }} onClick={() => setTab("notice")}>
          <Bell size={22} />
          <span>Notice</span>
        </button>
      </nav>
    </div>
  );
}

const st = {
  shell: { minHeight: "100vh", paddingBottom: 80, fontFamily: "system-ui, sans-serif" },
  topBar: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", position: "sticky", top: 0, zIndex: 20 },
  logoBox: { width: 38, height: 38, borderRadius: 10, background: "linear-gradient(135deg,#4f46e5,#2563eb)", display: "flex", alignItems: "center", justifyContent: "center" },
  brand: { fontWeight: 800, fontSize: 17 },
  subBrand: { fontSize: 12 },
  tokenPill: { display: "flex", alignItems: "center", gap: 5, padding: "6px 10px", borderRadius: 99, fontWeight: 700, fontSize: 13 },
  iconBtn: { background: "transparent", border: "none", padding: 7, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" },
  main: { maxWidth: 640, margin: "0 auto", padding: 14 },
  col: { display: "flex", flexDirection: "column", gap: 12 },
  secTitle: { margin: "4px 0", fontSize: 20, fontWeight: 800 },
  heroCard: { background: "linear-gradient(135deg,#312e81,#4f46e5)", color: "#fff", borderRadius: 16, padding: 18, boxShadow: "0 6px 18px rgba(79,70,229,0.22)" },
  favBadge: { background: "rgba(255,255,255,0.18)", padding: "4px 10px", borderRadius: 99, fontSize: 11, fontWeight: 700 },
  statRow: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 14 },
  statBox: { background: "rgba(255,255,255,0.14)", borderRadius: 10, padding: "10px 6px", textAlign: "center" },
  statNum: { fontSize: 18, fontWeight: 800 },
  statLbl: { fontSize: 11, opacity: 0.85 },
  segRow3: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 5 },
  segBtn: { padding: "9px 6px", borderRadius: 10, border: "1px solid", fontWeight: 700, fontSize: 12 },
  fieldLabel: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 4 },
  codeBar: { display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 12, border: "1px solid" },
  codeInput: { flex: 1, border: "none", outline: "none", fontSize: 14 },
  codeBtn: { background: "#4f46e5", color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", fontWeight: 700, fontSize: 13 },
  filterRow: { display: "flex", gap: 8, overflowX: "auto", paddingBottom: 2 },
  filterPill: { padding: "7px 14px", borderRadius: 99, border: "1px solid", fontWeight: 700, fontSize: 13, whiteSpace: "nowrap" },
  subPill: { padding: "5px 12px", borderRadius: 8, border: "1px solid", fontWeight: 600, fontSize: 12, whiteSpace: "nowrap" },
  card: { borderRadius: 14, padding: 14, border: "1px solid", boxShadow: "0 1px 4px rgba(0,0,0,0.03)" },
  examCard: { borderRadius: 14, padding: 14, border: "1px solid", boxShadow: "0 2px 8px rgba(0,0,0,0.04)", display: "flex", flexDirection: "column", gap: 12 },
  subjectTag: { fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 99 },
  doneTag: { background: "#dcfce7", color: "#15803d", fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 99 },
  shareBtn: { border: "none", borderRadius: 8, padding: 8, cursor: "pointer" },
  startBtn: { display: "flex", alignItems: "center", justifyContent: "center", gap: 6, color: "#fff", border: "none", borderRadius: 10, padding: "11px", fontWeight: 700, fontSize: 14 },
  scoreBadge: { background: "#dcfce7", color: "#15803d", padding: "3px 10px", borderRadius: 99, fontWeight: 800, fontSize: 13 },
  rankCircle: { width: 34, height: 34, borderRadius: 99, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13 },
  input: { width: "100%", boxSizing: "border-box", padding: 10, borderRadius: 8, border: "1px solid", marginBottom: 10, fontSize: 14 },
  postBtn: { display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", background: "#15803d", color: "#fff", border: "none", borderRadius: 10, padding: 11, fontWeight: 700 },
  delIconBtn: { background: "#fee2e2", border: "none", borderRadius: 8, padding: 6 },
  careCard: { marginTop: 10, border: "1px solid", borderRadius: 12, padding: "10px 12px" },
  careEditBtn: { display: "flex", alignItems: "center", gap: 4, border: "none", borderRadius: 6, padding: "4px 8px", fontSize: 11, fontWeight: 700 },
  careInput: { width: "100%", boxSizing: "border-box", padding: "7px 9px", borderRadius: 6, border: "1px solid", marginBottom: 6, fontSize: 12 },
  carePill: { display: "inline-flex", alignItems: "center", gap: 5, border: "1px solid", padding: "5px 10px", borderRadius: 99, fontSize: 12, fontWeight: 700, textDecoration: "none" },
  empty: { textAlign: "center", padding: 28, borderRadius: 14, border: "1px dashed", fontSize: 14 },
  bottomNav: { position: "fixed", bottom: 0, left: 0, right: 0, display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", padding: "8px 0", zIndex: 30 },
  navBtn: { display: "flex", flexDirection: "column", alignItems: "center", gap: 3, background: "transparent", border: "none", fontSize: 11, fontWeight: 700 },
};
