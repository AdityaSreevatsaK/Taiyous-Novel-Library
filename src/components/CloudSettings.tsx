
import { useEffect, useRef, useState } from 'react';
import { Cloud, LockKeyhole, RefreshCw, Upload, LogIn, LogOut } from 'lucide-react';
import type { LibraryBook } from '../types';
import type { CloudSession } from '../lib/cloud';
export interface CloudSettingsProps {
  books: LibraryBook[];
  online: boolean;
  cloudRepo: string;
  cloudSession: CloudSession | null;
  cloudBusy: boolean;
  cloudMessage: string | null;
  syncProblem: string | null;
  syncConflicts: Array<{kind:'progress'|'review'|'collections';bookId?:string;title:string;detail:string;localText?:string;remoteText?:string}>;
  onResolveSyncConflict: (kind:'progress'|'review'|'collections',bookId:string|undefined,choice:'cloud'|'device')=>void;
  onCloudRepo:(repo:string)=>void;
  onCloudLogin:(token:string)=>void;
  onCloudLogout:()=>void;
  onCloudRefresh:()=>void;
  onCloudPublishCached:()=>void;
  collectionsSyncPending:boolean;
  pendingReviewCount:number;
  pendingProgressCount:number;
}
export default function CloudSettings({books,online,cloudRepo,cloudSession,cloudBusy,cloudMessage,syncProblem,syncConflicts,onResolveSyncConflict,onCloudRepo,onCloudLogin,onCloudLogout,onCloudRefresh,onCloudPublishCached,collectionsSyncPending,pendingReviewCount,pendingProgressCount}:CloudSettingsProps) {
  const [repoDraft, setRepoDraft] = useState(cloudRepo);
  const [showCloud, setShowCloud] = useState(false);
  const cloudRoot = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!showCloud) return;
    const closeOutside = (event: PointerEvent) => {
      // Our confirmation dialog is rendered in a portal outside cloudRoot.
      // Do not dismiss the conflict comparison while the user confirms a
      // choice, otherwise both versions disappear from view prematurely.
      if ((event.target as Element).closest?.('.app-dialog-overlay')) return;
      if (!cloudRoot.current?.contains(event.target as Node)) setShowCloud(false);
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowCloud(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeEscape);
    };
  }, [showCloud]);
  const [datasetToken,setDatasetToken]=useState('');
  return <section className="cloud-connect" aria-label="Cloud library storage" ref={cloudRoot}>
            <div className="cloud-connect-head">
              <button type="button" className="cloud-status-toggle"
                aria-label={cloudRepo && cloudSession && online ? 'Cloud settings, connected' : 'Cloud settings, disconnected'}
                title={cloudRepo && cloudSession && online ? 'Cloud connected · Open settings' : 'Cloud disconnected · Open settings'}
                aria-expanded={showCloud} aria-controls={showCloud ? 'cloud-settings-panel' : undefined}
                onClick={() => setShowCloud(current => !current)}>
                <span className="cloud-status-icon" aria-hidden="true">
                  <Cloud size={25} strokeWidth={1.9} />
                  <span className={'cloud-status-dot ' + (cloudRepo && cloudSession && online ? 'is-connected' : 'is-disconnected')} />
                </span>
              </button>
            </div>
            {showCloud && <div id="cloud-settings-panel" className="cloud-connect-body">
              <h2 className="cloud-settings-heading">Cloud library settings</h2>
              <p className="cloud-settings-state" role="status">
                Connection: {cloudRepo && cloudSession && online ? 'Connected' : 'Disconnected'}
              </p>
              <p>Use one private Hugging Face dataset as the shared <code>data/</code> folder on PC and mobile. When connected, importing a ZIP saves its original archive, EPUB and catalogue to that repository.</p>
              {cloudSession?.via === 'oauth' ? <p className="cloud-access-connected"><LockKeyhole size={15}/> Signed in with Hugging Face. Your private dataset token is kept in an encrypted server-side session cookie, not saved by this page.</p> : <form onSubmit={event => {event.preventDefault(); onCloudRepo(repoDraft); }} className="cloud-repo-form"><label htmlFor="cloud-repo-input">Private dataset repository</label><input id="cloud-repo-input" value={repoDraft} onChange={event => setRepoDraft(event.target.value)} placeholder="your-username/taiyous-novels" autoComplete="off" /><button type="submit" className="secondary-button">Save</button></form>}
              <div className="cloud-actions">
                {cloudSession ? <><button type="button" className="secondary-button" disabled={!cloudRepo || cloudBusy} onClick={onCloudRefresh}><RefreshCw size={16}/>{cloudBusy ? 'Refreshing…' : 'Refresh cloud'}</button><button type="button" className="secondary-button" disabled={cloudBusy || !books.some(book => !book.cloud)} onClick={onCloudPublishCached}><Upload size={16}/> Publish cached EPUBs ({books.filter(book => !book.cloud).length})</button><button type="button" className="secondary-button" onClick={onCloudLogout}><LogOut size={16}/> {cloudSession.via === 'oauth' ? 'Sign out' : 'Disconnect'}</button></> : <div className="oauth-login-options">
                  <button type="button" className="primary-button" disabled={!online}
                    onClick={() => window.location.assign('/api/oauth/login')}>
                    <LogIn size={17}/> Sign in with Hugging Face
                  </button>
                  <p>Sign in once with your HF account. The connection is restored automatically on reload until the OAuth session expires.</p>
                  <details className="legacy-token-login">
                    <summary>Use a dataset token instead (fallback)</summary>
                    <form className="cloud-token-form" onSubmit={event => {
                    event.preventDefault();
                    if (!datasetToken.trim()) return;
                    onCloudLogin(datasetToken);
                    setDatasetToken('');
                  }}>
                  <label htmlFor="cloud-token-input">Dataset access token</label>
                  <input id="cloud-token-input" type="password" value={datasetToken}
                    onChange={event => setDatasetToken(event.target.value)}
                    placeholder="Paste Taiyou-Novels-Storage token" autoComplete="off" spellCheck={false}
                    aria-describedby="cloud-token-note" />
                  <button type="submit" className="primary-button" disabled={!cloudRepo || !datasetToken.trim() || cloudBusy}>
                    <LogIn size={16}/> Connect private dataset
                  </button>
                    </form>
                  </details>
                </div>}
              </div>
              {syncConflicts.length > 0 && <section className="cloud-sync-conflicts" aria-label="Cross-device sync conflicts">
                <strong>{syncConflicts.length} private sync conflict{syncConflicts.length === 1 ? '' : 's'} need a decision</strong>
                <p>Both copies are retained. Compare them before choosing. A choice affects only the specified private record, not EPUBs or the shared novel catalogue.</p>
                {syncConflicts.map(item => <div className="sync-conflict-item" key={item.kind + ':' + (item.bookId || 'all')}>
                  <strong>{item.title}</strong><p>{item.detail}</p>
                  {item.localText !== undefined && item.remoteText !== undefined &&
                    <details className="sync-conflict-comparison">
                      <summary>Compare the complete saved versions</summary>
                      <p><strong>This device</strong></p>
                      <pre>{item.localText}</pre>
                      <p><strong>Private cloud</strong></p>
                      <pre>{item.remoteText}</pre>
                    </details>}
                  <div className="cloud-actions">
                    <button type="button" className="secondary-button" disabled={cloudBusy || !online || cloudSession?.via !== 'oauth'}
                      onClick={() => onResolveSyncConflict(item.kind, item.bookId, 'cloud')}>Use latest cloud copy</button>
                    <button type="button" className="secondary-button" disabled={cloudBusy || !online || cloudSession?.via !== 'oauth'}
                      onClick={() => onResolveSyncConflict(item.kind, item.bookId, 'device')}>Keep this device’s copy</button>
                  </div>
                </div>)}
              </section>}
                            {(pendingReviewCount > 0 || pendingProgressCount > 0 || collectionsSyncPending) && <p className="cloud-pending-summary" role="status">{pendingReviewCount} notes/tags, {pendingProgressCount} reading positions{collectionsSyncPending ? ' and collections' : ''} waiting to sync.</p>}
              {syncProblem && <p className="cloud-sync-warning" role="status">{syncProblem}</p>}
              {cloudMessage && <p className="cloud-sync-message" role="status">{cloudMessage}</p>}
              {cloudSession?.via !== 'oauth' && <p className="cloud-caution" id="cloud-token-note">Legacy manual connection: use only a fine-grained dataset token. It is held in memory only and not retained after restarting the app. The Hugging Face OAuth sign-in is preferred, so you need not re-enter a token on every visit.</p>}
            </div>}
          </section>
}
