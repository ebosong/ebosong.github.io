import type { Locale } from '../types/schema';
import { ui } from '../content/i18n';

interface Props {
  locale: Locale;
  muted: boolean;
  showReset: boolean;
  onReset: () => void;
  onLocale: (locale: Locale) => void;
  onMute: () => void;
}

export function TopRightHUD({ locale, muted, showReset, onReset, onLocale, onMute }: Props) {
  return (
    <div className="top-hud" aria-label={locale === 'en' ? 'Laboratory controls' : '实验室控制'}>
      {showReset && (
        <button
          type="button"
          className="hud-button hud-icon-button"
          onClick={onReset}
          aria-label={ui.reset[locale]}
          title={ui.reset[locale]}
        >
          ⌖
        </button>
      )}
      <div className="locale-control" role="group" aria-label="Language / 语言">
        <button type="button" className={locale === 'en' ? 'selected' : ''} aria-pressed={locale === 'en'} onClick={() => onLocale('en')}>
          EN
        </button>
        <span aria-hidden="true">/</span>
        <button type="button" lang="zh" className={locale === 'zh' ? 'selected' : ''} aria-pressed={locale === 'zh'} onClick={() => onLocale('zh')}>
          中
        </button>
      </div>
      <button
        type="button"
        className="hud-button"
        onClick={onMute}
        aria-label={`${ui.sound[locale]}: ${muted ? 'OFF' : 'ON'}`}
        aria-pressed={!muted}
      >
        <span className={`sound-glyph ${muted ? 'muted' : ''}`} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>SFX</span>
      </button>
    </div>
  );
}
