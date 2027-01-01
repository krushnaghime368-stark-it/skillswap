import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import { authService } from '../services/authService';
import { Brand } from '../ui';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

const recoveryQuestions = [
  { value: 'first_pet', label: 'What was the name of your first pet?' },
  { value: 'first_school', label: 'What was the name of your first school?' },
  { value: 'birth_city', label: 'In what city were you born?' },
  { value: 'childhood_friend', label: 'What was the first name of your childhood best friend?' },
] as const;

export function AuthPage({
  initialMode = 'login',
  onPasswordResetDone,
}: {
  initialMode?: AuthMode;
  onPasswordResetDone?: () => void;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [recoveryQuestion, setRecoveryQuestion] = useState('');
  const [recoveryAnswer, setRecoveryAnswer] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);

    try {
      if (mode === 'login') {
        await authService.signIn(email, password);
      } else if (mode === 'register') {
        const data = await authService.signUp(email, password, fullName, recoveryQuestion, recoveryAnswer);
        if (!data.session) {
          setNotice('Account created! Please check your email to confirm your address, then sign in.');
          setMode('login');
        }
      } else if (mode === 'forgot') {
        if (password !== confirmPassword) throw new Error('Passwords do not match.');
        await authService.resetPasswordWithQuestion(email, recoveryQuestion, recoveryAnswer, password);
        setPassword('');
        setConfirmPassword('');
        setRecoveryAnswer('');
        setMode('login');
        setNotice('Your password has been updated. Sign in with your new password.');
      } else if (mode === 'reset') {
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        await authService.updatePassword(password);
        setNotice('Your password has been updated.');
        onPasswordResetDone?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function sendEmailReset() {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await authService.sendPasswordResetEmail(email);
      setNotice('Password reset link sent! Check your inbox and follow the link to set a new password.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const heading = {
    login: 'Sign in to SkillSwap',
    register: 'Create your account',
    forgot: 'Reset your password',
    reset: 'Set a new password',
  }[mode];

  const subtitle = {
    login: 'Welcome back. Enter your credentials to continue.',
    register: 'Start exchanging skills and scheduling sessions.',
    forgot: 'Answer your security question and choose a new password.',
    reset: 'Choose a strong new password for your account.',
  }[mode];

  const inputStyle = {
    width: '100%',
    boxSizing: 'border-box' as const,
    padding: '11px 14px 11px 40px',
    borderRadius: '10px',
    border: '1px solid var(--line)',
    fontSize: '0.92rem',
    color: 'var(--ink)',
    background: 'var(--surface)',
    outline: 'none',
  };

  return (
    <main
      className="auth-page"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        background: 'var(--surface-subtle)',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="panel"
        data-auth-card="true"
        style={{
          width: '100%',
          maxWidth: '420px',
          padding: '36px 32px',
          borderRadius: '11px',
          background: 'var(--surface)',
          boxShadow: 'var(--shadow-sm)',
          border: '1px solid var(--line)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '24px' }}>
          <Brand />
        </div>

        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <h1 style={{ fontSize: '1.375rem', fontWeight: 700, color: '#0f172a', margin: '0 0 6px', letterSpacing: '-0.025em' }}>
            {heading}
          </h1>
          <p style={{ fontSize: '0.88rem', color: '#64748b', margin: 0 }}>{subtitle}</p>
        </div>

        {!isSupabaseConfigured && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              padding: '12px 14px',
              borderRadius: '10px',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              fontSize: '0.84rem',
              lineHeight: 1.45,
              marginBottom: '18px',
            }}
          >
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>
              Supabase credentials are not configured yet. Add <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to <code>.env</code>.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {mode === 'register' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label htmlFor="auth-fullname" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155' }}>
                Full name
              </label>
              <div style={{ position: 'relative' }}>
                <User
                  size={17}
                  style={{
                    position: 'absolute',
                    left: '13px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#94a3b8',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  id="auth-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Priya Sharma"
                  autoComplete="name"
                  required
                  maxLength={60}
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          {(mode === 'register' || mode === 'forgot') && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label htmlFor="auth-recovery-question" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155' }}>
                  Security question
                </label>
                <select
                  id="auth-recovery-question"
                  value={recoveryQuestion}
                  onChange={(e) => {
                    setRecoveryQuestion(e.target.value);
                    if (error) setError('');
                  }}
                  required
                  style={{ ...inputStyle, padding: '11px 14px' }}
                >
                  <option value="" disabled>Choose a question</option>
                  {recoveryQuestions.map((question) => (
                    <option key={question.value} value={question.value}>{question.label}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label htmlFor="auth-recovery-answer" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155' }}>
                  Security answer
                </label>
                <input
                  id="auth-recovery-answer"
                  type="text"
                  value={recoveryAnswer}
                  onChange={(e) => {
                    setRecoveryAnswer(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Enter your answer"
                  autoComplete="off"
                  required
                  maxLength={100}
                  style={{ ...inputStyle, paddingLeft: '14px' }}
                />
              </div>
            </>
          )}

          {mode !== 'reset' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label htmlFor="auth-email" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155' }}>
                Email address
              </label>
              <div style={{ position: 'relative' }}>
                <Mail
                  size={17}
                  style={{
                    position: 'absolute',
                    left: '13px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#94a3b8',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="auth-password" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155' }}>
                  {mode === 'reset' || mode === 'forgot' ? 'New password' : 'Password'}
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError('');
                      setNotice('');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#2563eb',
                      cursor: 'pointer',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      padding: 0,
                    }}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div style={{ position: 'relative' }}>
                <Lock
                  size={17}
                  style={{
                    position: 'absolute',
                    left: '13px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#94a3b8',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={mode === 'login' ? 'Enter your password' : 'At least 8 characters'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={8}
                  maxLength={mode === 'register' || mode === 'forgot' ? 128 : undefined}
                  style={{ ...inputStyle, paddingRight: '42px' }}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '6px',
                    color: '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
          </div>

          {(mode === 'reset' || mode === 'forgot') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label htmlFor="auth-confirm" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155' }}>
                Confirm new password
              </label>
              <div style={{ position: 'relative' }}>
                <Lock
                  size={17}
                  style={{
                    position: 'absolute',
                    left: '13px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#94a3b8',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  id="auth-confirm"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={mode === 'forgot' ? 128 : undefined}
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                padding: '11px 13px',
                borderRadius: '10px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: '0.84rem',
                lineHeight: 1.4,
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                padding: '11px 13px',
                borderRadius: '10px',
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                color: '#166534',
                fontSize: '0.84rem',
                lineHeight: 1.4,
              }}
            >
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{notice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn primary"
            style={{
              width: '100%',
              justifyContent: 'center',
              minHeight: '42px',
              borderRadius: '10px',
              fontSize: '0.92rem',
              fontWeight: 600,
              marginTop: '4px',
            }}
          >
            {busy
              ? 'Please wait…'
              : mode === 'login'
                ? 'Sign in'
                : mode === 'register'
                  ? 'Create account'
                  : mode === 'forgot'
                    ? 'Reset password'
                    : 'Update password'}
          </button>
          {mode === 'forgot' && (
            <button
              type="button"
              disabled={busy || !email.trim()}
              onClick={() => void sendEmailReset()}
              style={{
                background: 'none',
                border: 'none',
                color: '#2563eb',
                cursor: busy || !email.trim() ? 'not-allowed' : 'pointer',
                fontSize: '0.8rem',
                fontWeight: 600,
                padding: '2px 0',
              }}
            >
              Send an email reset link instead
            </button>
          )}
        </form>

        <p style={{ textAlign: 'center', marginTop: '20px', fontSize: '0.85rem', color: '#64748b' }}>
          {mode === 'login' ? (
            <>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setNotice('');
                }}
                style={{ background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', fontWeight: 600, padding: 0 }}
              >
                Create one
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setNotice('');
                }}
                style={{ background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', fontWeight: 600, padding: 0 }}
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </motion.div>
    </main>
  );
}
