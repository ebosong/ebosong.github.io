import type { Locale } from '../types/schema';
import { ui } from '../content/i18n';

export function TopRightHUD({ locale, muted, indexOpen, onLocale, onMute, onIndex }: { locale: Locale; muted: boolean; indexOpen: boolean; onLocale: (locale: Locale) => void; onMute: () => void; onIndex: () => void }) {
  return <div className="top-hud" aria-label={locale === 'en' ? 'Laboratory controls' : '实验室控制'}>
    <div className="locale-control" role="group" aria-label="Language / 语言">
      <button type="button" className={locale === 'en' ? 'selected' : ''} aria-pressed={locale === 'en'} onClick={() => onLocale('en')}>EN</button><span aria-hidden="true">|</span><button type="button" lang="zh" className={locale === 'zh' ? 'selected' : ''} aria-pressed={locale === 'zh'} onClick={() => onLocale('zh')}>中</button>
    </div>
    <button type="button" className="hud-button" onClick={onMute} aria-label={`${ui.sound[locale]}: ${muted ? 'OFF' : 'ON'}`} aria-pressed={!muted}><span className={`sound-glyph ${muted ? 'muted' : ''}`} aria-hidden="true"><i /><i /><i /></span><span>SFX: {muted ? 'OFF' : 'ON'}</span></button>
    <button type="button" className={`hud-button ${indexOpen ? 'selected' : ''}`} onClick={onIndex} aria-expanded={indexOpen} aria-controls="piezas">{ui.index[locale]}<span className="index-glyph" aria-hidden="true">{indexOpen ? '−' : '+'}</span></button>
  </div>;
}
