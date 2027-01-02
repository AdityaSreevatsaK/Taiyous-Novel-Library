import type { ReaderTheme } from '../types';

interface NoticeProps { theme: ReaderTheme; inReader?: boolean; message: string; action: string; onAction: () => void }

/** Slim and non-blocking: reading and local edits continue underneath. */
function SessionNotice({ theme, inReader = false, message, action, onAction }: NoticeProps) {
  return <div className={`session-expired-banner theme-${theme}${inReader ? ' in-reader' : ''}`} role="status">
    <span>{message}</span>
    <button type="button" onClick={onAction}>{action}</button>
  </div>;
}

export default function SessionExpiredBanner({ theme, inReader, onSignIn }: {
  theme: ReaderTheme; inReader?: boolean; onSignIn: () => void;
}) {
  return <SessionNotice theme={theme} inReader={inReader} action="Sign in again" onAction={onSignIn}
    message="Sign-in expired. Changes are saved on this device." />;
}

/** The sign-in could not be checked, which is not the same as it being rejected. */
export function SessionUnavailableBanner({ theme, inReader, onRetry }: {
  theme: ReaderTheme; inReader?: boolean; onRetry: () => void;
}) {
  return <SessionNotice theme={theme} inReader={inReader} action="Try again" onAction={onRetry}
    message="Your private library could not be reached. Changes are saved on this device." />;
}
