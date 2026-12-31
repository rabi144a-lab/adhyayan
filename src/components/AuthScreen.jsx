import React, { useState } from "react";
import { auth, db } from "../firebase";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { BookOpen, Mail, Lock, User, ArrowRight } from "lucide-react";

export default function AuthScreen({ theme }) {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        if (!name.trim()) throw new Error("Please enter your full name.");
        const cred = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        await setDoc(doc(db, "users", cred.user.uid), {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          tokens: 0,
          unlockedVipExams: [],
          attemptedExams: [],
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      setError(err.message.replace("Firebase: ", ""));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`min-h-screen flex items-center justify-center p-5 ${theme.bg} ${theme.text}`}>
      <div className={`w-full max-w-md rounded-3xl border p-7 shadow-2xl backdrop-blur-xl ${theme.card}`}>
        <div className="flex flex-col items-center text-center mb-7">
          <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${theme.gradient} flex items-center justify-center shadow-lg mb-4`}>
            <BookOpen className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Adhyayan</h1>
          <p className={`text-sm mt-1 ${theme.muted}`}>
            {isLogin ? "Sign in to continue your mock tests" : "Create your student account"}
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-500/15 border border-red-500/30 px-4 py-3 text-xs text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div className="relative">
              <User className={`w-4 h-4 absolute left-4 top-3.5 ${theme.muted}`} />
              <input
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className={`w-full rounded-2xl border pl-11 pr-4 py-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500/50 ${theme.surface}`}
              />
            </div>
          )}

          <div className="relative">
            <Mail className={`w-4 h-4 absolute left-4 top-3.5 ${theme.muted}`} />
            <input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={`w-full rounded-2xl border pl-11 pr-4 py-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500/50 ${theme.surface}`}
            />
          </div>

          <div className="relative">
            <Lock className={`w-4 h-4 absolute left-4 top-3.5 ${theme.muted}`} />
            <input
              type="password"
              placeholder="Password (min 6 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className={`w-full rounded-2xl border pl-11 pr-4 py-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500/50 ${theme.surface}`}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full rounded-2xl py-3.5 text-sm font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] ${theme.accent} disabled:opacity-50`}
          >
            {loading ? "Please wait..." : isLogin ? "Sign In" : "Create Account"}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setError("");
            }}
            className={`text-xs font-medium hover:underline ${theme.muted}`}
          >
            {isLogin ? "New to Adhyayan? Create an account" : "Already have an account? Sign in"}
          </button>
        </div>
      </div>
    </div>
  );
}
