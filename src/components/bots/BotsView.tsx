import React, { useEffect, useRef, useState } from 'react';
import { RowsSkeleton } from '../Skeleton';

interface BotsApp {
  mount: (el: HTMLElement, options: { leave: () => void }) => () => void;
}

// The page is another project, tbot-management-ui, with its own site and its own deploys. Netlify brings its file here
// (netlify.toml), so for the browser it is the same address, behind the same login.
const ADDRESS = '/bots-app/app.js';

const BotsView: React.FC = () => {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let gone = false;
    let unmount: (() => void) | undefined;
    setState('loading');
    // a browser may remember that an address failed, so each attempt has its own
    (import(/* webpackIgnore: true */ attempt ? `${ADDRESS}?${attempt}` : ADDRESS) as Promise<BotsApp>)
      .then((app) => {
        if (gone || !box.current) return;
        // its own element each time: a page being taken away never shares it with the next
        const el = box.current.appendChild(document.createElement('div'));
        const stop = app.mount(el, { leave: () => window.location.assign('/') });
        unmount = () => {
          stop();
          el.remove();
        };
        setState('ready');
      })
      .catch(() => !gone && setState('failed'));
    return () => {
      gone = true;
      unmount?.();
    };
  }, [attempt]);

  return (
    <>
      <div ref={box} />
      {state === 'loading' && (
        <div className="panel" role="status" aria-label="Carregando os bots">
          <div className="panel-body">
            <RowsSkeleton cols={4} />
          </div>
        </div>
      )}
      {state === 'failed' && (
        <div className="soon live-empty" role="status">
          <h2>A página de bots não abriu</h2>
          <p>O resto do dashboard continua funcionando. Tente de novo em instantes.</p>
          <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
            Tentar agora
          </button>
        </div>
      )}
    </>
  );
};

export default BotsView;
