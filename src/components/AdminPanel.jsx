import React, { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import {
  collection, getDocs, getDoc, addDoc, updateDoc, deleteDoc, doc, setDoc, serverTimestamp,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';

const DEFAULT_EXAM = {
  title: '',
  subject: 'English',
  isVip: false,
  vipCost: 20,
  tokenReward: 10,
  duration: 15,
  marksPerCorrect: 1,
  negativeMarks: 0.25,
  maxAttempts: 1,
  shuffleQuestions: false,
  shuffleOptions: false,
  startTime: '',
  endTime: '',
};

const EMPTY_Q = () => ({
  text: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  explanation: '',
  imageUrl: '',
});

export default function AdminPanel({ onSignOut, dark = false }) {
  const [section, setSection] = useState('menu');
  const [examMenuOpen, setExamMenuOpen] = useState(false);
  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [results, setResults] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [showLeaderboard, setShowLeaderboard] = useState(true);
  const [lbExamId, setLbExamId] = useState('all');
  const [lbPublishAt, setLbPublishAt] = useState('');
  const [lbRemoveAt, setLbRemoveAt] = useState('');
  const [expandedResult, setExpandedResult] = useState(null);

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(DEFAULT_EXAM);
  const [questions, setQuestions] = useState([EMPTY_Q()]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [saving, setSaving] = useState(false);
  const [appVer, setAppVer] = useState("1.1.0");
  const [apkUrl, setApkUrl] = useState("");

  const loadData = async () => {
    try {
      const safeGet = (col) => getDocs(collection(db, col)).catch(() => ({ docs: [] }));
      const [exSnap, usSnap, reSnap, lbSnap] = await Promise.all([
        safeGet('exams'),
        safeGet('users'),
        safeGet('results'),
        safeGet('leaderboard'),
      ]);
      setExams(exSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setStudents(usSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setResults(
        reSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((r) => !r.hiddenFromAdmin)
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
      );
      setLeaderboard(
        lbSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))
      );
      const appSnap = await getDoc(doc(db, 'settings', 'app')).catch(() => null);
      if (appSnap && appSnap.exists()) { setAppVer(appSnap.data().latestVersion || "1.1.0"); setApkUrl(appSnap.data().apkDownloadUrl || ""); }
      const setSnap = await getDoc(doc(db, 'settings', 'leaderboard')).catch(() => null);
      if (setSnap && setSnap.exists()) {
        const d = setSnap.data();
        setShowLeaderboard(d.visible !== false);
        setLbExamId(d.activeExamId || 'all');
        setLbPublishAt(d.publishAt || '');
        setLbRemoveAt(d.removeAt || '');
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const totalMarks = Number((questions.length * (Number(form.marksPerCorrect) || 0)).toFixed(2));

  const startNewExam = () => {
    setEditingId(null);
    setForm(DEFAULT_EXAM);
    setQuestions([EMPTY_Q()]);
    setBulkOpen(false);
    setBulkText('');
    setSection('createExam');
  };

  const startEditExam = async (ex) => {
    setEditingId(ex.id);
    setForm({
      title: ex.title || '',
      subject: ex.subject || 'General',
      code: ex.code || '',
      isVip: Boolean(ex.isVip || ex.accessMode?.startsWith('VIP')),
      vipCost: ex.vipCost ?? 20,
      tokenReward: ex.tokenReward ?? 10,
      duration: ex.duration ?? 15,
      marksPerCorrect: ex.marksPerCorrect ?? 1,
      negativeMarks: ex.negativeMarks ?? ex.negativeMark ?? 0,
      maxAttempts: ex.maxAttempts ?? 1,
      shuffleQuestions: Boolean(ex.shuffleQuestions),
      shuffleOptions: Boolean(ex.shuffleOptions),
      startTime: ex.startTime || '',
      endTime: ex.endTime || '',
    });
    let keys = [];
    try {
      const kSnap = await getDoc(doc(db, 'exam_keys', ex.id));
      if (kSnap.exists()) keys = kSnap.data().answerKeys || [];
    } catch {}
    const qs = (ex.questions || []).map((q, i) => ({
      text: q.text || q.question || '',
      options: q.options?.length === 4 ? [...q.options] : ['', '', '', ''],
      correctIndex: keys[i]?.correctIndex ?? q.correctIndex ?? 0,
      explanation: keys[i]?.explanation ?? q.explanation ?? '',
      imageUrl: q.imageUrl || '',
    }));
    setQuestions(qs.length ? qs : [EMPTY_Q()]);
    setBulkOpen(false);
    setSection('createExam');
  };

  const handleBulkAdd = () => {
    if (!bulkText.trim()) return;
    const blocks = bulkText.trim().split(/\n\s*\n/);
    const parsed = [];
    const ansMap = { A: 0, B: 1, C: 2, D: 3 };

    for (const block of blocks) {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length === 1 && lines[0].includes('|')) {
        const p = lines[0].split('|').map((x) => x.trim());
        if (p.length >= 6) {
          parsed.push({
            text: p[0],
            options: [p[1], p[2], p[3], p[4]],
            correctIndex: ansMap[(p[5] || 'A').toUpperCase()] ?? 0,
            explanation: p[6] || '',
          });
        }
        continue;
      }
      let text = '', opts = ['', '', '', ''], correctIndex = 0, explanation = '';
      for (const line of lines) {
        if (/^Q\d*[:.)]/i.test(line)) text = line.replace(/^Q\d*[:.)]\s*/i, '');
        else if (/^A[:.)]/i.test(line)) opts[0] = line.replace(/^A[:.)]\s*/i, '');
        else if (/^B[:.)]/i.test(line)) opts[1] = line.replace(/^B[:.)]\s*/i, '');
        else if (/^C[:.)]/i.test(line)) opts[2] = line.replace(/^C[:.)]\s*/i, '');
        else if (/^D[:.)]/i.test(line)) opts[3] = line.replace(/^D[:.)]\s*/i, '');
        else if (/^(Ans|Answer)[:.)]/i.test(line)) {
          const val = line.replace(/^(Ans|Answer)[:.)]\s*/i, '').trim().toUpperCase()[0];
          correctIndex = ansMap[val] ?? 0;
        } else if (/^(Reason|Exp|Explanation)[:.)]/i.test(line)) {
          explanation = line.replace(/^(Reason|Exp|Explanation)[:.)]\s*/i, '');
        } else if (!text) {
          text = line;
        }
      }
      if (text) parsed.push({ text, options: opts, correctIndex, explanation });
    }

    if (!parsed.length) return alert('Could not read questions. Use Q:, A:, B:, C:, D:, Ans:, Reason: format.');
    const existing = questions.filter((q) => q.text.trim());
    setQuestions([...existing, ...parsed]);
    setBulkText('');
    setBulkOpen(false);
    alert(`Added ${parsed.length} questions!`);
  };

  const updateQ = (idx, patch) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const updateOpt = (qIdx, optIdx, val) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...q.options];
        nextOpts[optIdx] = val;
        return { ...q, options: nextOpts };
      })
    );
  };

  const saveExam = async () => {
    if (!form.title.trim()) return alert('Please enter an Exam Name.');
    const validQs = questions.filter((q) => q.text.trim());
    if (!validQs.length) return alert('Add at least 1 question.');
    setSaving(true);
    try {
      const slug = form.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const payload = {
        title: form.title.trim(),
        subject: (form.subject || 'General').trim(),
        slug,
        code: form.code || (form.title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'EXM') + Math.floor(100 + Math.random() * 900),
        isVip: Boolean(form.isVip),
        accessMode: form.isVip ? 'VIP (Token Unlock)' : 'Public (Discoverable)',
        vipCost: form.isVip ? Number(form.vipCost) || 0 : 0,
        tokenReward: Number(form.tokenReward) || 0,
        duration: Number(form.duration) || 15,
        marksPerCorrect: Number(form.marksPerCorrect) || 1,
        negativeMarks: Number(form.negativeMarks) || 0,
        negativeMark: Number(form.negativeMarks) || 0,
        totalMarks: Number((validQs.length * (Number(form.marksPerCorrect) || 1)).toFixed(2)),
        maxAttempts: Number(form.maxAttempts) || 0,
        unlimitedAttempts: Number(form.maxAttempts) === 0,
        shuffleQuestions: Boolean(form.shuffleQuestions),
        shuffleOptions: Boolean(form.shuffleOptions),
        startTime: form.startTime || '',
        endTime: form.endTime || '',
        questions: validQs.map(({ text, options, correctIndex, explanation, imageUrl }) => ({
          text, question: text, options, correctIndex, explanation, imageUrl: imageUrl || '',
        })),
        questionCount: validQs.length,
        updatedAt: serverTimestamp(),
      };
      let examId = editingId;
      if (editingId) {
        await updateDoc(doc(db, 'exams', editingId), payload);
      } else {
        examId = (await addDoc(collection(db, 'exams'), { ...payload, createdAt: serverTimestamp() })).id;
      }
      await setDoc(doc(db, 'exam_keys', examId), {
        examId,
        answerKeys: validQs.map(({ correctIndex, explanation }) => ({ correctIndex, explanation })),
        updatedAt: serverTimestamp(),
      });
      alert(editingId ? 'Exam updated!' : 'Exam published!');
      await loadData();
      setSection('viewExams');
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteExam = async (id) => {
    if (!window.confirm('Delete this exam?')) return;
    await deleteDoc(doc(db, 'exams', id));
    await loadData();
  };

  const saveLbConfig = async (patch = {}) => {
    const next = { visible: showLeaderboard, activeExamId: lbExamId, publishAt: lbPublishAt, removeAt: lbRemoveAt, ...patch };
    setShowLeaderboard(next.visible);
    setLbExamId(next.activeExamId);
    setLbPublishAt(next.publishAt);
    setLbRemoveAt(next.removeAt);
    await setDoc(doc(db, 'settings', 'leaderboard'), { ...next, updatedAt: serverTimestamp() }, { merge: true });
    alert('Leaderboard settings saved!');
  };

  const hideResultForAdmin = async (id) => {
    if (!window.confirm('Hide this result from your Admin list? (Student still sees it & leaderboard is unchanged)')) return;
    await updateDoc(doc(db, 'results', id), { hiddenFromAdmin: true });
    setResults((prev) => prev.filter((r) => r.id !== id));
  };

  const deleteLeaderboardEntry = async (id) => {
    await deleteDoc(doc(db, 'leaderboard', id));
    await loadData();
  };

  const handleLogout = async () => {
    if (onSignOut) onSignOut();
    else await signOut(auth);
  };

  return (
    <div style={{ ...s.page, background: dark ? "#0f172a" : "#f8fafc", filter: dark ? "invert(0.92) hue-rotate(180deg)" : "none" }}>
      <div style={s.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {section !== 'menu' && (
            <button style={s.backBtn} onClick={() => setSection('menu')}>← Back</button>
          )}
          <h2 style={s.title}>
            {section === 'menu' && 'Admin'}
            {section === 'students' && `Students (${students.length})`}
            {section === 'results' && `Results (${results.length})`}
            {section === 'leaderboard' && 'Leaderboard'}
            {section === 'viewExams' && `View Exam (${exams.length})`}
            {section === 'createExam' && (editingId ? 'Edit Exam' : 'Create Exam')}
          </h2>
        </div>
        <button style={s.logoutBtn} onClick={handleLogout}>Sign Out</button>
      </div>

      {section === 'menu' && (
        <div style={s.list}>
        <div style={s.menuCard}>
          <button style={s.menuItem} onClick={() => setSection('students')}>
            <span>› Students</span>
            <span style={s.badge}>{students.length}</span>
          </button>
          <button style={s.menuItem} onClick={() => setSection('results')}>
            <span>› Result</span>
            <span style={s.badge}>{results.length}</span>
          </button>
          <button style={s.menuItem} onClick={() => setSection('leaderboard')}>
            <span>› Leaderboard</span>
            <span style={s.badge}>{showLeaderboard ? 'Visible' : 'Hidden'}</span>
          </button>
          <button style={s.menuItem} onClick={() => setExamMenuOpen(!examMenuOpen)}>
            <span>› Exam</span>
            <span style={{ color: '#4f46e5', fontWeight: 700 }}>{examMenuOpen ? '▾' : '▸'}</span>
          </button>
          {examMenuOpen && (
            <div style={s.subMenu}>
              <button style={s.subItem} onClick={() => setSection('viewExams')}>
                ├─ View Exam <span style={s.subCount}>({exams.length})</span>
              </button>
              <button style={s.subItem} onClick={startNewExam}>
                └─ Create Exam
              </button>
            </div>
          )}
        </div>

        {/* APP UPDATE CONTROL */}
        <div style={s.card}>
          <div style={{ fontWeight: 800, color: "#1e1b4b", fontSize: 15, marginBottom: 8 }}>Push App Update</div>
          <label style={s.label}>Latest Version (e.g. 1.2.0)</label>
          <input style={s.input} value={appVer} onChange={(e) => setAppVer(e.target.value)} placeholder="1.2.0" />
          <label style={s.label}>Direct APK Download Link</label>
          <input style={s.input} value={apkUrl} onChange={(e) => setApkUrl(e.target.value)} placeholder="https://github.com/.../releases/latest/download/Adhyayan.apk" />
          <button style={{ ...s.primaryBtn, width: "100%" }} onClick={async () => {
            await setDoc(doc(db, "settings", "app"), { latestVersion: appVer.trim(), apkDownloadUrl: apkUrl.trim() }, { merge: true });
            alert("Update alert sent to all students!");
          }}>Save & Notify Students</button>
        </div>

        {/* STUDENT PROGRESSION BARS */}
        <div style={s.card}>
          <div style={{ fontWeight: 800, color: "#1e1b4b", fontSize: 15, marginBottom: 10 }}>
            Student Progression
          </div>
          {students.length === 0 ? (
            <div style={{ fontSize: 12, color: "#64748b" }}>No students registered yet.</div>
          ) : (
            students.slice(0, 8).map((st) => {
              const sRes = results.filter((r) => r.uid === st.id);
              const avg = sRes.length
                ? Math.round(sRes.reduce((sum, r) => sum + (Number(r.percentage) || (r.total ? (r.score / r.total) * 100 : 0)), 0) / sRes.length)
                : 0;
              return (
                <div key={st.id} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                    <span>{st.name || st.email} ({sRes.length} exams)</span>
                    <span style={{ color: avg >= 60 ? "#15803d" : "#d97706" }}>{avg}%</span>
                  </div>
                  <div style={{ height: 10, background: "#e2e8f0", borderRadius: 99, overflow: "hidden" }}>
                    <div style={{ width: `${Math.max(4, Math.min(100, avg))}%`, height: "100%", background: avg >= 60 ? "#22c55e" : "#f59e0b", borderRadius: 99 }} />
                  </div>
                </div>
              );
            })
          )}
        </div>
        </div>
      )}

      {section === 'students' && (
        <div style={s.list}>
          {students.length === 0 && <p style={s.empty}>No students yet.</p>}
          {students.map((st) => (
            <div key={st.id} style={s.card}>
              <div style={{ fontWeight: 700, color: '#1e1b4b' }}>{st.name || 'Student'}</div>
              <div style={{ fontSize: 13, color: '#64748b' }}>{st.email}</div>
              <div style={{ marginTop: 6, fontSize: 13, fontWeight: 600, color: '#15803d' }}>
                Tokens: {st.tokens ?? 0}
              </div>
              {(st.phone || st.favouriteSubject || st.address) && (
                <div style={{ marginTop: 6, fontSize: 12, color: '#475569', borderTop: '1px solid #f1f5f9', paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {st.phone && <div>📞 {st.phone}</div>}
                  {st.favouriteSubject && <div>★ Fav Subject: {st.favouriteSubject}</div>}
                  {st.address && <div>📍 {st.address}</div>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {section === 'results' && (
        <div style={s.list}>
          {results.length === 0 && <p style={s.empty}>No exam results yet.</p>}
          {results.map((r) => (
            <div key={r.id} style={s.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <strong style={{ color: '#1e1b4b' }}>{r.userName || 'Student'}</strong>
                <strong style={{ color: '#15803d' }}>{r.score} / {r.total}</strong>
              </div>
              <div style={{ fontSize: 13, color: '#475569', marginTop: 2 }}>{r.examTitle}</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                Correct: {r.correct} | Wrong: {r.wrong} | Tokens: +{r.earnedTokens ?? 0}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button style={s.secondaryBtn} onClick={() => setExpandedResult(expandedResult === r.id ? null : r.id)}>
                  {expandedResult === r.id ? 'Hide Mistakes' : `Mistakes (${r.mistakes?.length || 0})`}
                </button>
                <button style={s.dangerBtn} onClick={() => hideResultForAdmin(r.id)}>Delete (Admin Only)</button>
              </div>
              {expandedResult === r.id && (
                <div style={{ marginTop: 10, borderTop: '1px solid #e2e8f0', paddingTop: 8 }}>
                  {(!r.mistakes || r.mistakes.length === 0) ? (
                    <div style={{ fontSize: 12, color: '#15803d' }}>No mistakes recorded!</div>
                  ) : (
                    r.mistakes.map((m, idx) => (
                      <div key={idx} style={{ fontSize: 12, marginBottom: 8, background: '#fef2f2', padding: 8, borderRadius: 8 }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>Q{m.qNum}. {m.question}</div>
                        <div style={{ color: '#b91c1c' }}>Picked: {m.pickedText}</div>
                        <div style={{ color: '#15803d', fontWeight: 600 }}>Correct: {m.correctText}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {section === 'leaderboard' && (
        <div style={s.list}>
          <div style={s.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontWeight: 700, color: '#1e1b4b' }}>Status: {showLeaderboard ? 'Shown' : 'Hidden'}</span>
              <button style={showLeaderboard ? s.secondaryBtn : s.primaryBtn} onClick={() => saveLbConfig({ visible: !showLeaderboard })}>
                {showLeaderboard ? 'Hide' : 'Show'}
              </button>
            </div>
            <label style={s.label}>Show Results For Exam</label>
            <select style={s.input} value={lbExamId} onChange={(e) => setLbExamId(e.target.value)}>
              <option value="all">All Exams</option>
              {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.title}</option>)}
            </select>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
              <div>
                <label style={s.label}>Publish Date & Time (Optional)</label>
                <input type="datetime-local" style={{ ...s.input, maxWidth: "100%", minWidth: 0 }} value={lbPublishAt} onChange={(e) => setLbPublishAt(e.target.value)} />
              </div>
              <div>
                <label style={s.label}>Removal Date & Time (Optional)</label>
                <input type="datetime-local" style={{ ...s.input, maxWidth: "100%", minWidth: 0 }} value={lbRemoveAt} onChange={(e) => setLbRemoveAt(e.target.value)} />
              </div>
            </div>
            <button style={{ ...s.primaryBtn, width: '100%', marginTop: 4 }} onClick={() => saveLbConfig()}>
              Save Leaderboard Settings
            </button>
          </div>
          {leaderboard.length === 0 && <p style={s.empty}>No leaderboard entries yet.</p>}
          {leaderboard.map((lb, idx) => (
            <div key={lb.id} style={{ ...s.card, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 700, color: '#1e1b4b' }}>#{idx + 1} {lb.userName}</div>
                <div style={{ fontSize: 12, color: '#64748b' }}>{lb.examTitle} • Score: {lb.score}</div>
              </div>
              <button style={s.dangerBtn} onClick={() => deleteLeaderboardEntry(lb.id)}>Delete</button>
            </div>
          ))}
        </div>
      )}

      {section === 'viewExams' && (
        <div style={s.list}>
          <button style={s.primaryBtn} onClick={startNewExam}>+ Create New Exam</button>
          {exams.length === 0 && <p style={s.empty}>No exams created yet.</p>}
          {exams.map((ex) => (
            <div key={ex.id} style={s.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ color: '#1e1b4b', fontSize: 16 }}>{ex.title}</strong>
                <span style={ex.isVip ? s.vipBadge : s.normalBadge}>
                  {ex.isVip ? `VIP (${ex.vipCost || 0}🪙)` : 'Normal'}
                </span>
              </div>
              <div style={{ fontSize: 13, color: '#64748b', marginTop: 6 }}>
                {ex.subject || 'General'} • {ex.questionCount || ex.questions?.length || 0} Qs • {ex.duration} min • Max: {ex.tokenReward ?? 0}🪙
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button style={s.secondaryBtn} onClick={() => startEditExam(ex)}>Edit</button>
                <button style={s.dangerBtn} onClick={() => deleteExam(ex.id)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {section === 'createExam' && (
        <div style={s.list}>
          <div style={s.card}>
            <label style={s.label}>Exam Name</label>
            <input style={s.input} placeholder="Enter exam name..." value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />

            <label style={s.label}>Subject / Class Tag</label>
            <input style={s.input} placeholder="e.g., English, History, Class 8..." value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />

            <div style={s.radioRow}>
              <label style={{ ...s.radioPill, ...(form.isVip ? s.radioVipActive : {}) }}>
                <input type="radio" name="examType" checked={form.isVip} onChange={() => setForm({ ...form, isVip: true })} />
                <span>VIP</span>
              </label>
              <label style={{ ...s.radioPill, ...(!form.isVip ? s.radioNormalActive : {}) }}>
                <input type="radio" name="examType" checked={!form.isVip} onChange={() => setForm({ ...form, isVip: false })} />
                <span>Normal</span>
              </label>
            </div>

            {form.isVip && (
              <div style={{ marginTop: 10 }}>
                <label style={s.label}>VIP Unlock Cost (Tokens)</label>
                <input type="number" style={s.input} value={form.vipCost} onChange={(e) => setForm({ ...form, vipCost: e.target.value })} />
              </div>
            )}

            <div style={s.grid2}>
              <div>
                <label style={s.label}>Time (Min)</label>
                <input type="number" style={s.input} value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} />
              </div>
              <div>
                <label style={s.label}>Total Mark (Auto)</label>
                <input style={{ ...s.input, background: '#f1f5f9', fontWeight: 700 }} value={totalMarks} readOnly />
              </div>
              <div>
                <label style={s.label}>Mark Per Q</label>
                <input type="number" step="0.5" style={s.input} value={form.marksPerCorrect} onChange={(e) => setForm({ ...form, marksPerCorrect: e.target.value })} />
              </div>
              <div>
                <label style={s.label}>Negative</label>
                <input type="number" step="0.25" style={s.input} value={form.negativeMarks} onChange={(e) => setForm({ ...form, negativeMarks: e.target.value })} />
              </div>
              <div>
                <label style={s.label}>Attempt Time (0=∞)</label>
                <input type="number" style={s.input} value={form.maxAttempts} onChange={(e) => setForm({ ...form, maxAttempts: e.target.value })} />
              </div>
              <div>
                <label style={s.label}>Give Token (1st %)</label>
                <input type="number" style={s.input} value={form.tokenReward} onChange={(e) => setForm({ ...form, tokenReward: e.target.value })} />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10, paddingTop: 10, borderTop: '1px solid #e2e8f0' }}>
              <label style={s.checkRow}>
                <input type="checkbox" checked={form.shuffleQuestions} onChange={(e) => setForm({ ...form, shuffleQuestions: e.target.checked })} />
                <span>Shuffle Questions Order (Anti-Cheat)</span>
              </label>
              <label style={s.checkRow}>
                <input type="checkbox" checked={form.shuffleOptions} onChange={(e) => setForm({ ...form, shuffleOptions: e.target.checked })} />
                <span>Shuffle A/B/C/D Options (Anti-Cheat)</span>
              </label>
            </div>

            <div style={s.grid2}>
              <div>
                <label style={s.label}>Start Time (Optional)</label>
                <input type="datetime-local" style={s.input} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
              </div>
              <div>
                <label style={s.label}>End Time (Optional)</label>
                <input type="datetime-local" style={s.input} value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
              </div>
            </div>
          </div>

          <button style={s.bulkBtn} onClick={() => setBulkOpen(!bulkOpen)}>
            Bulk Ques {bulkOpen ? '↑' : '↓'}
          </button>

          {bulkOpen && (
            <div style={s.card}>
              <div style={{ fontSize: 12, color: '#475569', marginBottom: 6 }}>
                Paste questions using <b>Q:, A:, B:, C:, D:, Ans:, Reason:</b> (blank line between questions):
              </div>
              <textarea
                rows={7}
                style={{ ...s.input, fontFamily: 'monospace', fontSize: 12 }}
                placeholder={`Q: I have ___ umbrella.\nA: a\nB: an\nC: the\nD: no article\nAns: B\nReason: Use an before a vowel sound.`}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
              />
              <button style={{ ...s.primaryBtn, marginTop: 8, width: '100%' }} onClick={handleBulkAdd}>
                Add All Questions
              </button>
            </div>
          )}

          <div style={{ fontWeight: 700, color: '#1e1b4b', fontSize: 16, marginTop: 4 }}>
            Add Question ({questions.length})
          </div>

          {questions.map((q, qIdx) => (
            <div key={qIdx} style={s.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ color: '#312e81' }}>{qIdx + 1}.</strong>
                {questions.length > 1 && (
                  <button style={s.dangerBtn} onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}>
                    Remove
                  </button>
                )}
              </div>
              <input style={s.input} placeholder={`Question ${qIdx + 1}...`} value={q.text} onChange={(e) => updateQ(qIdx, { text: e.target.value })} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                {['A', 'B', 'C', 'D'].map((letter, optIdx) => (
                  <div key={letter} style={s.optRow}>
                    <input
                      type="radio"
                      name={`correct_${qIdx}`}
                      checked={q.correctIndex === optIdx}
                      onChange={() => updateQ(qIdx, { correctIndex: optIdx })}
                      style={{ width: 18, height: 18, accentColor: '#15803d' }}
                    />
                    <strong style={{ width: 18, color: q.correctIndex === optIdx ? '#15803d' : '#475569' }}>{letter}</strong>
                    <input
                      style={{ ...s.input, marginBottom: 0, flex: 1 }}
                      placeholder={`Option ${letter}`}
                      value={q.options[optIdx]}
                      onChange={(e) => updateOpt(qIdx, optIdx, e.target.value)}
                    />
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 10 }}>
                <label style={s.label}>Image URL (Optional):</label>
                <input style={s.input} placeholder="Paste image link (https://...)" value={q.imageUrl || ''} onChange={(e) => updateQ(qIdx, { imageUrl: e.target.value })} />
                {q.imageUrl && (
                  <img src={q.imageUrl} alt="Preview" style={{ width: '100%', maxHeight: 140, objectFit: 'contain', borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 6 }} />
                )}
              </div>
              <div style={{ marginTop: 10 }}>
                <label style={s.label}>Reason:</label>
                <input style={s.input} placeholder="Optional explanation..." value={q.explanation} onChange={(e) => updateQ(qIdx, { explanation: e.target.value })} />
              </div>
            </div>
          ))}

          <button style={s.secondaryBtn} onClick={() => setQuestions((prev) => [...prev, EMPTY_Q()])}>
            + Add Another Question
          </button>

          <button style={{ ...s.primaryBtn, padding: '14px', fontSize: 16 }} disabled={saving} onClick={saveExam}>
            {saving ? 'Saving...' : editingId ? 'Update Exam' : 'Publish Exam'}
          </button>
        </div>
      )}
    </div>
  );
}

const s = {
  page: { padding: 14, maxWidth: 640, margin: '0 auto', background: '#f8fafc', minHeight: '100vh', paddingBottom: 90 },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  title: { margin: 0, fontSize: 20, color: '#1e1b4b', fontWeight: 800 },
  backBtn: { background: '#e0e7ff', color: '#312e81', border: 'none', borderRadius: 8, padding: '6px 10px', fontWeight: 700 },
  logoutBtn: { background: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: 8, padding: '6px 10px', fontWeight: 700, fontSize: 12 },
  menuCard: { background: '#fff', borderRadius: 14, padding: 12, boxShadow: '0 2px 10px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', gap: 8 },
  menuItem: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, fontSize: 16, fontWeight: 700, color: '#1e1b4b', textAlign: 'left' },
  subMenu: { display: 'flex', flexDirection: 'column', gap: 6, paddingLeft: 20, marginTop: -2 },
  subItem: { padding: '12px', background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 10, fontSize: 15, fontWeight: 700, color: '#312e81', textAlign: 'left' },
  subCount: { color: '#6366f1', fontWeight: 600 },
  badge: { background: '#e0e7ff', color: '#312e81', padding: '2px 8px', borderRadius: 99, fontSize: 12, fontWeight: 700 },
  list: { display: 'flex', flexDirection: 'column', gap: 12 },
  card: { background: '#fff', borderRadius: 12, padding: 14, border: '1px solid #e2e8f0', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' },
  label: { display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 },
  input: { width: '100%', boxSizing: 'border-box', padding: '10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14, marginBottom: 6, background: '#fff', color: '#0f172a' },
  radioRow: { display: 'flex', gap: 12, marginTop: 8 },
  radioPill: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '10px', borderRadius: 10, border: '1px solid #cbd5e1', fontWeight: 700, color: '#334155', background: '#f8fafc' },
  radioVipActive: { background: '#fef3c7', borderColor: '#f59e0b', color: '#92400e' },
  radioNormalActive: { background: '#e0e7ff', borderColor: '#4f46e5', color: '#312e81' },
  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 },
  checkRow: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#334155' },
  bulkBtn: { background: '#312e81', color: '#fff', border: 'none', borderRadius: 10, padding: '12px', fontWeight: 700, fontSize: 15 },
  optRow: { display: 'flex', alignItems: 'center', gap: 8 },
  primaryBtn: { background: '#15803d', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 14px', fontWeight: 700, fontSize: 14 },
  secondaryBtn: { background: '#e0e7ff', color: '#312e81', border: 'none', borderRadius: 10, padding: '10px 14px', fontWeight: 700, fontSize: 14 },
  dangerBtn: { background: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: 8, padding: '6px 10px', fontWeight: 700, fontSize: 12 },
  vipBadge: { background: '#fef3c7', color: '#92400e', padding: '3px 8px', borderRadius: 99, fontSize: 12, fontWeight: 700 },
  normalBadge: { background: '#e0e7ff', color: '#312e81', padding: '3px 8px', borderRadius: 99, fontSize: 12, fontWeight: 700 },
  empty: { textAlign: 'center', color: '#64748b', padding: 20 },
};
