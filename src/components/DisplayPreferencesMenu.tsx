import { useEffect, useId, useRef, useState } from 'react';
import { Moon, SlidersHorizontal, Sun, Type, Wifi, X } from 'lucide-react';
import { TEXT_SIZE_ORDER, TEXT_SIZE_SCALES } from '../lib/displayPreferences';
import { useDisplayPreferences } from './DisplayPreferencesContext';

type Props = {
  variant?: 'visitor' | 'staff';
};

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
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const activeIndicators = (theme === 'dark' ? 1 : 0) + (textSize !== 'normal' ? 1 : 0) + (dataSaver ? 1 : 0);

  return (
    <div className={`display-prefs display-prefs--${variant}`} ref={rootRef}>
      <button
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

      {open && (
        <section
          id={panelId}
          className="display-prefs-panel"
          role="dialog"
          aria-label="Display and accessibility settings"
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
              onClick={() => setOpen(false)}
            >
              <X size={17} aria-hidden="true" />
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
                <Sun size={15} aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                className={theme === 'dark' ? 'active' : ''}
                aria-pressed={theme === 'dark'}
                onClick={() => setTheme('dark')}
              >
                <Moon size={15} aria-hidden="true" />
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
      )}
    </div>
  );
}
