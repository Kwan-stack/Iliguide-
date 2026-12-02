import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Moon, SlidersHorizontal, Sun, Type, Wifi, X } from 'lucide-react';
import { TEXT_SIZE_ORDER, TEXT_SIZE_SCALES } from '../lib/displayPreferences';
import { useDisplayPreferences } from './DisplayPreferencesContext';

type Props = {
  variant?: 'visitor' | 'staff';
};

type DesktopAnchor = {
  top: number;
  right: number;
};

const MOBILE_BREAKPOINT = 760;

export function DisplayPreferencesMenu({ variant = 'visitor' }: Props) {
  const {
    theme,
    textSize,
    dataSaver,
    dataSaverOverride,
    setTheme,
    setTextSize,
    toggleDataSaver,
  } = useDisplayPreferences();
  const [open, setOpen] = useState(false);
  const [desktopAnchor, setDesktopAnchor] = useState<DesktopAnchor | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const closeMenu = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const syncDesktopAnchor = useCallback(() => {
    if (typeof window === 'undefined' || window.innerWidth <= MOBILE_BREAKPOINT) {
      setDesktopAnchor(null);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const top = Math.max(12, Math.min(rect.bottom + 10, window.innerHeight - 120));
    const right = Math.max(12, window.innerWidth - rect.right);
    setDesktopAnchor({ top, right });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    syncDesktopAnchor();
  }, [open, syncDesktopAnchor]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu(true);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        !target ||
        rootRef.current?.contains(target) ||
        panelRef.current?.contains(target) ||
        backdropRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    window.addEventListener('resize', syncDesktopAnchor);
    window.addEventListener('scroll', syncDesktopAnchor, true);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('resize', syncDesktopAnchor);
      window.removeEventListener('scroll', syncDesktopAnchor, true);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, closeMenu, syncDesktopAnchor]);

  const activeIndicators = (theme === 'dark' ? 1 : 0) + (textSize !== 'normal' ? 1 : 0) + (dataSaver ? 1 : 0);

  const panelContent = open ? (
    <>
      <div
        ref={backdropRef}
        className="display-prefs-backdrop"
        aria-hidden="true"
        onClick={() => closeMenu(false)}
      />
      <section
        id={panelId}
        ref={panelRef}
        className="display-prefs-panel"
        role="dialog"
        aria-modal="false"
        aria-label="Display and accessibility settings"
        style={
          desktopAnchor
            ? { top: `${desktopAnchor.top}px`, right: `${desktopAnchor.right}px` }
            : undefined
        }
      >
        <header className="display-prefs-header">
          <div>
            <b><SlidersHorizontal size={15} aria-hidden="true" /> Display &amp; Accessibility</b>
            <small>Saved automatically on this device</small>
          </div>
          <button
            type="button"
            className="display-prefs-close"
            aria-label="Close display settings"
            onClick={() => closeMenu(true)}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="display-prefs-group">
          <span className="display-prefs-label">Theme</span>
          <div className="display-prefs-segmented" role="group" aria-label="Color theme">
            <button
              type="button"
              className={theme === 'light' ? 'active' : ''}
              aria-pressed={theme === 'light'}
              onClick={() => setTheme('light')}
            >
              <Sun size={16} aria-hidden="true" />
              <span>Light</span>
            </button>
            <button
              type="button"
              className={theme === 'dark' ? 'active' : ''}
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme('dark')}
            >
              <Moon size={16} aria-hidden="true" />
              <span>Night Mode</span>
            </button>
          </div>
        </div>

        <div className="display-prefs-group">
          <span className="display-prefs-label">
            <Type size={14} aria-hidden="true" /> Text Size
          </span>
          <div className="display-prefs-size-grid" role="group" aria-label="Text size">
            {TEXT_SIZE_ORDER.map((mode) => {
              const info = TEXT_SIZE_SCALES[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  className={textSize === mode ? 'active' : ''}
                  aria-pressed={textSize === mode}
                  onClick={() => setTextSize(mode)}
                >
                  <strong>{info.label}</strong>
                  <small>{info.shortLabel}</small>
                </button>
              );
            })}
          </div>
        </div>

        <div className="display-prefs-group display-prefs-saver">
          <button
            type="button"
            className={`display-prefs-toggle${dataSaver ? ' is-on' : ''}`}
            role="switch"
            aria-checked={dataSaver}
            onClick={toggleDataSaver}
          >
            <span className="display-prefs-toggle-copy">
              <strong><Wifi size={15} aria-hidden="true" /> Data Saver (Slow 4G)</strong>
              <small>
                {dataSaver
                  ? !dataSaverOverride
                    ? 'Auto-enabled from browser Save-Data. Maps & gallery load on tap.'
                    : 'Defers decorative photos & map tiles until tapped.'
                  : 'Reduce mobile data usage on weak connections.'}
              </small>
            </span>
            <span className="display-prefs-switch-track" aria-hidden="true">
              <span className="display-prefs-switch-thumb" />
            </span>
          </button>
        </div>
      </section>
    </>
  ) : null;

  return (
    <div className={`display-prefs display-prefs--${variant}`} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`display-prefs-trigger${open ? ' is-open' : ''}${activeIndicators > 0 ? ' has-active' : ''}`}
        aria-label={`Display and accessibility settings (${theme === 'dark' ? 'Night Mode' : 'Light Mode'}, text ${TEXT_SIZE_SCALES[textSize].shortLabel}${dataSaver ? ', Data Saver on' : ''})`}
        aria-expanded={open}
        aria-controls={panelId}
        title="Display & accessibility"
        onClick={() => setOpen((current) => !current)}
      >
        {theme === 'dark' ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
        <span className="display-prefs-trigger-label">Display</span>
        {activeIndicators > 0 && <span className="display-prefs-dot" aria-hidden="true" />}
      </button>

      {panelContent && typeof document !== 'undefined' ? createPortal(panelContent, document.body) : panelContent}
    </div>
  );
}
