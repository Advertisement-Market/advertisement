import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { ROUTES } from '@/lib/routes';
import { useAuthModal } from '@/context/AuthModalContext';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { apiErrorMessage } from '@/lib/apiClient';
import { Button } from '@/components/ui/Button';
import { GoogleButton } from '@/features/auth/GoogleButton';
import { authApi } from '@/features/auth/authApi';
import './AuthModal.css';

// Interim password-reset code accepted by the backend until real code generation lands (#76).
// Surfaced here because email delivery is disabled in dev/demo builds.
const DEMO_RESET_CODE = '123456';

// Common country dialling codes (label kept ASCII — flag emoji don't render on Windows).
const DIAL_CODES = [
  ['+91', 'IN +91'],
  ['+1', 'US +1'],
  ['+44', 'UK +44'],
  ['+61', 'AU +61'],
  ['+971', 'AE +971'],
  ['+65', 'SG +65'],
  ['+880', 'BD +880'],
  ['+92', 'PK +92'],
];

const EyeIcon = (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const EyeOffIcon = (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-6.5 0-10-7-10-7a17.6 17.6 0 0 1 4.06-4.94M9.9 4.24A9.1 9.1 0 0 1 12 4c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.16 3.19M1 1l22 22" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </svg>
);

/** Password field with a temporary show/hide (eye) toggle. Uncontrolled — value flows via FormData. */
function PasswordInput({ name, placeholder, minLength, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <input
        type={show ? 'text' : 'password'}
        name={name}
        className="form-control"
        placeholder={placeholder}
        required
        minLength={minLength}
        autoComplete={autoComplete}
        style={{ paddingRight: 44 }}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
        title={show ? 'Hide password' : 'Show password'}
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          right: 6,
          margin: 'auto',
          height: 30,
          width: 30,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: 'var(--ink-soft)',
          padding: 0,
        }}
      >
        {show ? EyeOffIcon : EyeIcon}
      </button>
    </div>
  );
}

function OrDivider({ label = 'or continue with email' }) {
  const line = { flex: 1, height: 1, background: 'var(--border-cream, rgba(0,0,0,0.12))' };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0' }}>
      <span style={line} />
      <span
        style={{ fontSize: 12, color: 'var(--ink-soft)', fontWeight: 400, whiteSpace: 'nowrap' }}
      >
        {label}
      </span>
      <span style={line} />
    </div>
  );
}

function TabBar({ active, onSwitch }) {
  return (
    <div className="tab-bar">
      <button
        className={cn('tab-btn', active === 'login' && 'active')}
        onClick={() => onSwitch('login')}
      >
        Sign In
      </button>
      <button
        className={cn('tab-btn', active === 'register' && 'active')}
        onClick={() => onSwitch('register')}
      >
        Create Account
      </button>
    </div>
  );
}

function LoginView({
  headingId,
  onSwitch,
  onForgot,
  onSubmit,
  onGoogle,
  submitClass,
  submitting,
  error,
}) {
  return (
    <>
      <h3 id={headingId}>Welcome back</h3>
      <p className="sub">Sign in to your AdBasket account.</p>
      <TabBar active="login" onSwitch={onSwitch} />
      <GoogleButton onCredential={onGoogle} text="signin_with" />
      <OrDivider />
      {error && (
        <div
          className="auth-error-alert"
          role="alert"
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 8,
            padding: '10px 14px',
            color: '#991b1b',
            fontSize: 13,
            marginBottom: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ flexShrink: 0 }}
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{error}</span>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(new FormData(e.currentTarget));
        }}
      >
        <div className="form-group">
          <label>Email Address</label>
          <input
            type="email"
            name="email"
            className="form-control"
            placeholder="you@company.com"
            autoComplete="email"
            required
          />
        </div>
        <div className="form-group">
          <label>Password</label>
          <PasswordInput
            name="password"
            placeholder="Your password"
            autoComplete="current-password"
          />
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 18,
          }}
        >
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
              color: 'var(--ink-mid)',
              cursor: 'pointer',
            }}
          >
            <input type="checkbox" style={{ accentColor: 'var(--auth-checkbox)' }} /> Remember me
          </label>
          <a
            href="#"
            style={{ fontSize: 13, color: 'var(--auth-link)' }}
            onClick={(e) => {
              e.preventDefault();
              onForgot();
            }}
          >
            Forgot password?
          </a>
        </div>
        <button type="submit" className={cn(submitClass, 'form-submit')} disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
      <p className="form-footer">
        No account?{' '}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onSwitch('register');
          }}
        >
          Register free
        </a>
      </p>
    </>
  );
}

function RegisterView({ headingId, onSwitch, onSubmit, onGoogle, submitClass, submitting, error }) {
  return (
    <>
      <h3 id={headingId}>Create your account</h3>
      <p className="sub">Free to join. Browse 12,000+ billboard spaces.</p>
      <TabBar active="register" onSwitch={onSwitch} />
      <GoogleButton onCredential={onGoogle} text="signup_with" />
      <OrDivider label="or sign up with email" />
      {error && (
        <div
          className="auth-error-alert"
          role="alert"
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 8,
            padding: '10px 14px',
            color: '#991b1b',
            fontSize: 13,
            marginBottom: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ flexShrink: 0 }}
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{error}</span>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(new FormData(e.currentTarget));
        }}
      >
        <div className="form-row">
          <div className="form-group">
            <label>First Name</label>
            <input
              type="text"
              name="firstName"
              className="form-control"
              placeholder="Rahul"
              autoComplete="given-name"
              required
            />
          </div>
          <div className="form-group">
            <label>Last Name</label>
            <input
              type="text"
              name="lastName"
              className="form-control"
              placeholder="Sharma"
              autoComplete="family-name"
              required
            />
          </div>
        </div>
        <div className="form-group">
          <label>Email</label>
          <input
            type="email"
            name="email"
            className="form-control"
            placeholder="you@company.com"
            autoComplete="email"
            required
          />
        </div>
        <div className="form-group">
          <label>Phone Number</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <select
              name="phoneCode"
              className="form-control"
              defaultValue="+91"
              style={{ flex: '0 0 104px', paddingRight: 30 }}
            >
              {DIAL_CODES.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="tel"
              name="phoneNumber"
              className="form-control"
              placeholder="98765 43210"
              autoComplete="tel-national"
              inputMode="numeric"
              pattern="[0-9\s\-]{6,12}"
              title="Enter a valid phone number"
              required
              style={{ flex: 1 }}
            />
          </div>
        </div>
        <div className="form-group">
          <label>Password</label>
          <PasswordInput
            name="password"
            placeholder="Min 8 characters"
            minLength={8}
            autoComplete="new-password"
          />
        </div>
        <div style={{ marginBottom: 14 }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              fontSize: 12.5,
              color: 'var(--ink-mid)',
              cursor: 'pointer',
              fontWeight: 300,
              lineHeight: 1.5,
            }}
          >
            <input
              type="checkbox"
              required
              style={{ accentColor: 'var(--auth-checkbox)', marginTop: 2, flexShrink: 0 }}
            />{' '}
            I agree to the{' '}
            <a href="#" style={{ color: 'var(--auth-link)' }} onClick={(e) => e.preventDefault()}>
              Terms &amp; Privacy Policy
            </a>
          </label>
        </div>
        <button type="submit" className={cn(submitClass, 'form-submit')} disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create Free Account'}
        </button>
      </form>
      <p className="form-footer">
        Already registered?{' '}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onSwitch('login');
          }}
        >
          Sign in
        </a>
      </p>
    </>
  );
}

function ErrorAlert({ message }) {
  if (!message) return null;
  return (
    <div
      className="auth-error-alert"
      role="alert"
      style={{
        background: '#fef2f2',
        border: '1px solid #fecaca',
        borderRadius: 8,
        padding: '10px 14px',
        color: '#991b1b',
        fontSize: 13,
        marginBottom: 14,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ flexShrink: 0 }}
      >
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
      <span>{message}</span>
    </div>
  );
}

function ForgotView({ headingId, onBack, onSubmit, submitClass, submitting, error }) {
  return (
    <>
      <h3 id={headingId}>Forgot your password?</h3>
      <p className="sub">Enter your account email and we&apos;ll send you a 6-digit reset code.</p>
      <ErrorAlert message={error} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(new FormData(e.currentTarget));
        }}
      >
        <div className="form-group">
          <label>Email Address</label>
          <input
            type="email"
            name="email"
            className="form-control"
            placeholder="you@company.com"
            autoComplete="email"
            required
          />
        </div>
        <button
          type="submit"
          className={cn(submitClass, 'form-submit')}
          disabled={submitting}
          style={{ marginTop: 4 }}
        >
          {submitting ? 'Sending…' : 'Send reset code'}
        </button>
      </form>
      <p className="form-footer">
        Remembered it?{' '}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onBack();
          }}
        >
          Back to sign in
        </a>
      </p>
    </>
  );
}

function ResetView({ headingId, email, notice, onBack, onSubmit, submitClass, submitting, error }) {
  return (
    <>
      <h3 id={headingId}>Enter verification code</h3>
      <p className="sub">
        {email ? (
          <>
            We sent a 6-digit code to <strong>{email}</strong> if an account exists. Enter it below
            with your new password.
          </>
        ) : (
          'Enter the 6-digit code from your email along with your new password.'
        )}
      </p>
      {notice && (
        <div
          role="note"
          style={{
            background: 'var(--auth-accent-light, #fffbeb)',
            border: '1px solid rgba(180,83,9,0.25)',
            borderRadius: 8,
            padding: '8px 12px',
            color: '#92400e',
            fontSize: 12.5,
            marginBottom: 14,
          }}
        >
          {notice}
        </div>
      )}
      <ErrorAlert message={error} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(new FormData(e.currentTarget));
        }}
      >
        {!email && (
          <div className="form-group">
            <label>Email Address</label>
            <input
              type="email"
              name="email"
              className="form-control"
              placeholder="you@company.com"
              autoComplete="email"
              required
            />
          </div>
        )}
        <div className="form-group">
          <label>Verification Code</label>
          <input
            type="text"
            name="otp"
            className="form-control"
            placeholder="6-digit code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            title="Enter the 6-digit code"
            required
          />
        </div>
        <div className="form-group">
          <label>New Password</label>
          <PasswordInput
            name="newPassword"
            placeholder="Min 8 characters"
            minLength={8}
            autoComplete="new-password"
          />
        </div>
        <button
          type="submit"
          className={cn(submitClass, 'form-submit')}
          disabled={submitting}
          style={{ marginTop: 4 }}
        >
          {submitting ? 'Resetting…' : 'Reset password'}
        </button>
      </form>
      <p className="form-footer">
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onBack();
          }}
        >
          Back to sign in
        </a>
      </p>
    </>
  );
}

function SuccessView({ headingId, onBrowse, submitVariant }) {
  return (
    <div style={{ textAlign: 'center', padding: '28px 0' }}>
      <div
        style={{
          width: 64,
          height: 64,
          borderRadius: 20,
          background: 'var(--auth-success-bg)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 20px',
        }}
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--auth-success-fg)"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      </div>
      <h3 id={headingId} style={{ marginBottom: 8 }}>
        You&apos;re in!
      </h3>
      <p className="sub" style={{ marginBottom: 28 }}>
        Your account is created — you&apos;re signed in. Browse now, or register as an advertiser,
        billboard owner, or agency whenever you&apos;re ready.
      </p>
      <Button
        variant={submitVariant}
        to={ROUTES.browse}
        onClick={onBrowse}
        style={{ fontSize: 15, padding: '13px 28px', display: 'inline-flex' }}
      >
        Browse Billboards
      </Button>
    </div>
  );
}

function GateView({ headingId, onSignIn, onRegister }) {
  return (
    <div style={{ textAlign: 'center', padding: '8px 0' }}>
      <div
        style={{
          width: 64,
          height: 64,
          borderRadius: 20,
          background: 'var(--auth-accent-light)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 20px',
        }}
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--auth-accent)"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </div>
      <h3
        id={headingId}
        style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.5px', marginBottom: 8 }}
      >
        Registration required
      </h3>
      <p
        style={{
          fontSize: 13.5,
          color: '#9CA3AF',
          fontWeight: 300,
          marginBottom: 24,
          lineHeight: 1.6,
        }}
      >
        You need to register as an advertiser before posting a campaign. It&apos;s free and takes
        just a few minutes.
      </p>
      <Button
        variant="primary"
        to={ROUTES.advertiserRegister}
        onClick={onRegister}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          padding: '13px 28px',
          borderRadius: 12,
        }}
      >
        Register as Advertiser →
      </Button>
      <p
        style={{
          textAlign: 'center',
          fontSize: 13,
          color: '#9CA3AF',
          fontWeight: 300,
          marginTop: 14,
        }}
      >
        Already registered?{' '}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onSignIn();
          }}
          style={{ color: 'var(--auth-accent-dark)' }}
        >
          Sign in →
        </a>
      </p>
    </div>
  );
}

/**
 * Global auth modal. A successful sign-in / sign-up (email or Google) just marks the user as logged
 * in and closes — it does NOT push to a dashboard. Users onboard into a marketplace role later via
 * the register wizards. Closes only via the ✕ button or Escape.
 */
export function AuthModal({ submitVariant = 'amber' }) {
  const { view, close, setView } = useAuthModal();
  const { showToast } = useToast();
  const { login, loginWithGoogle, registerBasic } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const [registerError, setRegisterError] = useState(null);
  const [resetError, setResetError] = useState(null);
  const [resetEmail, setResetEmail] = useState('');
  const headingId = useId();
  const modalRef = useRef(null);
  const open = view !== null;
  const submitClass = submitVariant === 'primary' ? 'btn-primary' : 'btn-amber';

  const handleClose = useCallback(() => {
    setLoginError(null);
    setRegisterError(null);
    setResetError(null);
    close();
  }, [close]);

  const handleSwitch = (newView) => {
    setLoginError(null);
    setRegisterError(null);
    setResetError(null);
    setView(newView);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        handleClose();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusable = Array.from(
          modalRef.current.querySelectorAll(
            'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) {
          e.preventDefault();
          modalRef.current.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !modalRef.current.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !modalRef.current.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, handleClose]);

  useEffect(() => {
    if (!open) return undefined;
    const previousActiveElement = document.activeElement;
    const initialTarget =
      modalRef.current?.querySelector(
        'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])',
      ) ||
      modalRef.current?.querySelector('button:not(.modal-close):not([disabled]), a[href]') ||
      modalRef.current;
    initialTarget?.focus?.();
    return () => {
      if (
        previousActiveElement &&
        typeof previousActiveElement.focus === 'function' &&
        document.contains(previousActiveElement)
      ) {
        previousActiveElement.focus();
      }
    };
  }, [open]);

  const handleLogin = async (formData) => {
    setSubmitting(true);
    setLoginError(null);
    try {
      await login(formData.get('email'), formData.get('password'));
      showToast("You're signed in.");
      handleClose();
    } catch (err) {
      const status = err?.response?.status;
      const msg = err?.response?.data?.message || err?.message || '';
      let userFriendlyMsg = apiErrorMessage(err);
      if (
        status === 401 ||
        msg.toLowerCase().includes('bad credentials') ||
        msg.toLowerCase().includes('unauthorized') ||
        msg.toLowerCase().includes('invalid email or password')
      ) {
        userFriendlyMsg =
          'Incorrect email or password. Please double-check your credentials and try again.';
      }
      setLoginError(userFriendlyMsg);
      showToast(userFriendlyMsg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async (idToken) => {
    setSubmitting(true);
    setLoginError(null);
    setRegisterError(null);
    try {
      await loginWithGoogle(idToken);
      showToast("You're signed in with Google.");
      handleClose();
    } catch (err) {
      const msg = apiErrorMessage(err);
      if (view === 'login') setLoginError(msg);
      else setRegisterError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (formData) => {
    setSubmitting(true);
    setRegisterError(null);
    try {
      const code = formData.get('phoneCode') || '+91';
      const digits = String(formData.get('phoneNumber') || '').replace(/\D/g, '');
      await registerBasic({
        firstName: formData.get('firstName'),
        lastName: formData.get('lastName'),
        email: formData.get('email'),
        phone: digits ? `${code} ${digits}` : '',
        password: formData.get('password'),
      });
      setView('success');
    } catch (err) {
      const msg = apiErrorMessage(err);
      setRegisterError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (formData) => {
    const email = String(formData.get('email') || '').trim();
    setSubmitting(true);
    setResetError(null);
    try {
      // Backend responds the same whether or not the account exists; advance to the code step
      // regardless so the UI never reveals account existence.
      await authApi.forgotPassword(email);
    } catch (err) {
      // A validation error (e.g. malformed email) is worth surfacing; anything else we swallow
      // to preserve non-enumeration and still let the user enter a code.
      if (err?.response?.status === 400) {
        setResetError(apiErrorMessage(err));
        setSubmitting(false);
        return;
      }
    }
    setResetEmail(email);
    setResetError(null);
    setView('reset');
    setSubmitting(false);
  };

  const handleReset = async (formData) => {
    setSubmitting(true);
    setResetError(null);
    try {
      await authApi.resetPassword(
        resetEmail || String(formData.get('email') || '').trim(),
        String(formData.get('otp') || '').trim(),
        formData.get('newPassword'),
      );
      showToast('Password updated. Please sign in with your new password.');
      setResetEmail('');
      setView('login');
    } catch (err) {
      const msg = apiErrorMessage(err);
      setResetError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="modal-overlay auth-modal open">
      <div
        ref={modalRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
      >
        <button type="button" className="modal-close" onClick={handleClose} aria-label="Close">
          &times;
        </button>
        <div>
          {view === 'login' && (
            <LoginView
              headingId={headingId}
              onSwitch={handleSwitch}
              onForgot={() => handleSwitch('forgot')}
              onSubmit={handleLogin}
              onGoogle={handleGoogle}
              submitClass={submitClass}
              submitting={submitting}
              error={loginError}
            />
          )}
          {view === 'forgot' && (
            <ForgotView
              headingId={headingId}
              onBack={() => handleSwitch('login')}
              onSubmit={handleForgot}
              submitClass={submitClass}
              submitting={submitting}
              error={resetError}
            />
          )}
          {view === 'reset' && (
            <ResetView
              headingId={headingId}
              email={resetEmail}
              notice={
                import.meta.env.DEV
                  ? `Demo build: email delivery is off, so use code ${DEMO_RESET_CODE}.`
                  : null
              }
              onBack={() => handleSwitch('login')}
              onSubmit={handleReset}
              submitClass={submitClass}
              submitting={submitting}
              error={resetError}
            />
          )}
          {view === 'register' && (
            <RegisterView
              headingId={headingId}
              onSwitch={handleSwitch}
              onSubmit={handleRegister}
              onGoogle={handleGoogle}
              submitClass={submitClass}
              submitting={submitting}
              error={registerError}
            />
          )}
          {view === 'success' && (
            <SuccessView
              headingId={headingId}
              onBrowse={handleClose}
              submitVariant={submitVariant}
            />
          )}
          {view === 'gate' && (
            <GateView
              headingId={headingId}
              onSignIn={() => handleSwitch('login')}
              onRegister={handleClose}
            />
          )}
        </div>
      </div>
    </div>
  );
}
