import { useState, useEffect, useId, useRef, memo } from 'react';
import { pageMs } from './pageMs';
import { auth } from './firebase';
import GoogleSignInButton from './GoogleSignInButton';
import { COMING_SOON } from './signups';
import BrandBanner from '@brand/BrandBanner';
import { CHANGELOG } from './changelog';
import { currentVersion } from '@brand/Changelog';
import ChamferFrame from '@brand/ChamferFrame';
import Select from '@brand/Select';
import LegalModal from './LegalModal';

const APP_VERSION = currentVersion(CHANGELOG);

// Brand gradient used across all four onboarding icons below
const GRAD_STOPS = (
  <>
    <stop offset="0%" stopColor="#3FE0C5" />
    <stop offset="55%" stopColor="#3B8DFF" />
    <stop offset="100%" stopColor="#5B6BFF" />
  </>
);

const LoginIcon = ({ size = 40 }) => {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="6" y1="6" x2="58" y2="58">{GRAD_STOPS}</linearGradient>
      </defs>
      <polygon points="14,6 50,6 58,14 58,50 50,58 14,58 6,50 6,14" fill="none" stroke={`url(#${id})`} strokeWidth="3.2" strokeLinejoin="miter" />
      <polygon points="17,11 47,11 53,17 53,47 47,53 17,53 11,47 11,17" fill="none" stroke={`url(#${id})`} strokeWidth="2" strokeLinejoin="miter" />
      <g transform="rotate(-45 32 32)">
        <polygon points="19.75,43.03 45.48,32 19.75,20.98 19.75,29.55 38.13,32 19.75,34.45" fill={`url(#${id})`} />
      </g>
    </svg>
  );
};

const SignupIcon = ({ size = 40 }) => {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="4" y1="18" x2="56" y2="44">{GRAD_STOPS}</linearGradient>
      </defs>
      <polygon points="8,18 40,18 42,21 44,18 52,18 56,22 56,40 52,44 44,44 42,41 40,44 8,44 4,40 4,22" fill={`url(#${id})`} />
      <line x1="42" y1="21" x2="42" y2="41" stroke="#0a1020" strokeWidth="1.6" strokeDasharray="3,3" />
      <line x1="9" y1="24" x2="30" y2="24" stroke="#000000" strokeWidth="2" strokeLinecap="square" />
      <line x1="9" y1="30" x2="34" y2="30" stroke="#000000" strokeWidth="2" strokeLinecap="square" />
      <line x1="9" y1="36" x2="26" y2="36" stroke="#000000" strokeWidth="2" strokeLinecap="square" />
      <line x1="45" y1="25" x2="53" y2="25" stroke="#000000" strokeWidth="1.6" strokeLinecap="square" />
      <line x1="45" y1="29" x2="51" y2="29" stroke="#000000" strokeWidth="1.6" strokeLinecap="square" />
      <line x1="45" y1="33" x2="53" y2="33" stroke="#000000" strokeWidth="1.6" strokeLinecap="square" />
      <line x1="45" y1="37" x2="49" y2="37" stroke="#000000" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
};

const EnvelopeIcon = ({ size = 40 }) => {
  const id = useId();
  return (
    <svg width={size} height={size * 56 / 64} viewBox="0 0 64 56" aria-hidden="true">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="6" y1="8" x2="58" y2="50">{GRAD_STOPS}</linearGradient>
      </defs>
      <polygon points="12,8 52,8 58,14 58,44 52,50 12,50 6,44 6,14" fill="none" stroke={`url(#${id})`} strokeWidth="5" strokeLinejoin="miter" />
      <polyline points="10,16 32,32 54,16" fill="none" stroke={`url(#${id})`} strokeWidth="5" strokeLinejoin="miter" strokeLinecap="square" />
    </svg>
  );
};

const LogoutIcon = ({ size = 64 }) => {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="66 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="74" y1="8" x2="122" y2="56">{GRAD_STOPS}</linearGradient>
      </defs>
      <polyline points="95,16 107,16 107,23" fill="none" stroke={`url(#${id})`} strokeWidth="2" strokeLinejoin="miter" />
      <polyline points="107,41 107,48 95,48" fill="none" stroke={`url(#${id})`} strokeWidth="2" strokeLinejoin="miter" />
      <path fillRule="evenodd" d="M92,11 L92,53 Q92,56 89.26,54.78 L76.74,49.22 Q74,48 74,45 L74,19 Q74,16 76.74,14.78 L89.26,9.22 Q92,8 92,11 Z M86,32 A2.2,2.2 0 1 0 86,31.9" fill={`url(#${id})`} />
      <polygon points="95,29 108,29 108,25 118,32 108,39 108,35 95,35" fill={`url(#${id})`} />
    </svg>
  );
};

// Extract ScreenSignUp1 outside component to prevent recreation
const ScreenSignUp1 = memo(({ formData, updateFormData, passwordValidation, onSignup, onGoogleAuth, onGoogleCredential, active, signupError, isLoading, goTo }) => {
  const handleSignupClick = async () => {
    const result = await onSignup(formData.email, formData.password, formData.fullName)
    if (result.success) {
      goTo('emailVerification')
    }
  }

  return (
    <div style={{ maxWidth: '400px', width: '100%' }}>
      <button className="onb-back" onClick={() => goTo('landing')} disabled={isLoading}>← BACK</button>
      <ChamferFrame className="onb-card">
        <div className="onb-cbody">
          <div className="onb-slbl">NEW PILOT · STEP 1 OF 3</div>
          <div className="onb-stitle">CREATE YOUR ACCOUNT</div>
          {signupError && (
            <div className="elb-fade" style={{ background: 'color-mix(in srgb, var(--cb-danger) 10%, transparent)', border: '1px solid var(--cb-danger)', color: 'var(--cb-danger)', padding: '10px 12px', borderRadius: 4, fontSize: '11px', marginBottom: '14px' }}>
              {signupError}
            </div>
          )}
          <div className="onb-field">
            <label>EMAIL ADDRESS</label>
            <input type="email" autoComplete="off" placeholder="your@email.com" value={formData.email} onChange={(e) => updateFormData('email', e.target.value)} disabled={isLoading} />
          </div>
          <div className="onb-pwd-wrapper">
            <div className="onb-field" style={{ marginBottom: 0 }}>
              <label>PASSWORD</label>
              <div style={{ position: 'relative' }}>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="Min. 8 chars, 1 letter, 1 number, 1 symbol"
                  value={formData.password}
                  onChange={(e) => updateFormData('password', e.target.value)}
                  disabled={isLoading}
                  style={{ paddingRight: '40px' }}
                />
                <div className={`onb-pwd-indicator ${passwordValidation.isValid ? 'onb-pwd-valid' : 'onb-pwd-invalid'}`} style={{ display: formData.password ? 'block' : 'none' }}>
                  {passwordValidation.isValid ? '✓' : '✗'}
                </div>
              </div>
            </div>
            <div className="onb-pwd-requirements" style={{ display: formData.password ? 'block' : 'none' }}>
              <div className={`onb-pwd-req-item ${passwordValidation.hasLength ? 'done' : ''}`}>
                <div className={`onb-pwd-req-check ${passwordValidation.hasLength ? 'done' : ''}`}>
                  {passwordValidation.hasLength ? '✓' : ''}
                </div>
                <span>Min. 8 characters</span>
              </div>
              <div className={`onb-pwd-req-item ${passwordValidation.hasLetter ? 'done' : ''}`}>
                <div className={`onb-pwd-req-check ${passwordValidation.hasLetter ? 'done' : ''}`}>
                  {passwordValidation.hasLetter ? '✓' : ''}
                </div>
                <span>1 letter (a-z, A-Z)</span>
              </div>
              <div className={`onb-pwd-req-item ${passwordValidation.hasNumber ? 'done' : ''}`}>
                <div className={`onb-pwd-req-check ${passwordValidation.hasNumber ? 'done' : ''}`}>
                  {passwordValidation.hasNumber ? '✓' : ''}
                </div>
                <span>1 number (0-9)</span>
              </div>
              <div className={`onb-pwd-req-item ${passwordValidation.hasSymbol ? 'done' : ''}`}>
                <div className={`onb-pwd-req-check ${passwordValidation.hasSymbol ? 'done' : ''}`}>
                  {passwordValidation.hasSymbol ? '✓' : ''}
                </div>
                <span>1 symbol (!@#$%^&*)</span>
              </div>
            </div>
          </div>
          <div className="onb-field">
            <label>CONFIRM PASSWORD</label>
            <input type="password" autoComplete="off" placeholder="Repeat" value={formData.confirmPassword} onChange={(e) => updateFormData('confirmPassword', e.target.value)} disabled={isLoading} />
          </div>
          <div className="onb-field">
            <label>FULL NAME (OPTIONAL)</label>
            <input type="text" autoComplete="off" placeholder="e.g. AMIR RASHID" value={formData.fullName} onChange={(e) => updateFormData('fullName', e.target.value)} disabled={isLoading} />
          </div>
          <div className="onb-hint">Leave blank if you'd rather not share your name.</div>
          <button
            className="onb-btn onb-btn-p"
            onClick={handleSignupClick}
            disabled={isLoading || !passwordValidation.isValid || formData.password !== formData.confirmPassword}
          >
            {isLoading ? 'CREATING ACCOUNT...' : 'NEXT →'}
          </button>
          {formData.password !== formData.confirmPassword && formData.confirmPassword && (
            <div className="onb-hint" style={{ color: 'var(--red)', marginTop: '8px' }}>Passwords don't match</div>
          )}
          <div className="onb-divider">
            <div className="onb-divider-line"></div>
            <div className="onb-divider-text">OR</div>
            <div className="onb-divider-line"></div>
          </div>
          <GoogleSignInButton onCredential={onGoogleCredential} onFallback={onGoogleAuth} active={active} disabled={isLoading} />
          <div style={{ textAlign: 'center', marginTop: '12px', fontSize: '8px', color: 'var(--muted)', letterSpacing: '0.06em' }}>
            Already have an account? <span style={{ color: 'var(--accent)', cursor: 'pointer' }} onClick={() => goTo('login')}>LOG IN</span>
          </div>
        </div>
      </ChamferFrame>
    </div>
  );
});

// Extract ScreenSignUp2 outside component to prevent recreation
const ScreenSignUp2 = memo(({ formData, updateFormData, isLoading, goTo }) => {
  return (
    <div style={{ maxWidth: '480px', width: '100%' }}>
      <ChamferFrame className="onb-card">
        <div className="onb-cbody">
          <div className="onb-slbl">NEW PILOT · STEP 3 OF 3</div>
          <div className="onb-stitle">PILOT CREDENTIALS</div>
          <div className="onb-ssub">Takes a minute. You can change all of this later in Settings.</div>
          <div className="onb-field">
            <label>LICENCE TYPE (DEFAULT: ATPL(A))</label>
            <Select
              value={formData.licenseType}
              onChange={(v) => updateFormData('licenseType', v)}
              disabled={isLoading}
              options={['ATPL(A)', 'CPL(A)', 'MPL', 'PPL(A)'].map((v) => ({ value: v, label: v }))}
            />
          </div>
          <div className="onb-field">
            <label>LICENCE NUMBER (OPTIONAL)</label>
            <input type="text" autoComplete="off" placeholder="e.g. FCB-1234567" value={formData.licenseNumber} onChange={(e) => updateFormData('licenseNumber', e.target.value)} disabled={isLoading} />
          </div>
          <div className="onb-field">
            <label>AIRLINE (OPTIONAL)</label>
            <input type="text" autoComplete="off" placeholder="e.g. MALAYSIA AIRLINES" value={formData.airline} onChange={(e) => updateFormData('airline', e.target.value)} disabled={isLoading} />
          </div>
          <div className="onb-field">
            <label>HOME BASE (OPTIONAL)</label>
            <input type="text" autoComplete="off" placeholder="e.g. WMKK · Kuala Lumpur" value={formData.homeBase} onChange={(e) => updateFormData('homeBase', e.target.value)} disabled={isLoading} />
          </div>
          <div className="onb-hint">All fields are optional.</div>
          <button className="onb-btn onb-btn-p" onClick={() => goTo('done')} disabled={isLoading}>
            CONTINUE →
          </button>
          <button className="onb-btn onb-btn-g" onClick={() => goTo('done')} disabled={isLoading}>SKIP TO LOGBOOK</button>
        </div>
      </ChamferFrame>
    </div>
  );
});

// Screen: Landing
// screen order, for which way a change slides
const MODES = ['landing', 'login', 'signup1', 'emailVerification', 'signup2', 'forgotPassword', 'logout', 'accountDeleted', 'verifyResult', 'done'];

const ScreenLanding = memo(({ goTo, onGuest }) => {
  const [legal, setLegal] = useState(null);
  return (
  <div className="onb-land">
    <div className="onb-land-logo-wrap">
      <BrandBanner subtitle="PILOT eLOGBOOK" />
    </div>
    <div className="onb-land-ver">eLOGBOOK {APP_VERSION.toUpperCase()} · CAAM / MCAR 2016</div>
    <div className="onb-land-tag">Your pilot logbook, on any device.<br/>It works offline and syncs when you tell it to.</div>
    <div className="onb-badges">
      <span className="onb-badge onb-badge-blue">CAD 1901</span>
      <span className="onb-badge onb-badge-blue">MCAR 2016 Regulations 69 & 74</span>
      <span className="onb-badge onb-badge-green">OFFLINE-FIRST</span>
    </div>
    <p className="onb-land-plan">Guest mode is free. A paid plan unlocks all.</p>
    <div className="onb-land-btns">
      <ChamferFrame className="onb-lbtn" onClick={() => goTo('login')}>
        <div className="onb-lbtn-icon"><LoginIcon size={36} /></div>
        <div className="onb-lbtn-title">LOG IN</div>
        <div className="onb-lbtn-sub">Open your logbook</div>
      </ChamferFrame>
      <ChamferFrame className="onb-lbtn signup" aria-disabled="true">
        <div className="onb-lbtn-icon"><SignupIcon size={36} /></div>
        <div className="onb-lbtn-title">SIGN UP</div>
        <div className="onb-lbtn-sub">Online accounts are coming soon</div>
      </ChamferFrame>
      <ChamferFrame className="onb-lbtn guest" role="button" tabIndex={0} onClick={onGuest}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onGuest() } }}>
        <div className="onb-lbtn-icon">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="var(--cb-accent)" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 15-5 16 0" />
          </svg>
        </div>
        <div className="onb-lbtn-title">TRY WITHOUT ACCOUNT</div>
        <div className="onb-lbtn-sub">Your flights will be saved on this device only</div>
      </ChamferFrame>
    </div>
    <div className="onb-land-legal">
      By continuing you agree to our <span className="onb-nowrap"><button type="button" className="onb-legal-link" onClick={() => setLegal('terms')}>Terms and Conditions</button>.</span><br/>
      See our <span className="onb-nowrap"><button type="button" className="onb-legal-link" onClick={() => setLegal('privacy')}>Privacy Notice</button>.</span>
    </div>
    <LegalModal doc={legal} onClose={() => setLegal(null)} />
  </div>
  );
});

// Screen: Login
const ScreenLogin = memo(({ onLogin, signupError, isLoading, onClearError, goTo, onGoogleCredential, onGoogleAuth, active }) => {
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')

  const handleLoginClick = async () => {
    const result = await onLogin(loginEmail, loginPassword)
    // Auth state listener will handle navigation, except for an email that still needs verifying
    if (result?.unverified) goTo('emailVerification')
  }

  // "Coming soon" is news, not an error: same box, accent instead of danger.
  const calm = signupError === COMING_SOON
  const tone = calm ? 'var(--cb-accent)' : 'var(--cb-danger)'

  return (
    <div style={{ maxWidth: '380px', width: '100%' }}>
      <button className="onb-back" onClick={() => goTo('landing')}>← BACK</button>
      <ChamferFrame className="onb-card">
        <div className="onb-cbody">
          <div className="onb-slbl">RETURNING PILOT</div>
          <div className="onb-stitle">WELCOME BACK</div>
          <div className="onb-ssub">Sign in to open your logbook on any device.</div>
          {signupError && (
            <div className="elb-fade" style={{ background: `color-mix(in srgb, ${tone} 10%, transparent)`, border: `1px solid ${tone}`, color: calm ? 'var(--cb-ink)' : tone, padding: '10px 12px', borderRadius: 4, fontSize: '11px', marginBottom: '14px' }}>
              {signupError}
            </div>
          )}
          <div className="onb-field">
            <label>EMAIL ADDRESS</label>
            <input type="email" placeholder="your@email.com" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} disabled={isLoading} />
          </div>
          <div className="onb-field">
            <label>PASSWORD</label>
            <input type="password" placeholder="••••••••" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} disabled={isLoading} />
          </div>
          <div style={{ textAlign: 'right', marginBottom: '4px' }}>
            <span style={{ fontSize: '8px', color: 'var(--accent)', cursor: 'pointer', letterSpacing: '0.08em' }} onClick={() => { onClearError(); goTo('forgotPassword') }}>FORGOT PASSWORD?</span>
          </div>
          <button className="onb-btn onb-btn-p" onClick={handleLoginClick} disabled={isLoading || !loginEmail || !loginPassword}>
            {isLoading ? 'LOGGING IN...' : 'LOG IN →'}
          </button>
          <div className="onb-divider">
            <div className="onb-divider-line"></div>
            <div className="onb-divider-text">OR</div>
            <div className="onb-divider-line"></div>
          </div>
          <GoogleSignInButton onCredential={onGoogleCredential} onFallback={onGoogleAuth} active={active} disabled={isLoading} />
          <div style={{ textAlign: 'center', marginTop: '12px', fontSize: '8px', color: 'var(--muted)', letterSpacing: '0.06em' }}>
            No account? Online accounts are coming soon
          </div>
        </div>
      </ChamferFrame>
    </div>
  )
});

// Screen: Email Verification
const ScreenEmailVerification = memo(({ email, onResendVerification }) => {
  const [resendState, setResendState] = useState('idle') // idle | sending | sent | error
  const [resendError, setResendError] = useState('')
  const [cooldown, setCooldown] = useState(0)

  // Tick the resend cooldown down to zero
  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const handleResend = async () => {
    if (cooldown > 0 || resendState === 'sending' || !onResendVerification) return
    setResendState('sending')
    setResendError('')
    const res = await onResendVerification()
    if (res.success) {
      setResendState('sent')
      setCooldown(30) // throttle repeat sends
    } else {
      setResendError(res.error || "We couldn't resend the email. Try again.")
      setResendState('error')
    }
  }

  return (
    <div style={{ maxWidth: '480px', width: '100%' }}>
      <ChamferFrame className="onb-card">
        <div className="onb-cbody">
          <div className="onb-slbl">NEW PILOT · STEP 2 OF 3</div>
          <div className="onb-stitle">VERIFY YOUR EMAIL</div>
          <div className="onb-ssub">We sent a verification link to your email. Click it to continue. It expires in 24 hours.</div>
          <div className="onb-email-box">
            <div className="onb-email-icon"><EnvelopeIcon size={40} /></div>
            <div className="onb-email-addr">{email || 'check-your-email@example.com'}</div>
          </div>
          <div className="onb-email-help">
            Didn't receive the email? Check your spam folder or{' '}
            {cooldown > 0 ? (
              <span style={{ opacity: 0.6 }}>resend in {cooldown}s</span>
            ) : (
              <span className="onb-email-help-link" onClick={handleResend}>
                {resendState === 'sending' ? 'resending…' : 'resend verification email'}
              </span>
            )}
            {resendState === 'sent' && (
              <div style={{ color: 'var(--green)', marginTop: 6 }}>Verification email sent</div>
            )}
            {resendState === 'error' && (
              <div style={{ color: 'var(--red)', marginTop: 6 }}>{resendError}</div>
            )}
          </div>
          <button className="onb-btn onb-btn-g onb-waiting-btn" disabled>WAITING FOR VERIFICATION...</button>
        </div>
      </ChamferFrame>
    </div>
  )
});

// Screen: Forgot Password
const ScreenForgotPassword = memo(({ onForgotPassword, goTo }) => {
  const [fpEmail, setFpEmail] = useState('')
  const [fpState, setFpState] = useState('idle') // idle | sending | sent | error
  const [fpError, setFpError] = useState('')

  const handleSubmit = async () => {
    setFpState('sending')
    const result = await onForgotPassword(fpEmail)
    if (result.success) {
      setFpState('sent')
    } else {
      setFpError(result.error)
      setFpState('error')
    }
  }

  return (
    <div style={{ maxWidth: '380px', width: '100%' }}>
      <button className="onb-back" onClick={() => goTo('login')}>← BACK</button>
      <ChamferFrame className="onb-card">
        <div className="onb-cbody">
          <div className="onb-slbl">ACCOUNT RECOVERY</div>
          <div className="onb-stitle">RESET PASSWORD</div>
          {fpState === 'sent' ? (
            <>
              <div className="onb-ssub elb-fade">Reset link sent. Check your inbox, and your spam folder too.</div>
              <div className="onb-email-box elb-fade" style={{ marginTop: 16 }}>
                <div className="onb-email-icon"><EnvelopeIcon size={40} /></div>
                <div className="onb-email-addr">{fpEmail}</div>
                <div className="onb-email-desc">Open the link in the email to set a new password. It expires in 1 hour.</div>
              </div>
              <button className="onb-btn onb-btn-p elb-fade" style={{ marginTop: 20 }} onClick={() => goTo('login')}>BACK TO LOGIN →</button>
            </>
          ) : (
            <>
              <div className="onb-ssub">Enter your email and we'll send you a reset link.</div>
              {fpState === 'error' && (
                <div className="elb-fade" style={{ background: 'color-mix(in srgb, var(--cb-danger) 10%, transparent)', border: '1px solid var(--cb-danger)', color: 'var(--cb-danger)', padding: '10px 12px', borderRadius: 4, fontSize: '11px', marginBottom: '14px' }}>
                  {fpError}
                </div>
              )}
              <div className="onb-field">
                <label>EMAIL ADDRESS</label>
                <input type="email" placeholder="your@email.com" value={fpEmail} onChange={(e) => setFpEmail(e.target.value)} disabled={fpState === 'sending'} />
              </div>
              <button className="onb-btn onb-btn-p" onClick={handleSubmit} disabled={fpState === 'sending' || !fpEmail}>
                {fpState === 'sending' ? 'SENDING...' : 'SEND RESET LINK →'}
              </button>
            </>
          )}
        </div>
      </ChamferFrame>
    </div>
  )
});

// Screen: Email verification link result (custom action handler)
const VERIFY_ERROR_MESSAGES = {
  'auth/invalid-action-code': 'This link is invalid or was already used.',
  'auth/expired-action-code': 'This link has expired.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/user-not-found': 'No account matches this link.',
}

const ScreenVerifyResult = memo(({ verifyAction, email, onResendVerification, goTo }) => {
  if (!verifyAction || verifyAction.status === 'checking') {
    return (
      <div style={{ maxWidth: '480px', width: '100%' }}>
        <ChamferFrame className="onb-card">
          <div className="onb-cbody">
            <div className="onb-stitle">VERIFYING YOUR EMAIL…</div>
          </div>
        </ChamferFrame>
      </div>
    )
  }

  if (verifyAction.status === 'success') {
    return (
      <div className="onb-done">
        <div className="onb-done-icon" style={{ color: 'var(--cb-accent)' }}>✓</div>
        <div className="onb-done-ttl" style={{ color: 'var(--cb-accent)' }}>EMAIL VERIFIED</div>
        <div className="onb-done-sub">Your email is confirmed. Log in to continue.</div>
        <button className="onb-btn onb-btn-p" style={{ marginTop: 20 }} onClick={() => goTo('login')}>CONTINUE TO LOGIN →</button>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: '480px', width: '100%' }}>
      <ChamferFrame className="onb-card" color="var(--cb-danger)" style={{ marginBottom: 16 }}>
        <div className="onb-cbody">
          <div className="onb-stitle">VERIFICATION FAILED</div>
          <div className="onb-ssub" style={{ color: 'var(--cb-danger)' }}>
            {VERIFY_ERROR_MESSAGES[verifyAction.code] || "We couldn't verify your email."}
          </div>
        </div>
      </ChamferFrame>
      {email ? (
        <ScreenEmailVerification email={email} onResendVerification={onResendVerification} />
      ) : (
        <ChamferFrame className="onb-card">
          <div className="onb-cbody">
            <div className="onb-ssub">Log in to resend the verification email.</div>
            <button className="onb-btn onb-btn-p" style={{ marginTop: 12 }} onClick={() => goTo('login')}>GO TO LOGIN →</button>
          </div>
        </ChamferFrame>
      )}
    </div>
  )
});

// Screen: Logout Confirmation
const ScreenLogout = memo(() => (
  <div className="onb-done">
    <div className="onb-done-icon"><LogoutIcon size={64} /></div>
    <div className="onb-done-ttl" style={{ color: 'var(--cb-ink)' }}>YOU'VE BEEN SIGNED OUT</div>
    <div className="onb-done-sub">See you next time, Captain.</div>
    <div style={{ fontSize: 11, color: 'var(--cb-ink-dim)', marginTop: 20, letterSpacing: '0.08em' }}>Returning to login in 3 seconds...</div>
  </div>
));

// Screen: Account Deleted Confirmation
const ScreenAccountDeleted = memo(() => (
  <div className="onb-done">
    <div className="onb-done-icon" style={{ fontSize: 56, color: 'var(--cb-accent)' }}>✓</div>
    <div className="onb-done-ttl" style={{ color: 'var(--cb-accent)' }}>ACCOUNT DELETED</div>
    <div className="onb-done-sub">We permanently removed your account and all logbook data.</div>
    <div style={{ fontSize: 11, color: 'var(--cb-ink-dim)', marginTop: 20, letterSpacing: '0.08em' }}>Returning to start in a few seconds...</div>
  </div>
));

// Screen: Done
const ScreenDone = memo(({ onOnboardingComplete, formData, isLoading }) => {
  const handleOpenLogbook = async () => {
    await onOnboardingComplete({
      licenceType: formData.licenseType,
      licenceNumber: formData.licenseNumber,
      airline: formData.airline,
      homeBase: formData.homeBase
    })
  }

  return (
    <div className="onb-done">
      <div className="onb-done-icon" style={{ color: 'var(--cb-accent)' }}>✓</div>
      <div className="onb-done-ttl">YOU'RE READY TO FLY</div>
      <div className="onb-done-sub">Your logbook is ready.<br/>Log your first flight.</div>
      <div className="onb-done-pills">
        <span className="onb-badge onb-badge-green">ACCOUNT CREATED</span>
        <span className="onb-badge onb-badge-blue">OFFLINE-READY</span>
      </div>
      <button className="onb-btn onb-btn-done" onClick={handleOpenLogbook} disabled={isLoading}>
        {isLoading ? 'LOADING...' : 'OPEN MY LOGBOOK →'}
      </button>
    </div>
  )
});

function OnboardingFlow({
  user,
  onSignup,
  onLogin,
  onGoogleAuth,
  onGoogleCredential,
  onOnboardingComplete,
  onForgotPassword,
  onResendVerification,
  verifyAction,
  signupError,
  isLoading,
  showLogoutConfirm,
  showAccountDeleted,
  onClearError,
  update,
  updateReady,
  onGuest,
}) {
  // Start on the screen that was asked for, so the landing page never flashes past first.
  const [authMode, setAuthMode] = useState(() =>
    showLogoutConfirm ? 'logout' : showAccountDeleted ? 'accountDeleted' : verifyAction ? 'verifyResult'
      : user?.providerData?.[0]?.providerId === 'google.com' ? 'signup2' : 'landing'
  );
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    fullName: '',
    licenseType: 'ATPL(A)',
    licenseNumber: '',
    airline: '',
    homeBase: ''
  });

  // Password validator
  const validatePassword = (pwd) => {
    const hasLength = pwd.length >= 8;
    const hasLetter = /[a-zA-Z]/.test(pwd);
    const hasNumber = /[0-9]/.test(pwd);
    const hasSymbol = /[!@#$%^&*]/.test(pwd);
    return {
      isValid: hasLength && hasLetter && hasNumber && hasSymbol,
      hasLength,
      hasLetter,
      hasNumber,
      hasSymbol
    };
  };

  const [passwordValidation, setPasswordValidation] = useState({
    isValid: false,
    hasLength: false,
    hasLetter: false,
    hasNumber: false,
    hasSymbol: false
  });

  // These screens use the default Animations: the style for the windows they open (Privacy Notice), and on,
  // whatever the signed-out pilot had picked. The device's Reduce motion still applies.
  useEffect(() => {
    document.documentElement.dataset.inner = 'slide';
    delete document.documentElement.dataset.reduceMotion;
  }, []);

  // Listen for email verification
  useEffect(() => {
    if (user && authMode === 'emailVerification') {
      const interval = setInterval(async () => {
        // Not `user`: after logging in again it is still the old copy. Offline or throttled: retry next tick.
        try { await auth.currentUser?.reload() } catch { return }
        if (auth.currentUser?.emailVerified) {
          clearInterval(interval)
          goTo('signup2')
        }
      }, 2000)

      return () => clearInterval(interval)
    }
  }, [user, authMode]);

  // Show logout screen when logout is triggered
  useEffect(() => {
    if (showLogoutConfirm && authMode !== 'logout') {
      goTo('logout')
    }
  }, [showLogoutConfirm]);

  // Show account-deleted screen when a deletion completes
  useEffect(() => {
    if (showAccountDeleted && authMode !== 'accountDeleted') {
      goTo('accountDeleted')
    }
  }, [showAccountDeleted]);

  // Show the verification-link result screen as soon as App.jsx has one
  useEffect(() => {
    if (verifyAction && authMode !== 'verifyResult') {
      goTo('verifyResult')
    }
  }, [verifyAction]);

  // Auto-navigate to landing after the logout / account-deleted confirmation
  useEffect(() => {
    if (authMode === 'logout') {
      const timer = setTimeout(() => goTo('landing'), 3000)
      return () => clearTimeout(timer)
    }
    if (authMode === 'accountDeleted') {
      const timer = setTimeout(() => goTo('landing'), 4000)
      return () => clearTimeout(timer)
    }
  }, [authMode]);

  const updateFormData = (key, value) => {
    setFormData(prev => ({ ...prev, [key]: value }));
    if (key === 'password') {
      setPasswordValidation(validatePassword(value));
    }
  };

  // A screen change is a page move: the old screen leaves, then the new one enters. These screens show before
  // anyone's settings are known, so they always use the default (Slide, Normal).
  const [leavingMode, setLeavingMode] = useState(null);
  const [moved, setMoved] = useState(null); // { dir } once a screen has changed: the next one waits its turn
  const [gone, setGone] = useState(false); // leaving for the guest logbook
  const enterGuest = () => { setGone(true); setTimeout(onGuest, pageMs()); };
  const leaveT = useRef(0);
  useEffect(() => () => clearTimeout(leaveT.current), []);

  const goTo = (mode) => {
    if (mode !== authMode) {
      setLeavingMode(authMode);
      setMoved({ dir: MODES.indexOf(mode) > MODES.indexOf(authMode) ? 1 : -1 });
      clearTimeout(leaveT.current);
      leaveT.current = setTimeout(() => setLeavingMode(null), pageMs());
    }
    setAuthMode(mode);
    // BUG 7 FIX: Clear error messages when navigating between screens
    if (onClearError) onClearError();
  };

  // CSS
  const styles = `
    :root {
      --bg:var(--cb-surface-0);--surface:var(--cb-surface-1);--raised:var(--cb-surface-2);
      --border:var(--cb-line-2);--border2:var(--cb-line);
      --accent:var(--cb-accent);--green:var(--cb-ok);--red:var(--cb-danger);
      --text:var(--cb-ink);--muted:var(--cb-ink-2);--dim:var(--cb-ink-dim);
      --mono:var(--cb-font-mono);
      --grad:var(--cb-grad);
      --cf-line:var(--grad);--cf-face:var(--surface);
    }

    /* Reset only the onboarding's own parts (it used to reach every element on the page) */
    :where(.onb-container, .onb-prog-bar, .onb-dots), :where(.onb-container, .onb-prog-bar, .onb-dots) * { box-sizing: border-box; margin: 0; padding: 0; }

    .onb-container {
      position: fixed; inset: 0;
      background: var(--bg);
      color: var(--text);
      font-family: var(--mono);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      z-index: 1000;
      overflow: hidden auto;
    }

    .onb-container::before {
      content: '';
      position: fixed; inset: 0;
      background-image:
        linear-gradient(color-mix(in srgb, var(--cb-ink) 4%, transparent) 1px,transparent 1px),
        linear-gradient(90deg,color-mix(in srgb, var(--cb-ink) 4%, transparent) 1px,transparent 1px);
      background-size: 40px 40px;
      pointer-events: none;
      z-index: -1;
    }

    .onb-screen { display: none; }
    .onb-screen.active { display: flex; flex-direction: column; align-items: center; justify-content: center; margin: auto; } /* auto margin: a tall screen starts at the top and scrolls, instead of being cut off */
    /* The motion comes from .elb-page (index.css). The new screen waits for the old one to leave. */
    @media (prefers-reduced-motion: no-preference) {
      .onb-screen.next.active, html[data-reduce-motion="true"] .onb-screen.next.active { animation-delay: var(--elb-page-dur, 260ms) !important; }
    }
    .onb-screen.leaving {
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      position: absolute; inset: 0; padding: inherit; pointer-events: none;
    }

    .onb-prog-bar {
      position: fixed; top: 0; left: 0; right: 0;
      height: 2px; background: var(--border2);
      z-index: 100;
    }

    .onb-prog-fill {
      height: 100%;
      background: var(--grad);
      box-shadow: 0 0 8px color-mix(in srgb, var(--cb-accent) 50%, transparent);
      transition: width 0.5s ease;
    }

    .onb-dots {
      position: fixed; top: 14px; left: 50%;
      transform: translateX(-50%);
      display: flex; gap: 6px;
      align-items: center;
      z-index: 100;
    }

    .onb-dot {
      width: 6px; height: 6px;
      border-radius: 50%;
      background: var(--border);
      transition: all 0.3s;
    }

    .onb-dot.active {
      background: var(--accent);
      width: 18px;
      border-radius: 4px;
    }

    .onb-dot.done { background: var(--green); }

    .onb-card { width: 100%; }

    .onb-cbody { padding: 26px 30px; }
    /* Phones: leave room for the 300px Google button (GoogleSignInButton sizes itself to the screen) */
    @media (max-width: 400px) {
      .onb-container { padding: 12px; }
      .onb-cbody { padding: 22px 16px; }
    }

    .onb-slbl {
      font-size: 13px;
      letter-spacing: 0.22em;
      color: var(--muted);
      margin-bottom: 9px;
      font-weight: 600;
    }

    .onb-stitle {
      font-size: 28px;
      font-weight: 700;
      color: var(--text);
      letter-spacing: 0.06em;
      margin-bottom: 7px;
      line-height: 1.25;
    }

    .onb-ssub {
      font-size: 14px;
      color: var(--muted);
      letter-spacing: 0.05em;
      line-height: 1.65;
      margin-bottom: 18px;
    }

    .onb-field {
      margin-bottom: 16px;
    }

    .onb-field label {
      display: block;
      font-size: 13px;
      letter-spacing: 0.15em;
      color: var(--muted);
      margin-bottom: 6px;
      font-weight: 600;
    }

    .onb-field input,
    .onb-field .cbsel-btn {
      width: 100%;
      background: var(--raised);
      border: 1px solid var(--border);
      border-radius: 4px;
      color: var(--text);
      font-family: var(--mono);
      font-size: 16px;
      padding: 12px 14px;
      outline: none;
      transition: border-color 0.15s;
      letter-spacing: 0.05em;
    }

    .onb-field input:focus,
    .onb-field .cbsel-btn:focus {
      border-color: var(--accent);
    }

    .onb-field input::placeholder { color: var(--muted); }

    .onb-frow {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .onb-btn {
      width: 100%;
      font-family: var(--mono);
      font-size: 15px;
      letter-spacing: 0.18em;
      padding: 14px;
      cursor: pointer;
      border-radius: 4px;
      transition: all 0.15s;
      margin-top: 10px;
      border: none;
      font-weight: 600;
    }

    .onb-btn-p {
      background: color-mix(in srgb, var(--cb-accent) 10%, transparent);
      border: 1px solid var(--accent);
      color: var(--accent);
    }

    .onb-btn-p:hover { background: color-mix(in srgb, var(--cb-accent) 20%, transparent); }

    .onb-btn-g {
      background: transparent;
      border: 1px solid var(--border);
      color: var(--muted);
      font-size: 12px;
    }

    .onb-btn-g:hover {
      border-color: var(--muted);
      color: var(--text);
    }

    .onb-btn-done {
      background: color-mix(in srgb, var(--cb-ok) 12%, transparent);
      border: 1px solid var(--green);
      color: var(--green);
    }

    .onb-btn-done:hover { background: color-mix(in srgb, var(--cb-ok) 22%, transparent); }

    .onb-btn-google {
      background: var(--raised);
      border: 1px solid var(--border);
      color: var(--text);
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-size: 13px;
      letter-spacing: 0.12em;
    }

    .onb-btn-google:hover { border-color: #e8453c; }

    .onb-divider {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 11px 0;
    }

    .onb-divider-line {
      flex: 1;
      height: 1px;
      background: var(--border2);
    }

    .onb-divider-text {
      font-size: 8px;
      color: var(--dim);
      letter-spacing: 0.1em;
    }

    .onb-back {
      display: flex;
      align-items: center;
      gap: 6px;
      background: none;
      border: none;
      color: var(--muted);
      font-family: var(--mono);
      font-size: 11px;
      letter-spacing: 0.1em;
      cursor: pointer;
      margin-bottom: 18px;
      padding: 0;
    }

    .onb-back:hover { color: var(--accent); }

    .onb-land {
      text-align: center;
      max-width: 440px;
      width: 100%;
    }

    .onb-land-logo-wrap {
      display: flex;
      justify-content: center;
      margin-bottom: 16px;
    }

    .onb-land-ver {
      font-size: 13px;
      color: var(--muted);
      letter-spacing: 0.22em;
      margin-bottom: 12px;
      font-weight: 600;
    }

    .onb-land-tag {
      font-size: 15px;
      color: var(--muted);
      letter-spacing: 0.08em;
      line-height: 1.75;
      margin-bottom: 20px;
    }

    .onb-badges {
      display: flex;
      justify-content: center;
      gap: 6px;
      margin-bottom: 22px;
      flex-wrap: wrap;
    }

    .onb-badge {
      font-size: 13px;
      letter-spacing: 0.1em;
      padding: 5px 11px;
      border-radius: 4px;
      font-weight: 700;
    }

    .onb-badge-blue {
      background: color-mix(in srgb, var(--cb-accent) 10%, transparent);
      border: 1px solid color-mix(in srgb, var(--cb-accent) 30%, transparent);
      color: var(--accent);
    }

    .onb-badge-green {
      background: color-mix(in srgb, var(--cb-ok) 10%, transparent);
      border: 1px solid color-mix(in srgb, var(--cb-ok) 30%, transparent);
      color: var(--green);
    }

    .onb-land-plan {
      margin: 0 0 14px;
      padding: 6px 14px;
      border-left: 2px solid var(--cb-accent);
      border-radius: 4px;
      background: color-mix(in srgb, var(--cb-accent) 10%, transparent);
      font-family: var(--cb-font-body);
      font-size: 13px;
      line-height: 1.5;
      color: var(--cb-ink);
      text-align: left;
    }

    .onb-land-btns {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 16px;
    }

    .onb-lbtn {
      --cf-c: 12px;
      --cf-pad: 22px 14px;
      cursor: pointer;
      text-align: center;
    }

    .onb-lbtn:hover { --cf-face: var(--raised); }
    .onb-lbtn.guest { grid-column: 1 / -1; }
    .onb-lbtn.signup { opacity: 0.4; cursor: default; }
    .onb-lbtn.signup:hover { --cf-face: var(--cb-surface-1); }

    .onb-lbtn-icon { font-size: 32px; margin-bottom: 12px; }
    .onb-lbtn-title { font-size: 15px; font-weight: 700; letter-spacing: 0.1em; color: var(--text); margin-bottom: 6px; }
    .onb-lbtn-sub { font-size: 13px; color: var(--muted); letter-spacing: 0.04em; }

    .onb-land-legal {
      font-size: 11px;
      color: var(--muted);
      letter-spacing: 0.04em;
      line-height: 1.65;
    }
    .onb-nowrap { white-space: nowrap; }
    .onb-legal-link {
      background: none;
      border: 0;
      padding: 0;
      font: inherit;
      letter-spacing: inherit;
      color: var(--cb-accent);
      text-decoration: underline;
      white-space: nowrap;
      cursor: pointer;
    }

    .onb-hint {
      font-size: 12px;
      color: var(--muted);
      letter-spacing: 0.08em;
      margin-top: 10px;
      font-style: italic;
    }

    .onb-done {
      text-align: center;
      max-width: 380px;
      width: 100%;
    }

    .onb-done-icon {
      font-size: 64px;
      margin-bottom: 18px;
      animation: onb-pop 0.5s ease;
    }

    @keyframes onb-pop {
      0% { transform: scale(.4); opacity: 0; }
      70% { transform: scale(1.1); }
      100% { transform: scale(1); opacity: 1; }
    }

    .onb-done-ttl {
      font-size: 26px;
      font-weight: 700;
      color: var(--green);
      letter-spacing: 0.12em;
      margin-bottom: 8px;
    }

    .onb-done-sub {
      font-size: 12px;
      color: var(--muted);
      letter-spacing: 0.06em;
      line-height: 1.7;
      margin-bottom: 20px;
    }

    .onb-done-pills {
      display: flex;
      justify-content: center;
      gap: 10px;
      margin-bottom: 20px;
      flex-wrap: wrap;
    }

    .onb-email-box {
      background: var(--raised);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 20px;
      margin: 20px 0;
      text-align: center;
    }

    .onb-email-icon {
      font-size: 32px;
      margin-bottom: 12px;
    }

    .onb-email-addr {
      font-size: 13px;
      color: var(--text);
      font-weight: 700;
      margin-bottom: 6px;
    }

    .onb-email-desc {
      font-size: 11px;
      color: var(--muted);
      line-height: 1.6;
      margin-bottom: 6px;
    }

    .onb-email-help {
      font-size: 11px;
      color: var(--muted);
      text-align: center;
      margin-bottom: 18px;
      line-height: 1.6;
    }

    .onb-email-help-link {
      color: var(--accent);
      cursor: pointer;
      text-decoration: underline;
    }

    .onb-waiting-btn {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .onb-pwd-wrapper {
      position: relative;
      margin-bottom: 14px;
    }

    .onb-pwd-indicator {
      position: absolute;
      right: 12px;
      top: 35px;
      font-size: 16px;
    }

    .onb-pwd-valid { color: var(--green); }
    .onb-pwd-invalid { color: var(--red); }

    .onb-pwd-requirements {
      background: color-mix(in srgb, var(--cb-accent) 4%, transparent);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 10px 12px;
      margin-top: 8px;
      font-size: 10px;
    }

    .onb-pwd-req-item {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 4px;
      color: var(--muted);
    }

    .onb-pwd-req-item:last-child { margin-bottom: 0; }

    .onb-pwd-req-check {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      border: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 9px;
      flex-shrink: 0;
    }

    .onb-pwd-req-check.done {
      background: var(--green);
      border-color: var(--green);
      color: var(--bg);
    }

    .onb-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `;

  // Progress bar & dots
  const signupModes = ['signup1', 'emailVerification', 'signup2', 'done'];
  const signupIndex = signupModes.indexOf(authMode);
  const showProgress = signupIndex >= 0;
  const progressPercent = showProgress ? ((signupIndex + 1) / signupModes.length) * 100 : 0;

  const screens = {
    landing: <ScreenLanding goTo={goTo} onGuest={enterGuest} />,
    login: <ScreenLogin onLogin={onLogin} signupError={signupError} isLoading={isLoading} onClearError={onClearError} goTo={goTo} onGoogleCredential={onGoogleCredential} onGoogleAuth={onGoogleAuth} active={authMode === 'login'} />,
    signup1: <ScreenSignUp1 formData={formData} updateFormData={updateFormData} passwordValidation={passwordValidation} onSignup={onSignup} onGoogleAuth={onGoogleAuth} onGoogleCredential={onGoogleCredential} active={authMode === 'signup1'} signupError={signupError} isLoading={isLoading} goTo={goTo} />,
    emailVerification: <ScreenEmailVerification email={user?.email || formData.email} onResendVerification={onResendVerification} />,
    signup2: <ScreenSignUp2 formData={formData} updateFormData={updateFormData} isLoading={isLoading} goTo={goTo} />,
    forgotPassword: <ScreenForgotPassword onForgotPassword={onForgotPassword} goTo={goTo} />,
    logout: <ScreenLogout />,
    accountDeleted: <ScreenAccountDeleted />,
    verifyResult: <ScreenVerifyResult verifyAction={verifyAction} email={user?.email || formData.email} onResendVerification={onResendVerification} goTo={goTo} />,
    done: <ScreenDone onOnboardingComplete={onOnboardingComplete} formData={formData} isLoading={isLoading} />
  };

  return (
    <div>
      <style>{styles}</style>
      {showProgress && (
        <>
          <div className="onb-prog-bar">
            <div className="onb-prog-fill" style={{ width: `${progressPercent}%` }}></div>
          </div>
          <div className="onb-dots">
            {signupModes.map((mode, i) => (
              <div
                key={i}
                className={`onb-dot ${i < signupIndex ? 'done' : i === signupIndex ? 'active' : ''}`}
              ></div>
            ))}
          </div>
        </>
      )}
      <div className="onb-container">
        {Object.entries(screens).map(([mode, component]) => (
          <div key={mode} style={{ '--dir': moved?.dir ?? 1 }} className={'onb-screen' + (authMode === mode ? ` active elb-page elb-anim-slide${moved ? ' next' : ''}${gone ? ' elb-leaving' : ''}` : leavingMode === mode ? ' leaving elb-page elb-anim-slide elb-leaving' : '')}>
            {component}
          </div>
        ))}
      </div>

      {/* ── PWA update banner — shown when a new version is available ── */}
      {updateReady && update.needRefresh && (
        <ChamferFrame face="var(--cb-surface-2)" pad="10px 16px" style={{
          position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', '--cf-c': '10px',
          fontFamily: "var(--cb-font-mono)", fontSize: 12,
          color: 'var(--cb-ink)', zIndex: 9999, whiteSpace: 'nowrap',
          animation: 'cb-pop-in calc(var(--cb-dur) * 2) var(--cb-spring)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ color: 'var(--cb-accent)' }}>↑</span>
            <span>New version available</span>
            <button
              onClick={() => update.updateServiceWorker?.(true)}
              style={{
                background: 'var(--cb-pri)', color: 'var(--cb-on-acc)', border: 'none', borderRadius: 4,
                padding: '4px 12px', fontFamily: 'inherit', fontSize: 11,
                fontWeight: 700, letterSpacing: '0.08em', cursor: 'pointer',
              }}
            >
              UPDATE
            </button>
          </div>
        </ChamferFrame>
      )}
    </div>
  );
}

export default memo(OnboardingFlow);
