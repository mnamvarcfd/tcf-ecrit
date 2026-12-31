import { useEffect, useState } from 'react';
import { count, scoreText } from './domain/format.ts';
import { REPOSITORY } from './domain/types.ts';
import { useStore } from './store.ts';
import { Icon, type IconName } from './ui/Icon.tsx';
import { Toaster } from './ui/toast.tsx';
import { ErrorsView } from './views/Errors.tsx';
import { Editor } from './views/editor/Editor.tsx';
import { Finished, type FinishedSession } from './views/editor/Finished.tsx';
import { GuideView } from './views/Guide.tsx';
import { HomeView } from './views/Home.tsx';
import { SettingsView } from './views/Settings.tsx';
import { SheetView } from './views/Sheet.tsx';
import { TextsView } from './views/Texts.tsx';

const ROUTES = ['ecrire', 'simulation', 'textes', 'erreurs', 'conseils', 'reglages'] as const;
type Route = (typeof ROUTES)[number];

const NAV: { route: Route; label: string; icon: IconName }[] = [
  { route: 'ecrire', label: 'Écrire', icon: 'pen' },
  { route: 'simulation', label: 'Simulation', icon: 'clock' },
  { route: 'textes', label: 'Mes textes', icon: 'texts' },
  { route: 'erreurs', label: 'Erreurs', icon: 'alert' },
  { route: 'conseils', label: 'Conseils', icon: 'book' },
  { route: 'reglages', label: 'Réglages', icon: 'gear' },
];

const parseHash = (hash: string): Route => ROUTES.find((r) => r === hash.replace(/^#\/?/, '')) ?? 'ecrire';

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash(location.hash));
      window.scrollTo({ top: 0 });
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

export function App() {
  const { texts, draft } = useStore();
  const route = useRoute();
  const [finished, setFinished] = useState<FinishedSession | null>(null);

  const scores = texts.flatMap((t) => (t.review?.score == null ? [] : [t.review.score]));
  const average = scores.length ? scoreText(Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10) : null;
  const errorCount = texts.reduce((sum, t) => sum + (t.review?.errors.length ?? 0), 0);

  // The writing page stands alone. A simulation in progress still takes over the screen.
  if (route === 'ecrire' && !draft && !finished)
    return (
      <>
        <SheetView />
        <Toaster />
      </>
    );

  return (
    <>
      <div className="shell">
        <aside className="sidebar">
          <a className="brand" href="#/ecrire">
            <span className="brand-mark" aria-hidden="true">
              É
            </span>
            <span>
              <strong>TCF Écrit</strong>
              <small>TCF Canada</small>
            </span>
          </a>
          <nav className="nav" aria-label="Sections">
            {NAV.map((n) => (
              <a key={n.route} href={`#/${n.route}`} className={route === n.route ? 'active' : ''} aria-current={route === n.route ? 'page' : undefined}>
                <Icon name={n.icon} size={20} fill={route === n.route} />
                <span>{n.label}</span>
                {n.route === 'erreurs' && errorCount > 0 && <em>{errorCount}</em>}
              </a>
            ))}
          </nav>
          <div className="sidebar-foot">
            <div className="foot-row">
              <span>{count(texts.length, 'texte', 'textes')}</span>
              <strong>{average ?? '—'}</strong>
            </div>
            <a className="foot-link" href={REPOSITORY} target="_blank" rel="noreferrer">
              <Icon name="github" size={16} />
              Code source
            </a>
          </div>
        </aside>
        <main className="main">
          {route === 'simulation' && <HomeView />}
          {route === 'textes' && <TextsView />}
          {route === 'erreurs' && <ErrorsView />}
          {route === 'conseils' && <GuideView />}
          {route === 'reglages' && <SettingsView />}
        </main>
      </div>
      {draft ? (
        <Editor draft={draft} onFinished={setFinished} />
      ) : (
        finished && (
          <Finished
            session={finished}
            onClose={() => {
              setFinished(null);
              location.hash = '/textes';
            }}
          />
        )
      )}
      <Toaster />
    </>
  );
}
