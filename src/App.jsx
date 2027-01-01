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
  BookOpen, Trophy, Bell, User, ShieldCheck, Coins, Lock, Crown, LogOut, Play, Share2, Trash2, Plus, KeyRound, Clock, Headphones, Phone, Mail, Edit3, Check
} from "lucide-react";

const ADMIN_EMAIL = "rabi144a@gmail.com";

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [settings, setSettings] = useState({
    themeId: "indigo",
    supportPhone: "",
    supportEmail: ADMIN_EMAIL,
    supportNote: "Need help with exams or tokens? Contact us.",
  });
  const [lbSettings, setLbSettings] = useState({ visible: true, activeExamId: "all", publishAt: "" });
  const [exams, setExams] = useState([]);
  const [results, setResults] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [notices, setNotices] = useState([]);

  const [tab, setTab] = useState("exams");
  const [activeExam, setActiveExam] = useState(null);
  const [examFilter, setExamFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("All");
  const [joinCode, setJoinCode] = useState("");
  const [profileTab, setProfileTab] = useState("history"); // history | notes | details

  // Student Details Form
  const [detailsForm, setDetailsForm] = useState({ name: "", phone: "", address: "", favouriteSubject: "" });
  const [savingDetails, setSavingDetails] = useState(false);

  // Notice & Customer Care (Admin only)
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [postingNotice, setPostingNotice] = useState(false);
  const [editingCare, setEditingCare] = useState(false);
  const [careForm, setCareForm] = useState({ supportPhone: "", supportEmail: ADMIN_EMAIL, supportNote: "" });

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

  if (!authReady) return <div style={{ padding: 40, textAlign: "center", color: "#4f46e5" }}>Loading Adhyayan...</div>;
  if (!user) return <AuthScreen theme={theme} />;

  if (activeExam) {
    return (
      <ExamRunner
        exam={activeExam}
        user={user}
        userProfile={profile}
        onClose={() => setActiveExam(null)}
      />
    );
  }

  const attemptedIds = profile?.attemptedExams || [];
  const unlockedIds = profile?.unlockedExams || [];
  const myNotes = profile?.notes || [];
  const tokens = profile?.tokens ?? 0;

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

  const handleUnlockAndStart = async (exam) => {
    const { limitReached, isUpcoming, isEnded, startMs, maxAtt } = getExamStatus(exam);
    if (isUpcoming) return alert(`This exam starts at ${new Date(startMs).toLocaleString()}.`);
    if (isEnded) return alert("This exam has ended.");
    if (limitReached) return alert(`Attempt limit reached (${maxAtt}/${maxAtt}).`);

    if (exam.isVip && !isAdmin && !unlockedIds.includes(exam.id)) {
      const cost = Number(exam.vipCost) || 0;
      if (tokens < cost) return alert(`You need ${cost} tokens to unlock this VIP exam. You have ${tokens}.`);
      if (!window.confirm(`Unlock "${exam.title}" for ${cost} tokens?`)) return;
      await updateDoc(doc(db, "users", user.uid), {
        tokens: increment(-cost),
        unlockedExams: arrayUnion(exam.id),
      });
    }
    setActiveExam(exam);
  };

  const handleSaveDetails = async () => {
    if (!detailsForm.name.trim()) return alert("Please enter your name.");
    setSavingDetails(true);
    try {
      await setDoc(doc(db, "users", user.uid), {
        name: detailsForm.name.trim(),
        phone: detailsForm.phone.trim(),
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
    const c = joinCode.trim().toUpperCase();
    if (!c) return;
    const found = exams.find(
      (e) => (e.code && e.code.toUpperCase() === c) || e.id.slice(0, 6).toUpperCase() === c
    );
    if (!found) return alert("No exam found with that code.");
    setJoinCode("");
    handleUnlockAndStart(found);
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
  const lbAllowed = lbSettings.visible !== false && (!publishMs || nowMs >= publishMs);
  const visibleLeaderboard = leaderboard.filter(
    (item) => lbSettings.activeExamId === "all" || !lbSettings.activeExamId || item.examId === lbSettings.activeExamId
  );

  return (
    <div style={st.shell}>
      <header style={st.topBar}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={st.logoBox}><BookOpen size={20} color="#fff" /></div>
          <div>
            <div style={st.brand}>Adhyayan</div>
            <div style={st.subBrand}>{profile?.name || user.email}</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={st.tokenPill}><Coins size={15} color="#4f46e5" /> {tokens}</div>
          <button style={st.iconBtn} onClick={() => signOut(auth)} title="Sign Out">
            <LogOut size={18} color="#475569" />
          </button>
        </div>
      </header>

      <main style={st.main}>
        {/* TAB 1: ADMIN OR MY PROFILE */}
        {tab === "home" && (
          isAdmin ? (
            <AdminPanel onSignOut={() => signOut(auth)} />
          ) : (
            <div style={st.col}>
              <div style={st.heroCard}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontSize: 12, opacity: 0.85, letterSpacing: 0.5, textTransform: "uppercase" }}>Student Profile</div>
                    <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>{profile?.name || "Student"}</div>
                    <div style={{ fontSize: 12, opacity: 0.85 }}>{user.email}</div>
                  </div>
                  {profile?.favouriteSubject && (
                    <span style={st.favBadge}>★ {profile.favouriteSubject}</span>
                  )}
                </div>
                <div style={st.statRow}>
                  <div style={st.statBox}><div style={st.statNum}>{tokens}</div><div style={st.statLbl}>Tokens</div></div>
                  <div style={st.statBox}><div style={st.statNum}>{results.length}</div><div style={st.statLbl}>Attended</div></div>
                  <div style={st.statBox}><div style={st.statNum}>{myNotes.length}</div><div style={st.statLbl}>Notes</div></div>
                </div>
              </div>

              <div style={st.segRow3}>
                <button style={{ ...st.segBtn, ...(profileTab === "history" ? st.segActive : {}) }} onClick={() => setProfileTab("history")}>
                  Scores ({results.length})
                </button>
                <button style={{ ...st.segBtn, ...(profileTab === "notes" ? st.segActive : {}) }} onClick={() => setProfileTab("notes")}>
                  Notes ({myNotes.length})
                </button>
                <button style={{ ...st.segBtn, ...(profileTab === "details" ? st.segActive : {}) }} onClick={() => setProfileTab("details")}>
                  My Details
                </button>
              </div>

              {profileTab === "history" && (
                <div style={st.col}>
                  {results.length === 0 && <div style={st.empty}>You haven't attended any exam yet.</div>}
                  {results.map((r) => (
                    <div key={r.id} style={st.card}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ color: "#1e1b4b" }}>{r.examTitle}</strong>
                        <span style={st.scoreBadge}>{r.score} / {r.total}</span>
                      </div>
                      <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>
                        Correct: {r.correct} • Wrong: {r.wrong} • Tokens Earned: +{r.earnedTokens ?? 0}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {profileTab === "notes" && (
                <div style={st.col}>
                  {myNotes.length === 0 && (
                    <div style={st.empty}>No saved notes yet. Tap the bookmark icon during an exam to save questions here!</div>
                  )}
                  {myNotes.map((n, idx) => (
                    <div key={idx} style={st.card}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "#4f46e5", marginBottom: 4 }}>{n.examTitle}</div>
                        <button style={st.delIconBtn} onClick={() => handleDeleteNote(idx)} title="Delete Note">
                          <Trash2 size={14} color="#b91c1c" />
                        </button>
                      </div>
                      <div style={{ fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>{n.question}</div>
                      <div style={{ fontSize: 13, color: "#15803d", fontWeight: 600 }}>Answer: {n.correctAnswer}</div>
                      {n.explanation && <div style={{ fontSize: 12, color: "#475569", marginTop: 4 }}>Reason: {n.explanation}</div>}
                    </div>
                  ))}
                </div>
              )}

              {profileTab === "details" && (
                <div style={st.card}>
                  <div style={{ fontWeight: 800, color: "#1e1b4b", fontSize: 16, marginBottom: 12 }}>Personal Details</div>
                  <label style={st.fieldLabel}>Full Name</label>
                  <input
                    style={st.input}
                    placeholder="Enter your full name"
                    value={detailsForm.name}
                    onChange={(e) => setDetailsForm({ ...detailsForm, name: e.target.value })}
                  />
                  <label style={st.fieldLabel}>Phone Number</label>
                  <input
                    type="tel"
                    style={st.input}
                    placeholder="e.g., 9876543210"
                    value={detailsForm.phone}
                    onChange={(e) => setDetailsForm({ ...detailsForm, phone: e.target.value })}
                  />
                  <label style={st.fieldLabel}>Address</label>
                  <textarea
                    rows={2}
                    style={st.input}
                    placeholder="Village / Town, District"
                    value={detailsForm.address}
                    onChange={(e) => setDetailsForm({ ...detailsForm, address: e.target.value })}
                  />
                  <label style={st.fieldLabel}>Favourite Subject</label>
                  <input
                    style={st.input}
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
              <div style={{ display: "flex", gap: 14, marginTop: 10, fontSize: 13 }}>
                <span>🪙 <b>{tokens}</b> Tokens</span>
                <span>📝 <b>{results.length}</b> Taken</span>
                <span>📚 <b>{exams.length}</b> Live</span>
              </div>
            </div>

            <div style={st.codeBar}>
              <KeyRound size={18} color="#4f46e5" />
              <input
                style={st.codeInput}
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
                  style={{ ...st.filterPill, ...(examFilter === f.id ? st.filterActive : {}) }}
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
                    style={{ ...st.subPill, ...(subjectFilter === sub ? st.subPillActive : {}) }}
                    onClick={() => setSubjectFilter(sub)}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}

            {filteredExams.length === 0 && <div style={st.empty}>No exams in this category.</div>}

            {filteredExams.map((ex) => {
              const isUnlocked = !ex.isVip || isAdmin || unlockedIds.includes(ex.id);
              const { attemptsUsed, maxAtt, limitReached, isUpcoming, isEnded, startMs, endMs } = getExamStatus(ex);
              const code = ex.code || ex.id.slice(0, 6).toUpperCase();
              const disabled = limitReached || isUpcoming || isEnded;

              return (
                <div
                  key={ex.id}
                  style={{ ...st.examCard, borderLeft: `4px solid ${ex.isVip ? "#f59e0b" : "#4f46e5"}` }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: 16, color: "#0f172a" }}>{ex.title}</strong>
                        {ex.isVip && <Crown size={15} color="#f59e0b" />}
                        <span style={st.subjectTag}>{ex.subject || "General"}</span>
                        {attemptsUsed > 0 && (
                          <span style={st.doneTag}>
                            {maxAtt > 0 ? `${attemptsUsed}/${maxAtt}` : "Done"}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                        {ex.questionCount || ex.questions?.length || 0} Qs • {ex.duration} min • Up to +{ex.tokenReward ?? 0} 🪙
                      </div>
                      <div style={{ fontSize: 11, color: "#6366f1", marginTop: 3, fontWeight: 600 }}>
                        Code: {code}
                      </div>
                      {(startMs > 0 || endMs > 0) && (
                        <div style={{ fontSize: 11, color: isEnded ? "#b91c1c" : "#475569", marginTop: 3, display: "flex", alignItems: "center", gap: 4 }}>
                          <Clock size={12} />
                          {isUpcoming
                            ? `Starts: ${new Date(startMs).toLocaleString()}`
                            : isEnded
                            ? `Ended: ${new Date(endMs).toLocaleString()}`
                            : endMs > 0
                            ? `Closes: ${new Date(endMs).toLocaleString()}`
                            : `Started: ${new Date(startMs).toLocaleString()}`}
                        </div>
                      )}
                    </div>
                    <button style={st.shareBtn} onClick={() => handleShareExam(ex)} title="Share Exam">
                      <Share2 size={16} color="#4f46e5" />
                    </button>
                  </div>

                  <button
                    disabled={disabled}
                    style={{
                      ...st.startBtn,
                      background: disabled ? "#94a3b8" : isUnlocked ? "#2563eb" : "#d97706",
                      cursor: disabled ? "not-allowed" : "pointer",
                    }}
                    onClick={() => handleUnlockAndStart(ex)}
                  >
                    {isUpcoming ? (
                      "Upcoming Exam"
                    ) : isEnded ? (
                      "Exam Closed"
                    ) : limitReached ? (
                      `Completed (${attemptsUsed}/${maxAtt})`
                    ) : isUnlocked ? (
                      <><Play size={15} /> Start Exam</>
                    ) : (
                      <><Lock size={15} /> Unlock ({ex.vipCost || 0} Tokens)</>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: LEADERBOARD */}
        {tab === "leaderboard" && (
          <div style={st.col}>
            <h2 style={st.secTitle}>Leaderboard</h2>
            {!lbAllowed && !isAdmin ? (
              <div style={st.empty}>
                Leaderboard is currently hidden by the teacher.
                {lbSettings.publishAt ? ` It will open at ${new Date(lbSettings.publishAt).toLocaleString()}.` : ""}
              </div>
            ) : (
              <>
                {lbSettings.activeExamId && lbSettings.activeExamId !== "all" && (
                  <div style={{ fontSize: 12, color: "#4f46e5", fontWeight: 700 }}>
                    Showing: {exams.find((e) => e.id === lbSettings.activeExamId)?.title || "Selected Exam"}
                  </div>
                )}
                {visibleLeaderboard.length === 0 && <div style={st.empty}>No scores on the leaderboard yet.</div>}
                {visibleLeaderboard.map((lb, i) => (
                  <div key={lb.id} style={{ ...st.card, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ ...st.rankCircle, background: i === 0 ? "#fef3c7" : "#e0e7ff", color: i === 0 ? "#b45309" : "#312e81" }}>
                        #{i + 1}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, color: "#0f172a" }}>{lb.userName || "Student"}</div>
                        <div style={{ fontSize: 12, color: "#64748b" }}>{lb.examTitle}</div>
                      </div>
                    </div>
                    <strong style={{ color: "#15803d", fontSize: 16 }}>{lb.score}</strong>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {/* TAB 4: NOTICE + COMPACT CUSTOMER CARE */}
        {tab === "notice" && (
          <div style={st.col}>
            <h2 style={st.secTitle}>Notice Board</h2>
            {isAdmin && (
              <div style={st.card}>
                <div style={{ fontWeight: 700, color: "#312e81", marginBottom: 8 }}>Post a Notice (Admin Only)</div>
                <input style={st.input} placeholder="Notice Title..." value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} />
                <textarea rows={3} style={st.input} placeholder="Write your announcement..." value={noticeBody} onChange={(e) => setNoticeBody(e.target.value)} />
                <button style={st.postBtn} disabled={postingNotice} onClick={handlePostNotice}>
                  <Plus size={16} /> {postingNotice ? "Posting..." : "Post Notice"}
                </button>
              </div>
            )}
            {notices.length === 0 && <div style={st.empty}>No notices posted yet.</div>}
            {notices.map((n) => (
              <div key={n.id} style={st.card}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <strong style={{ color: "#1e1b4b", fontSize: 16 }}>{n.title}</strong>
                  {isAdmin && (
                    <button style={st.delIconBtn} onClick={() => handleDeleteNotice(n.id)}>
                      <Trash2 size={15} color="#b91c1c" />
                    </button>
                  )}
                </div>
                <div style={{ fontSize: 14, color: "#334155", marginTop: 6, whiteSpace: "pre-wrap" }}>{n.body}</div>
                <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 8 }}>
                  {n.createdAt?.seconds ? new Date(n.createdAt.seconds * 1000).toLocaleString() : "Just now"}
                </div>
              </div>
            ))}

            {/* COMPACT CUSTOMER CARE FOOTER */}
            <div style={st.careCard}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 13, color: "#312e81" }}>
                  <Headphones size={15} color="#4f46e5" /> Customer Care
                </div>
                {isAdmin && (
                  <button style={st.careEditBtn} onClick={() => setEditingCare(!editingCare)}>
                    <Edit3 size={12} /> {editingCare ? "Cancel" : "Edit"}
                  </button>
                )}
              </div>

              {editingCare ? (
                <div style={{ marginTop: 8 }}>
                  <input style={st.careInput} placeholder="Support Phone / WhatsApp" value={careForm.supportPhone} onChange={(e) => setCareForm({ ...careForm, supportPhone: e.target.value })} />
                  <input style={st.careInput} placeholder="Support Email" value={careForm.supportEmail} onChange={(e) => setCareForm({ ...careForm, supportEmail: e.target.value })} />
                  <input style={st.careInput} placeholder="Short help message" value={careForm.supportNote} onChange={(e) => setCareForm({ ...careForm, supportNote: e.target.value })} />
                  <button style={{ ...st.codeBtn, width: "100%", marginTop: 4 }} onClick={handleSaveCare}>Save Support Info</button>
                </div>
              ) : (
                <>
                  <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                    {settings.supportNote || "Need help with exams or tokens? Contact us."}
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    {settings.supportPhone && (
                      <a href={`tel:${settings.supportPhone}`} style={st.carePill}>
                        <Phone size={12} /> {settings.supportPhone}
                      </a>
                    )}
                    {settings.supportEmail && (
                      <a href={`mailto:${settings.supportEmail}`} style={st.carePill}>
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

      <nav style={st.bottomNav}>
        <button style={{ ...st.navBtn, color: tab === "home" ? "#4f46e5" : "#64748b" }} onClick={() => setTab("home")}>
          {isAdmin ? <ShieldCheck size={22} /> : <User size={22} />}
          <span>{isAdmin ? "Admin" : "My Profile"}</span>
        </button>
        <button style={{ ...st.navBtn, color: tab === "exams" ? "#4f46e5" : "#64748b" }} onClick={() => setTab("exams")}>
          <BookOpen size={22} />
          <span>Exam</span>
        </button>
        <button style={{ ...st.navBtn, color: tab === "leaderboard" ? "#4f46e5" : "#64748b" }} onClick={() => setTab("leaderboard")}>
          <Trophy size={22} />
          <span>Leaderboard</span>
        </button>
        <button style={{ ...st.navBtn, color: tab === "notice" ? "#4f46e5" : "#64748b" }} onClick={() => setTab("notice")}>
          <Bell size={22} />
          <span>Notice</span>
        </button>
      </nav>
    </div>
  );
}

const st = {
  shell: { minHeight: "100vh", background: "#f8fafc", paddingBottom: 80, fontFamily: "system-ui, sans-serif" },
  topBar: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", background: "#fff", borderBottom: "1px solid #e2e8f0", position: "sticky", top: 0, zIndex: 20 },
  logoBox: { width: 38, height: 38, borderRadius: 10, background: "linear-gradient(135deg,#4f46e5,#2563eb)", display: "flex", alignItems: "center", justifyContent: "center" },
  brand: { fontWeight: 800, fontSize: 17, color: "#0f172a" },
  subBrand: { fontSize: 12, color: "#64748b" },
  tokenPill: { display: "flex", alignItems: "center", gap: 5, background: "#eef2ff", color: "#312e81", padding: "6px 12px", borderRadius: 99, fontWeight: 700, fontSize: 13 },
  iconBtn: { background: "transparent", border: "none", padding: 6, cursor: "pointer" },
  main: { maxWidth: 640, margin: "0 auto", padding: 14 },
  col: { display: "flex", flexDirection: "column", gap: 12 },
  secTitle: { margin: "4px 0", fontSize: 20, fontWeight: 800, color: "#1e1b4b" },
  heroCard: { background: "linear-gradient(135deg,#312e81,#4f46e5)", color: "#fff", borderRadius: 16, padding: 18, boxShadow: "0 6px 18px rgba(79,70,229,0.22)" },
  favBadge: { background: "rgba(255,255,255,0.18)", padding: "4px 10px", borderRadius: 99, fontSize: 11, fontWeight: 700 },
  statRow: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 14 },
  statBox: { background: "rgba(255,255,255,0.14)", borderRadius: 10, padding: "10px 6px", textAlign: "center" },
  statNum: { fontSize: 18, fontWeight: 800 },
  statLbl: { fontSize: 11, opacity: 0.85 },
  segRow3: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 },
  segBtn: { padding: "9px 6px", borderRadius: 10, border: "1px solid #cbd5e1", background: "#fff", fontWeight: 700, color: "#475569", fontSize: 12 },
  segActive: { background: "#4f46e5", color: "#fff", borderColor: "#4f46e5" },
  fieldLabel: { display: "block", fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 4 },
  codeBar: { display: "flex", alignItems: "center", gap: 8, background: "#fff", padding: "8px 10px", borderRadius: 12, border: "1px solid #e2e8f0" },
  codeInput: { flex: 1, border: "none", outline: "none", fontSize: 14, color: "#0f172a" },
  codeBtn: { background: "#4f46e5", color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", fontWeight: 700, fontSize: 13 },
  filterRow: { display: "flex", gap: 8, overflowX: "auto", paddingBottom: 2 },
  filterPill: { padding: "7px 14px", borderRadius: 99, border: "1px solid #cbd5e1", background: "#fff", color: "#475569", fontWeight: 700, fontSize: 13, whiteSpace: "nowrap" },
  filterActive: { background: "#312e81", color: "#fff", borderColor: "#312e81" },
  subPill: { padding: "5px 12px", borderRadius: 8, border: "1px solid #e2e8f0", background: "#f1f5f9", color: "#475569", fontWeight: 600, fontSize: 12, whiteSpace: "nowrap" },
  subPillActive: { background: "#e0e7ff", color: "#312e81", borderColor: "#818cf8" },
  card: { background: "#fff", borderRadius: 14, padding: 14, border: "1px solid #e2e8f0", boxShadow: "0 1px 4px rgba(0,0,0,0.03)" },
  examCard: { background: "#fff", borderRadius: 14, padding: 14, border: "1px solid #e2e8f0", boxShadow: "0 2px 8px rgba(0,0,0,0.04)", display: "flex", flexDirection: "column", gap: 12 },
  subjectTag: { background: "#eef2ff", color: "#4f46e5", fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 99 },
  doneTag: { background: "#dcfce7", color: "#15803d", fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 99 },
  shareBtn: { background: "#eef2ff", border: "none", borderRadius: 8, padding: 8, cursor: "pointer" },
  startBtn: { display: "flex", alignItems: "center", justifyContent: "center", gap: 6, color: "#fff", border: "none", borderRadius: 10, padding: "11px", fontWeight: 700, fontSize: 14 },
  scoreBadge: { background: "#dcfce7", color: "#15803d", padding: "3px 10px", borderRadius: 99, fontWeight: 800, fontSize: 13 },
  rankCircle: { width: 34, height: 34, borderRadius: 99, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13 },
  input: { width: "100%", boxSizing: "border-box", padding: 10, borderRadius: 8, border: "1px solid #cbd5e1", marginBottom: 10, fontSize: 14, background: "#fff", color: "#0f172a" },
  postBtn: { display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", background: "#15803d", color: "#fff", border: "none", borderRadius: 10, padding: 11, fontWeight: 700 },
  delIconBtn: { background: "#fee2e2", border: "none", borderRadius: 8, padding: 6 },
  careCard: { marginTop: 10, background: "linear-gradient(135deg,#f8fafc,#eef2ff)", border: "1px solid #c7d2fe", borderRadius: 12, padding: "10px 12px" },
  careEditBtn: { display: "flex", alignItems: "center", gap: 4, background: "#e0e7ff", color: "#312e81", border: "none", borderRadius: 6, padding: "4px 8px", fontSize: 11, fontWeight: 700 },
  careInput: { width: "100%", boxSizing: "border-box", padding: "7px 9px", borderRadius: 6, border: "1px solid #cbd5e1", marginBottom: 6, fontSize: 12, background: "#fff" },
  carePill: { display: "inline-flex", alignItems: "center", gap: 5, background: "#fff", border: "1px solid #c7d2fe", color: "#312e81", padding: "5px 10px", borderRadius: 99, fontSize: 12, fontWeight: 700, textDecoration: "none" },
  empty: { textAlign: "center", color: "#64748b", padding: 28, background: "#fff", borderRadius: 14, border: "1px dashed #cbd5e1", fontSize: 14 },
  bottomNav: { position: "fixed", bottom: 0, left: 0, right: 0, background: "#fff", borderTop: "1px solid #e2e8f0", display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", padding: "8px 0", zIndex: 30 },
  navBtn: { display: "flex", flexDirection: "column", alignItems: "center", gap: 3, background: "transparent", border: "none", fontSize: 11, fontWeight: 700 },
};
