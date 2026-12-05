import { useCallback, useEffect, useRef, useState } from 'react';
import type { EntityId, Locale, PublicationItem, Route } from './types/schema';
import { parseRoute, readPreference, routeHash, writePreference } from './routing';
import { profile } from './content/profile';
import { labels, returnHints, ui } from './content/i18n';
import { LabBoardEngine } from './engine/LabBoardEngine';
import { SynthAudio } from './engine/audio';
import { TopRightHUD } from './components/TopRightHUD';
import { KeyboardNavBar } from './components/KeyboardNavBar';
import { RotuloPanel } from './components/RotuloPanel';
import { ArticleReader } from './components/ArticleReader';
import { BibtexModal } from './components/BibtexModal';
import { FallbackView } from './components/FallbackView';

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash, readPreference('embodied_lang')));
  const routeRef = useRef(route); routeRef.current = route;
  const [muted, setMuted] = useState(() => readPreference('embodied_muted') === 'true');
  const [indexOpen, setIndexOpen] = useState(false), [focusIndex, setFocusIndex] = useState(false);
  const [ready, setReady] = useState<EntityId | null>(null), [active, setActive] = useState<EntityId | null>(null);
  const [panned, setPanned] = useState(() => readPreference('embodied_panned') === 'true');
  const [abyss, setAbyss] = useState(false), [bibtex, setBibtex] = useState<PublicationItem | null>(null);
  const [fallback, setFallback] = useState(false);
  const board = useRef<HTMLCanvasElement>(null), hud = useRef<HTMLCanvasElement>(null), engine = useRef<LabBoardEngine | null>(null);
  const [audio] = useState(() => new SynthAudio(readPreference('embodied_muted') === 'true'));
  const locale = route.locale;

  const navigate = useCallback((next: Route, replace = false) => {
    const hash = routeHash(next);
    if (location.hash !== hash) {
      if (replace) history.replaceState({ lab: true }, '', hash);
      else history.pushState({ lab: true }, '', hash);
    }
    routeRef.current = next; setRoute(next);
  }, []);
  const openSection = useCallback((entity: EntityId) => { setIndexOpen(false); navigate({ locale: routeRef.current.locale, entity, article: null }); }, [navigate]);
  const closeArticle = useCallback(() => navigate({ ...routeRef.current, article: null }), [navigate]);
  const backToBoard = useCallback(() => { setReady(null); navigate({ locale: routeRef.current.locale, entity: null, article: null }); }, [navigate]);

  useEffect(() => {
    const sync = () => { const next = parseRoute(location.hash, readPreference('embodied_lang')); routeRef.current = next; setRoute(next); setBibtex(null); };
    window.addEventListener('hashchange', sync); window.addEventListener('popstate', sync);
    navigate(routeRef.current, true);
    try {
      const instance = new LabBoardEngine(board.current!, hud.current!, routeRef.current.locale, audio, {
        entityActivated: id => { setActive(id); setReady(null); if (routeRef.current.entity !== id) navigate({ locale: routeRef.current.locale, entity: id, article: null }); },
        entityReady: id => { setReady(id); if (routeRef.current.article) engine.current?.setReading(true); },
        entityReturning: backToBoard,
        entityReturned: () => { setActive(null); setReady(null); },
        firstPanCompleted: () => { setPanned(true); writePreference('embodied_panned', 'true'); },
        hatchEntered: setAbyss,
      });
      engine.current = instance;
      if (routeRef.current.entity) instance.activateEntity(routeRef.current.entity);
    } catch (error) { console.error('Laboratory initialization failed:', error); setFallback(true); }
    return () => { engine.current?.destroy(); engine.current = null; audio.dispose(); window.removeEventListener('hashchange', sync); window.removeEventListener('popstate', sync); };
  }, [audio, backToBoard, navigate]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `${profile.name[locale]} — ${route.entity ? labels[route.entity][locale] : profile.role[locale]}`;
    engine.current?.setLocale(locale);
    const instance = engine.current;
    if (instance) {
      if (route.entity) instance.activateEntity(route.entity);
      else if (instance.activeEntity) instance.returnEntity(false);
      instance.setReading(!!route.article);
    }
  }, [route, locale]);

  useEffect(() => {
    const unlock = () => { void audio.unlock(); };
    const keydown = (event: KeyboardEvent) => {
      unlock();
      if (event.key === 'Escape') {
        event.preventDefault();
        if (bibtex) setBibtex(null);
        else if (indexOpen) setIndexOpen(false);
        else if (route.article) closeArticle();
        else if (abyss) engine.current?.exitAbyss();
        else if (active) backToBoard();
      } else if (event.key === 'Tab' && !active && !abyss && !indexOpen && !bibtex) {
        event.preventDefault(); setFocusIndex(true); setIndexOpen(true);
      } else if (!active && !abyss && !indexOpen && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault(); engine.current?.panBy(event.key === 'ArrowLeft' ? -12 : event.key === 'ArrowRight' ? 12 : 0, event.key === 'ArrowUp' ? -12 : event.key === 'ArrowDown' ? 12 : 0);
      }
    };
    window.addEventListener('keydown', keydown); window.addEventListener('pointerdown', unlock);
    return () => { window.removeEventListener('keydown', keydown); window.removeEventListener('pointerdown', unlock); };
  }, [audio, active, abyss, bibtex, indexOpen, route.article, closeArticle, backToBoard]);

  function switchLocale(next: Locale) { writePreference('embodied_lang', next); navigate({ ...routeRef.current, locale: next }, true); }
  function toggleMute() { setMuted(value => { audio.setMuted(!value); writePreference('embodied_muted', String(!value)); return !value; }); }
  const isBoard = !active && !abyss && !route.article;

  return <div className={`viewport-stage ${active ? 'entity-focused' : ''} ${abyss ? 'in-abyss' : ''}`}>
    <canvas id="board-canvas" ref={board} className="pixel-canvas" role="img" aria-label={locale === 'en' ? 'Interactive embodied intelligence laboratory. Press Tab to select a research section.' : '具身智能交互实验室，按 Tab 选择研究板块。'} />
    <canvas id="hud-canvas" ref={hud} className="pixel-canvas" aria-hidden="true" />
    <TopRightHUD locale={locale} muted={muted} indexOpen={indexOpen} onLocale={switchLocale} onMute={toggleMute} onIndex={() => { setFocusIndex(true); setIndexOpen(value => !value); }} />
    <KeyboardNavBar open={indexOpen} locale={locale} active={route.entity} onSelect={openSection} focusOnOpen={focusIndex} />
    {isBoard && <>
      <header className="identity"><div className="identity-kicker"><span className="lab-symbol" aria-hidden="true">⌖</span>{ui.lab[locale]}</div><h1>{profile.name[locale]}<span className="name-period">.</span></h1><p className="identity-role">{profile.role[locale]}</p><p className="identity-statement">{ui.intro[locale]}</p><div className="discipline">{ui.discipline[locale]}</div></header>
      <div className="exploration-prompt"><span className="cross-mark" aria-hidden="true">+</span><p>{ui.explore[locale]}</p></div>
      {!panned && <div className="drag-hint"><span aria-hidden="true">↔</span>{ui.drag[locale]}</div>}
      <div className="lab-stamp"><span>EMBODIED INTELLIGENCE</span><span>{locale === 'en' ? 'PERSONAL RESEARCH LAB' : '个人研究实验室'}</span></div>
      <button type="button" className="reset-camera" aria-label={ui.reset[locale]} title={ui.reset[locale]} onClick={() => engine.current?.resetCam()}>⌖</button>
    </>}
    {active && !route.article && <button type="button" className="return-hint" onClick={backToBoard}>{returnHints[active][locale]} <kbd>ESC</kbd></button>}
    {ready && ready === route.entity && !route.article && <RotuloPanel key={ready} entity={ready} locale={locale} audio={audio} onArticle={id => navigate({ ...routeRef.current, article: id })} onSection={openSection} onBibtex={setBibtex} />}
    {ready && route.entity === ready && route.article && <ArticleReader entity={ready} id={route.article} locale={locale} onBack={closeArticle} />}
    {abyss && <><button type="button" className="abyss-exit pixel-button" onClick={() => engine.current?.exitAbyss()}>{ui.returnLab[locale]} <kbd>ESC</kbd></button><div className="abyss-caption"><span>SIM2REAL</span><p>{locale === 'en' ? 'Somewhere between a model and the world.' : '在模型与真实世界之间。'}</p></div></>}
    {bibtex && <BibtexModal paper={bibtex} locale={locale} onClose={() => setBibtex(null)} />}
    <FallbackView locale={locale} visible={fallback} />
  </div>;
}
