"use client";

import { useAuth } from "@/contexts/AuthContext";
import Image from "next/image";
import { useState } from "react";

type View = "login" | "forgot" | "reset";

export default function LoginForm() {
  const { login, loading } = useAuth();

  // ── Login state ──────────────────────────────────────────────────────────
  const [formData, setFormData] = useState({ username: "", password: "" });
  const [loginError, setLoginError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // ── Forgot / Reset state ─────────────────────────────────────────────────
  const [view, setView] = useState<View>("login");
  const [forgotInput, setForgotInput] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState("");
  const [resetCode, setResetCode] = useState(""); // returned from API, shown to user
  const [resetUsername, setResetUsername] = useState(""); // pre-fill username on reset form

  const [codeInput, setCodeInput] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPw, setShowNewPw] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetSuccess, setResetSuccess] = useState("");

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    if (!formData.username || !formData.password) {
      setLoginError("Please enter both username/email and password");
      return;
    }
    const ok = await login(formData.username, formData.password, rememberMe);
    if (!ok) setLoginError("Invalid username/email or password");
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError("");
    if (!forgotInput.trim()) { setForgotError("Please enter your username or email."); return; }
    setForgotLoading(true);
    try {
      const res  = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usernameOrEmail: forgotInput.trim() }),
      });
      const data = await res.json();
      if (data.success && data.resetCode) {
        setResetCode(data.resetCode);
        setResetUsername(data.username || forgotInput.trim());
        setView("reset");
      } else if (data.success) {
        // Account not found — show generic message, don't reveal
        setForgotError("If that account exists, a reset code has been generated. Contact your admin.");
      } else {
        setForgotError(data.error || "Something went wrong.");
      }
    } catch { setForgotError("Network error. Please try again."); }
    finally  { setForgotLoading(false); }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(""); setResetSuccess("");
    if (!codeInput.trim()) { setResetError("Please enter the reset code."); return; }
    if (newPassword.length < 6) { setResetError("Password must be at least 6 characters."); return; }
    if (newPassword !== confirmPassword) { setResetError("Passwords do not match."); return; }
    setResetLoading(true);
    try {
      const res  = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usernameOrEmail: resetUsername, resetCode: codeInput.trim(), newPassword }),
      });
      const data = await res.json();
      if (data.success) {
        setResetSuccess("Password reset successfully! Redirecting to sign in…");
        setTimeout(() => {
          setView("login");
          setResetCode(""); setCodeInput(""); setNewPassword(""); setConfirmPassword("");
          setResetSuccess(""); setForgotInput(""); setResetUsername("");
        }, 2000);
      } else {
        setResetError(data.error || "Something went wrong.");
      }
    } catch { setResetError("Network error. Please try again."); }
    finally  { setResetLoading(false); }
  };

  // ── Shared card wrapper ───────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center px-4 relative">
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-10"
        style={{ backgroundImage: "url(/section-bg.png)" }}
      />

      <div className="w-full max-w-md relative z-10">
        <div className="bg-white/50 rounded-2xl p-8 shadow-[8px_8px_16px_rgba(163,177,198,0.6),-8px_-8px_16px_rgba(255,255,255,0.5)] border border-gray-100">

          {/* Logo */}
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <Image src="/metalogics-logo.svg" alt="Metalogics" width={56} height={56} className="h-14 w-14" priority />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-1">
              {view === "login" ? "Welcome to Metalogics" : view === "forgot" ? "Reset Password" : "Set New Password"}
            </h1>
            <p className="text-sm text-gray-500">
              {view === "login" ? "Project Management" : view === "forgot" ? "Enter your username or email" : "Enter the code and your new password"}
            </p>
          </div>

          {/* ── LOGIN FORM ── */}
          {view === "login" && (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label htmlFor="username" className="block text-sm font-medium text-gray-700 mb-2">
                  Username or Email
                </label>
                <div className="relative">
                  <input
                    type="text" name="username" id="username"
                    value={formData.username}
                    onChange={e => setFormData(p => ({ ...p, username: e.target.value }))}
                    className="w-full px-4 py-3 pr-10 bg-gray-50 border border-gray-200 text-gray-900 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                    placeholder="Enter username or email"
                    disabled={loading} required
                  />
                  <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                    <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="password" className="block text-sm font-medium text-gray-700">Password</label>
                  <button
                    type="button"
                    onClick={() => { setView("forgot"); setForgotError(""); setForgotInput(formData.username); }}
                    className="text-xs text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password" id="password"
                    value={formData.password}
                    onChange={e => setFormData(p => ({ ...p, password: e.target.value }))}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 text-gray-900 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all pr-12"
                    placeholder="Enter password"
                    disabled={loading} required
                  />
                  <button type="button" onClick={() => setShowPassword(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors" tabIndex={-1}>
                    {showPassword ? (
                      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                      </svg>
                    ) : (
                      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)}
                  disabled={loading} className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                <span className="text-sm text-gray-600">Remember me</span>
              </label>

              {loginError && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <p className="text-red-700 text-sm">{loginError}</p>
                </div>
              )}

              <button type="submit" disabled={loading}
                className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-medium rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors">
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Signing in...
                  </span>
                ) : "Sign In"}
              </button>
            </form>
          )}

          {/* ── FORGOT PASSWORD FORM ── */}
          {view === "forgot" && (
            <form onSubmit={handleForgot} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Username or Email</label>
                <input
                  type="text" value={forgotInput}
                  onChange={e => setForgotInput(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 text-gray-900 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  placeholder="Enter your username or email"
                  disabled={forgotLoading} required autoFocus
                />
              </div>

              {forgotError && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <p className="text-red-700 text-sm">{forgotError}</p>
                </div>
              )}

              <button type="submit" disabled={forgotLoading}
                className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-medium rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors">
                {forgotLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Generating code...
                  </span>
                ) : "Generate Reset Code"}
              </button>

              <button type="button" onClick={() => { setView("login"); setForgotError(""); }}
                className="w-full py-2 text-sm text-gray-500 hover:text-gray-700 transition-colors">
                ← Back to sign in
              </button>
            </form>
          )}

          {/* ── RESET PASSWORD FORM ── */}
          {view === "reset" && (
            <form onSubmit={handleReset} className="space-y-5">
              {/* Show the code prominently */}
              {resetCode && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-center">
                  <p className="text-xs text-blue-600 font-medium mb-1">Your reset code (valid 30 minutes)</p>
                  <p className="text-3xl font-bold font-mono tracking-[0.3em] text-blue-700">{resetCode}</p>
                  <p className="text-xs text-blue-500 mt-1">Copy this code into the field below</p>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Reset Code</label>
                <input
                  type="text" value={codeInput}
                  onChange={e => setCodeInput(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 text-gray-900 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all font-mono tracking-widest text-center text-lg"
                  placeholder="000000"
                  maxLength={6} disabled={resetLoading} required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">New Password</label>
                <div className="relative">
                  <input
                    type={showNewPw ? "text" : "password"}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="w-full px-4 py-3 pr-12 bg-gray-50 border border-gray-200 text-gray-900 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                    placeholder="Min. 6 characters"
                    disabled={resetLoading} required minLength={6}
                  />
                  <button type="button" onClick={() => setShowNewPw(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600" tabIndex={-1}>
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      {showNewPw
                        ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                        : <><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></>
                      }
                    </svg>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Confirm New Password</label>
                <input
                  type={showNewPw ? "text" : "password"}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 text-gray-900 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  placeholder="Re-enter new password"
                  disabled={resetLoading} required minLength={6}
                />
              </div>

              {resetError && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <p className="text-red-700 text-sm">{resetError}</p>
                </div>
              )}
              {resetSuccess && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                  <p className="text-green-700 text-sm">{resetSuccess}</p>
                </div>
              )}

              <button type="submit" disabled={resetLoading || !!resetSuccess}
                className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-medium rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors">
                {resetLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Resetting...
                  </span>
                ) : "Reset Password"}
              </button>

              <button type="button" onClick={() => { setView("forgot"); setResetError(""); setCodeInput(""); setNewPassword(""); setConfirmPassword(""); }}
                className="w-full py-2 text-sm text-gray-500 hover:text-gray-700 transition-colors">
                ← Request a new code
              </button>
            </form>
          )}

          <div className="mt-6 text-center">
            <p className="text-xs text-gray-400">&copy; Copyright Metalogics 2026</p>
          </div>
        </div>
      </div>
    </div>
  );
}
