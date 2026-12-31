import React, { useState, useEffect, useRef } from 'react';
import { db, auth } from '../firebase';
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc, doc, setDoc, serverTimestamp,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';

const DEFAULT_EXAM = {
  title: '', subject: 'General Studies', description: '',
  instructions: '1. Read each question carefully before selecting an option.\n2. You can navigate freely between questions before submitting.',
  duration: 15, marksPerCorrect: 2, negativeMarks: 0.5, difficulty: 'Medium',
  accessMode: 'Public (Discoverable)', maxAttempts: 5, unlimitedAttempts: true, tokenReward: 10, vipCost: 20,
  randomizeQuestions: false, randomizeOptions: false, enableAnswerReview: true,
  showLeaderboard: true, featuredOnHome: false,
};

const EMPTY_Q = () => ({ text: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' });

export default function AdminPanel({ onSignOut }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(DEFAULT_EXAM);
  const [questions, setQuestions] = useState([EMPTY_Q()]);
  const csvInputRef = useRef(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [eS, uS, rS] = await Promise.all([
        getDocs(collection(db, 'exams')),
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'results')),
      ]);
      setExams(eS.docs.map((d) => ({ id: d.id, ...d.data() })));
      setStudents(uS.docs.map((d) => ({ id: d.id, ...d.data() })));
      setResults(rS.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadData(); }, []);

  const handleSignOut = async () => (onSignOut ? onSignOut() : signOut(auth));
  const startNewExam = () => { setEditingId(null); setForm(DEFAULT_EXAM); setQuestions([EMPTY_Q()]); setActiveTab('editor'); };
  const editExam = (ex) => { setEditingId(ex.id); setForm({ ...DEFAULT_EXAM, ...ex }); setQuestions(ex.questions?.length ? ex.questions : [EMPTY_Q()]); setActiveTab('editor'); };
  const deleteExam = async (id) => { if (!window.confirm('Delete this exam?')) return; await deleteDoc(doc(db, 'exams', id)); loadData(); };
  const updateQ = (i, k, v) => setQuestions((p) => p.map((q, idx) => (idx === i ? { ...q, [k]: v } : q)));
  const updateOpt = (qi, oi, v) => setQuestions((p) => p.map((q, i) => (i === qi ? { ...q, options: q.options.map((o, j) => (j === oi ? v : o)) } : q)));
  const moveQ = (i, d) => { const t = i + d; if (t < 0 || t >= questions.length) return; setQuestions((p) => { const c = [...p]; [c[i], c[t]] = [c[t], c[i]]; return c; }); };
  const removeQ = (i) => { if (questions.length > 1) setQuestions((p) => p.filter((_, idx) => idx !== i)); };

  const handleCsv = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const lines = String(ev.target.result || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const parsed = [];
      const map = { a: 0, b: 1, c: 2, d: 3, '0': 0, '1': 1, '2': 2, '3': 3 };
      lines.forEach((line, i) => {
        const c = line.split(',').map((x) => x.trim().replace(/^"|"$/g, ''));
        if (c.length < 6 || (i === 0 && c[0].toLowerCase().includes('question'))) return;
        parsed.push({ text: c[0], options: [c[1], c[2], c[3], c[4]], correctIndex: map[c[5].toLowerCase()] ?? 0, explanation: c[6] || '' });
      });
      if (parsed.length) {
        setQuestions((p) => (p.length === 1 && !p[0].text ? parsed : [...p, ...parsed]));
        alert(`Imported ${parsed.length} questions.`);
      } else alert('CSV format: Question,A,B,C,D,Answer(A-D),Explanation');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const saveExam = async () => {
    if (!form.title.trim()) return alert('Enter an Examination Title.');
    setSaving(true);
    try {
      const slug = form.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const payload = {
        ...form, slug, duration: Number(form.duration) || 15, marksPerCorrect: Number(form.marksPerCorrect) || 1,
        negativeMarks: Number(form.negativeMarks) || 0, maxAttempts: Number(form.maxAttempts) || 1, tokenReward: Number(form.tokenReward) || 0, vipCost: Number(form.vipCost) || 0, isVip: form.accessMode.startsWith("VIP"),
        questions: questions.map(({ text, options }) => ({ text, options })),
        questionCount: questions.length, updatedAt: serverTimestamp(),
      };
      let examId = editingId;
      if (editingId) await updateDoc(doc(db, 'exams', editingId), payload);
      else examId = (await addDoc(collection(db, 'exams'), { ...payload, createdAt: serverTimestamp() })).id;
      await setDoc(doc(db, 'exam_keys', examId), {
        examId, answerKeys: questions.map(({ correctIndex, explanation }) => ({ correctIndex, explanation })), updatedAt: serverTimestamp(),
      });
      alert(editingId ? 'Examination updated!' : 'Examination published!');
      await loadData();
      setActiveTab('exams');
    } catch (err) { alert('Error: ' + err.message); }
    finally { setSaving(false); }
  };
  const avgScore = results.length
    ? (results.reduce((a, r) => a + (Number(r.percentage) || 0), 0) / results.length).toFixed(1)
    : '0.0';
  const counts = results.reduce((acc, r) => { const k = r.examId || r.examTitle; acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  const mostAttempted = [...exams].map((ex) => ({ ...ex, attempts: counts[ex.id] || counts[ex.title] || 0 })).sort((a, b) => b.attempts - a.attempts);

  return (
    <div style={s.page}>
      <div style={s.actionRow}>
        <button style={s.primaryBtn} onClick={startNewExam}>+ Create New Examination</button>
        <button style={s.signOutBtn} onClick={handleSignOut}>↪ Sign Out</button>
      </div>

      <div style={s.card}>
        <div style={s.tabWrap}>
          {[['overview', 'Overview'], ['exams', `Examinations (${exams.length})`], ['editor', 'Exam & Question Editor'], ['students', `Students (${students.length})`], ['results', `Results (${results.length})`]].map(([k, l]) => (
            <button key={k} onClick={() => setActiveTab(k)} style={activeTab === k ? s.tabActive : s.tabBtn}>{l}</button>
          ))}
        </div>
      </div>

      {loading && <p style={s.muted}>Loading console data...</p>}

      {!loading && activeTab === 'overview' && (
        <>
          <div style={s.statsGrid}>
            <div style={s.statCard}><div style={s.statLabel}>Total Examinations</div><div style={s.statValue}>{exams.length}</div></div>
            <div style={s.statCard}><div style={s.statLabel}>Registered Students</div><div style={s.statValue}>{students.length}</div></div>
            <div style={s.statCard}><div style={s.statLabel}>Total Exam Attempts</div><div style={s.statValue}>{results.length}</div></div>
            <div style={s.statCard}><div style={s.statLabel}>Average Student Score</div><div style={{ ...s.statValue, color: '#144538' }}>{avgScore}%</div></div>
          </div>
          <div style={s.card}>
            <h3 style={s.sectionTitle}>Most Attempted Examinations</h3>
            {mostAttempted.length === 0 ? <p style={s.muted}>No examinations created yet.</p> : mostAttempted.map((ex) => (
              <div key={ex.id} style={s.listRow}>
                <div><div style={s.itemTitle}>{ex.title}</div><div style={s.itemSub}>{ex.subject || 'General'} · /test/{ex.slug || ex.id}</div></div>
                <div style={s.attemptBadge}>{ex.attempts} Attempts</div>
              </div>
            ))}
          </div>
        </>
      )}

      {!loading && activeTab === 'exams' && (
        <div style={s.card}>
          <h3 style={s.sectionTitle}>All Examinations ({exams.length})</h3>
          {exams.length === 0 ? <p style={s.muted}>No exams yet.</p> : exams.map((ex) => (
            <div key={ex.id} style={s.listRow}>
              <div><div style={s.itemTitle}>{ex.title}</div><div style={s.itemSub}>{ex.subject} · {ex.duration}m · {ex.questionCount || ex.questions?.length || 0} Qs</div></div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button style={s.smallBtn} onClick={() => editExam(ex)}>Edit</button>
                <button style={s.dangerBtn} onClick={() => deleteExam(ex.id)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && activeTab === 'editor' && (
        <>
          <div style={s.card}>
            <h3 style={s.sectionTitle}>{editingId ? 'Edit Examination' : 'Create New Examination'}</h3>
            <label style={s.label}>Examination Title</label>
            <input style={s.input} placeholder="e.g. Indian Economy & Fiscal Policy — Set 1" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <label style={s.label}>Subject Category</label>
            <input style={s.input} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
            <label style={s.label}>Description</label>
            <textarea style={{ ...s.input, minHeight: 65 }} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <label style={s.label}>Candidate Instructions</label>
            <textarea style={{ ...s.input, minHeight: 75 }} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
            <div style={s.twoCol}>
              <div><label style={s.label}>Duration (Mins)</label><input type="number" style={s.input} value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} /></div>
              <div><label style={s.label}>Marks / Correct</label><input type="number" style={s.input} value={form.marksPerCorrect} onChange={(e) => setForm({ ...form, marksPerCorrect: e.target.value })} /></div>
              <div><label style={s.label}>Negative Marks</label><input type="number" step="0.25" style={s.input} value={form.negativeMarks} onChange={(e) => setForm({ ...form, negativeMarks: e.target.value })} /></div>
              <div><label style={s.label}>Difficulty</label><select style={s.input} value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}><option>Easy</option><option>Medium</option><option>Hard</option></select></div>
              <div><label style={s.label}>Access Mode</label><select style={s.input} value={form.accessMode} onChange={(e) => setForm({ ...form, accessMode: e.target.value })}><option>Public (Discoverable)</option><option>VIP (Token Unlock)</option><option>Private (Link Only)</option></select></div>
              <div><label style={s.label}>Max Attempts</label><input type="number" style={{ ...s.input, opacity: form.unlimitedAttempts ? 0.5 : 1 }} disabled={form.unlimitedAttempts} value={form.maxAttempts} onChange={(e) => setForm({ ...form, maxAttempts: e.target.value })} /></div>
              <div><label style={s.label}>Token Reward (1st Attempt)</label><input type="number" style={s.input} value={form.tokenReward} onChange={(e) => setForm({ ...form, tokenReward: e.target.value })} /></div>
              <div><label style={s.label}>VIP Unlock Cost (Tokens)</label><input type="number" style={s.input} value={form.vipCost} onChange={(e) => setForm({ ...form, vipCost: e.target.value })} /></div>
            </div>
            <div style={s.checkGrid}>
              {[['unlimitedAttempts', 'Unlimited Attempts'], ['randomizeQuestions', 'Randomize Questions'], ['randomizeOptions', 'Randomize Options'], ['enableAnswerReview', 'Enable Answer Review'], ['showLeaderboard', 'Show Leaderboard'], ['featuredOnHome', 'Featured on Home']].map(([k, l]) => (
                <label key={k} style={s.checkLabel}><input type="checkbox" checked={Boolean(form[k])} onChange={(e) => setForm({ ...form, [k]: e.target.checked })} /><span>{l}</span></label>
              ))}
            </div>
          </div>
          <div style={s.card}>
            <h3 style={s.sectionTitle}>Questions & Private Answer Keys ({questions.length})</h3>
            <p style={s.muted}>Answer keys and explanations are stored separately and never sent to students before submission.</p>
            <div style={s.actionRow}>
              <input ref={csvInputRef} type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={handleCsv} />
              <button style={s.outlineBtn} onClick={() => csvInputRef.current?.click()}>↑ Bulk Import CSV</button>
              <button style={s.primaryBtn} onClick={() => setQuestions((p) => [...p, EMPTY_Q()])}>+ Add Question</button>
            </div>
            {questions.map((q, idx) => (
              <div key={idx} style={s.qCard}>
                <div style={s.qHeader}>
                  <strong>Question #{idx + 1}</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button style={s.iconBtn} onClick={() => moveQ(idx, -1)}>↑</button>
                    <button style={s.iconBtn} onClick={() => moveQ(idx, 1)}>↓</button>
                    <button style={s.trashBtn} onClick={() => removeQ(idx)}>🗑</button>
                  </div>
                </div>
                <textarea style={{ ...s.input, minHeight: 55 }} placeholder="Enter question text..." value={q.text} onChange={(e) => updateQ(idx, 'text', e.target.value)} />
                {['A', 'B', 'C', 'D'].map((l, oi) => (
                  <input key={l} style={s.input} placeholder={`Option ${l}`} value={q.options[oi] || ''} onChange={(e) => updateOpt(idx, oi, e.target.value)} />
                ))}
                <div style={s.twoCol}>
                  <div>
                    <label style={s.label}>Correct Answer</label>
                    <select style={s.input} value={q.correctIndex} onChange={(e) => updateQ(idx, 'correctIndex', Number(e.target.value))}>
                      <option value={0}>Option A</option><option value={1}>Option B</option><option value={2}>Option C</option><option value={3}>Option D</option>
                    </select>
                  </div>
                  <div>
                    <label style={s.label}>Explanation (Optional)</label>
                    <input style={s.input} placeholder="Why it is correct" value={q.explanation} onChange={(e) => updateQ(idx, 'explanation', e.target.value)} />
                  </div>
                </div>
              </div>
            ))}
            <button style={{ ...s.primaryBtn, width: '100%', marginTop: 12, padding: 14 }} disabled={saving} onClick={saveExam}>
              {saving ? 'Saving...' : editingId ? 'Update Examination' : 'Publish Examination'}
            </button>
          </div>
        </>
      )}

      {!loading && activeTab === 'students' && (
        <div style={s.card}>
          <h3 style={s.sectionTitle}>Registered Students ({students.length})</h3>
          {students.length === 0 ? <p style={s.muted}>No registered students yet.</p> : students.map((st) => (
            <div key={st.id} style={s.listRow}>
              <div><div style={s.itemTitle}>{st.name || st.displayName || 'Student'}</div><div style={s.itemSub}>{st.email}</div></div>
              <div style={s.attemptBadge}>{st.tokens ?? 0} Tokens</div>
            </div>
          ))}
        </div>
      )}

      {!loading && activeTab === 'results' && (
        <div style={s.card}>
          <h3 style={s.sectionTitle}>Student Results ({results.length})</h3>
          {results.length === 0 ? <p style={s.muted}>No exam attempts recorded yet.</p> : results.map((r) => (
            <div key={r.id} style={s.listRow}>
              <div><div style={s.itemTitle}>{r.examTitle || 'Exam'}</div><div style={s.itemSub}>{r.userEmail || r.studentName || 'Student'}</div></div>
              <div style={s.attemptBadge}>{r.score ?? 0} ({r.percentage ?? 0}%)</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const s = {
  page: { background: '#f7f6f1', minHeight: '100vh', padding: '14px 14px 90px', fontFamily: 'system-ui, sans-serif', color: '#1b2622' },
  actionRow: { display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' },
  primaryBtn: { background: '#144538', color: '#fff', border: 'none', borderRadius: 12, padding: '12px 18px', fontWeight: 600, fontSize: 14, cursor: 'pointer' },
  signOutBtn: { background: '#fff', color: '#b91c1c', border: '1px solid #f3d1d1', borderRadius: 12, padding: '12px 16px', fontWeight: 600, fontSize: 14, cursor: 'pointer' },
  outlineBtn: { background: '#fff', color: '#1b2622', border: '1px solid #d9d6cc', borderRadius: 12, padding: '12px 16px', fontWeight: 600, fontSize: 14, cursor: 'pointer' },
  card: { background: '#fff', border: '1px solid #e8e5dc', borderRadius: 16, padding: 16, marginBottom: 14 },
  tabWrap: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  tabBtn: { background: 'transparent', color: '#4b5551', border: 'none', borderRadius: 10, padding: '9px 14px', fontWeight: 600, fontSize: 14, cursor: 'pointer' },
  tabActive: { background: '#144538', color: '#fff', border: 'none', borderRadius: 10, padding: '9px 14px', fontWeight: 600, fontSize: 14, cursor: 'pointer' },
  statsGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 },
  statCard: { background: '#fff', border: '1px solid #e8e5dc', borderRadius: 16, padding: 16 },
  statLabel: { fontSize: 13, color: '#5a6661', marginBottom: 8 },
  statValue: { fontSize: 28, fontWeight: 700 },
  sectionTitle: { margin: '0 0 12px', fontSize: 18, fontWeight: 700 },
  muted: { color: '#5a6661', fontSize: 13, margin: '0 0 12px' },
  listRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #f0ede4', gap: 10 },
  itemTitle: { fontWeight: 600, fontSize: 15 },
  itemSub: { fontSize: 12, color: '#6b7571', marginTop: 2 },
  attemptBadge: { fontWeight: 600, color: '#144538', fontSize: 13, whiteSpace: 'nowrap' },
  label: { display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, marginTop: 10 },
  input: { width: '100%', boxSizing: 'border-box', background: '#f7f6f1', border: '1px solid #e0ddd3', borderRadius: 12, padding: '11px 12px', fontSize: 14, marginBottom: 6 },
  twoCol: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  checkGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14, paddingTop: 12, borderTop: '1px solid #f0ede4' },
  checkLabel: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 },
  qCard: { background: '#faf9f5', border: '1px solid #e8e5dc', borderRadius: 14, padding: 12, marginTop: 12 },
  qHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  iconBtn: { background: '#fff', border: '1px solid #ddd9ce', borderRadius: 8, padding: '4px 9px', cursor: 'pointer' },
  trashBtn: { background: '#fff5f5', color: '#b91c1c', border: '1px solid #f3d1d1', borderRadius: 8, padding: '4px 9px', cursor: 'pointer' },
  smallBtn: { background: '#f1efe8', border: 'none', borderRadius: 8, padding: '7px 12px', fontWeight: 600, fontSize: 13 },
  dangerBtn: { background: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: 8, padding: '7px 12px', fontWeight: 600, fontSize: 13 },
};
