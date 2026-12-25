'use client';

import React, { useState } from 'react';
import { usePortfolio } from '@/lib/portfolio-context';
import { ArrowLeft, ArrowRight, ShieldCheck, AlertCircle, Eye, EyeOff, KeyRound } from 'lucide-react';

interface StudioLoginProps {
  onSuccess: () => void;
  onExit: () => void;
}

export function StudioLogin({ onSuccess, onExit }: StudioLoginProps) {
  const { loginStudioAdmin } = usePortfolio();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [recovery, setRecovery] = useState(false);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError('');
    if (!username.trim() || !password) {
      setError('Enter both your username and password.');
      return;
    }
    setLoading(true);
    try {
      const result = await loginStudioAdmin(username.trim(), password, rememberMe);
      if (result.success) onSuccess();
      else setError(result.error || 'Incorrect username or password. Please try again.');
    } catch {
      setError('Unable to connect to Studio authentication. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function changeMode(next: boolean) {
    setError('');
    setRecovery(next);
  }

  return (
    <main className="studio-auth-page">
      <div className="studio-auth-container">
        <header className="studio-auth-top">
          <button type="button" onClick={onExit} className="studio-auth-link"><ArrowLeft size={17}/> Return to Portfolio</button>
          <span className="studio-auth-private"><ShieldCheck size={16}/> Private Studio</span>
        </header>
        <section className="studio-auth-card" aria-labelledby="studio-auth-title">
          <div className="studio-auth-intro">
            <span className="studio-auth-symbol">{recovery ? <KeyRound size={27}/> : <ShieldCheck size={27}/>}</span>
            <h1 id="studio-auth-title">{recovery ? 'Account recovery' : 'Lokesh Portfolio Studio'}</h1>
            <p>{recovery ? 'Recover access securely through your database owner account.' : 'Sign in to manage your portfolio.'}</p>
          </div>
          {recovery ? (
            <div className="studio-auth-recovery">
              <div className="studio-auth-notice" role="status">
                <AlertCircle size={20}/>
                <div><strong>Email recovery is not configured</strong><p>No OTP has been sent. This Studio uses a private username and password. An email delivery service and verified server-side recovery must be configured before email reset can work.</p></div>
              </div>
              <p>If you own the Supabase project, reset your Studio credentials using its authenticated dashboard. Otherwise, contact the project owner. Never share a password or service key.</p>
              <button className="studio-auth-primary" type="button" onClick={() => changeMode(false)}><ArrowLeft size={17}/> Back to sign in</button>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="studio-auth-form" noValidate>
              {error && <div className="studio-auth-error" role="alert" aria-live="assertive"><AlertCircle size={20}/><div><strong>Sign-in failed</strong><p>{error}</p></div></div>}
              <div className="studio-auth-field">
                <label htmlFor="studio-username">Administrator username</label>
                <input id="studio-username" autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} placeholder="Enter your username" required disabled={loading}/>
              </div>
              <div className="studio-auth-field">
                <div className="studio-auth-label-row"><label htmlFor="studio-password">Password</label><button className="studio-auth-link" type="button" onClick={() => changeMode(true)} disabled={loading}>Forgot password?</button></div>
                <div className="studio-auth-password">
                  <input id="studio-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" required disabled={loading}/>
                  <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button>
                </div>
              </div>
              <label className="studio-auth-remember"><input type="checkbox" checked={rememberMe} onChange={event => setRememberMe(event.target.checked)} disabled={loading}/> Keep me signed in on this device</label>
              <button className="studio-auth-primary" type="submit" disabled={loading}>{loading ? 'Verifying credentials…' : <>Sign in to Studio <ArrowRight size={18}/></>}</button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
