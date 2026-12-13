import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReaderTheme } from '../types';
import { THEME_OPTIONS, themeById } from '../lib/themes';
import './theme-switcher.css';

interface Props {
  value: ReaderTheme;
  onChange: (theme: ReaderTheme) => void;
}

/** One disclosure everywhere; opening never changes the stored theme. */
export default function ThemeSwitcher({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const selected = themeById(value);

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return <div className="theme-menu-root" ref={root}
    onBlur={event => {
      if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
    <button ref={trigger} type="button" className="theme-next-button"
      aria-expanded={open} aria-controls={open ? panelId : undefined}
      title={`Choose colour theme. Current: ${selected.name}`}
      aria-label={`Choose colour theme, currently ${selected.name}`}
      onClick={() => setOpen(previous => !previous)}>
      <span className="theme-dot" style={{ background: selected.swatch }} aria-hidden="true" />
      <span className="theme-next-text">{selected.name}</span>
      <ChevronDown size={13} aria-hidden="true" />
    </button>
    {open && <div ref={panel} id={panelId} className="theme-menu-panel" role="group" aria-label="Choose reading colour theme">
      <span className="theme-menu-caption">Choose a theme</span>
      <div className="theme-menu-grid">{THEME_OPTIONS.map(option =>
        <button key={option.id} type="button" className="theme-menu-choice"
          aria-label={`Use ${option.name} theme`} aria-pressed={value === option.id}
          onClick={() => { onChange(option.id); setOpen(false); trigger.current?.focus(); }}>
          <span className="theme-menu-preview" style={{ background: option.swatch, color: option.foreground }} aria-hidden="true">
            {value === option.id && <Check size={15} strokeWidth={3}/>}
          </span>
          <span>{option.name}</span>
        </button>
      )}</div>
    </div>}
  </div>;
}
