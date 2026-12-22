import type { ReaderTheme } from '../types';

/** Slim and non-blocking: reading and local edits continue underneath. */
export default function SessionExpiredBanner({ theme, inReader = false, onSignIn }: {
  theme: ReaderTheme; inReader?: boolean; onSignIn: () => void;
}) {
  return <div className={`session-expired-banner theme-${theme}${inReader ? ' in-reader' : ''}`} role="status">
    <span>Sign-in expired. Changes are saved on this device.</span>
    <button type="button" onClick={onSignIn}>Sign in again</button>
  </div>;
}
