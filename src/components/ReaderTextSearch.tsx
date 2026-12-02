import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { MAX_SEARCH_QUERY, searchEpub, type SearchBook, type SearchOutcome, type TextHit } from '../lib/epub-search';

interface Props {
  book: SearchBook;
  chapterLabel: (href: string) => string;
  onClose: () => void;
  onHit: (hit: TextHit) => Promise<void>;
  onReturn: () => Promise<void>;
  canReturn: boolean;
}

export default function ReaderTextSearch({ book, chapterLabel, onClose, onHit, onReturn, canReturn }: Props) {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function run() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setOutcome(null);
    setStatus('Searching local book…');
    try {
      const found = await searchEpub(book, query, controller.signal, (scanned, total) => {
        if (!controller.signal.aborted) setStatus('Searched ' + scanned + ' of ' + total + ' sections');
      });
      if (!controller.signal.aborted) {
        setOutcome(found);
        setStatus(found.hits.length + (found.capped ? '+ matches (first 100 shown)' : ' matches') +
          (found.skipped ? '; ' + found.skipped + ' sections could not be searched' : ''));
      }
    } catch {
      if (!controller.signal.aborted) setStatus('Unable to search this EPUB.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function cancel() {
    request.current?.abort();
    setBusy(false);
    setStatus('Search cancelled.');
  }

  return <>
    <button className="reader-panel-shade" aria-label="Close book search" onClick={onClose} />
    <aside className="reader-panel" aria-label="Search book text" onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
    }}>
      <div className="panel-header">
        <div><span className="section-overline">LOCAL EPUB</span><h2>Search book text</h2></div>
        <button className="icon-button" aria-label="Close search" onClick={onClose}><X size={20} /></button>
      </div>
      <form className="reader-text-search-form" onSubmit={event => { event.preventDefault(); if (query.trim()) void run(); }}>
        <label className="toc-search"><Search size={17} aria-hidden="true" />
          <input type="search" aria-label="Search text in this book" placeholder="Find a word or phrase…" maxLength={MAX_SEARCH_QUERY}
            value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <div className="reader-text-search-actions">
          <button type="submit" className="secondary-button" disabled={!query.trim() || busy}>Search</button>
          {busy && <button type="button" className="secondary-button" onClick={cancel}>Cancel</button>}
          {canReturn && <button type="button" className="secondary-button" onClick={() => void onReturn()}>Return to reading position</button>}
        </div>
      </form>
      <p className="reader-text-search-status" role="status">{status || 'Search the downloaded book without sending its text anywhere.'}</p>
      <div className="toc-list">
        {outcome?.hits.map((hit, index) => <button key={hit.cfi + ':' + index} type="button" className="toc-item reader-text-hit"
          onClick={() => void onHit(hit)}>
          <strong>{chapterLabel(hit.href)}</strong><span>{hit.excerpt}</span>
        </button>)}
      </div>
    </aside>
  </>;
}
