import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { APP_NAME } from '../app.config';
import { db } from './data/db';
import type { Counter, CounterEvent } from './domain/types';
import { t } from './i18n/pt-BR';
import { initSession } from './sync/session';
import { useAppState } from './sync/store';
import { startAutoSync } from './sync/triggers';
import { AccountScreen } from './ui/AccountScreen';
import { AuthScreen } from './ui/AuthScreen';
import { CounterCard } from './ui/CounterCard';
import { CounterDetail } from './ui/CounterDetail';
import { CounterForm } from './ui/CounterForm';
import { EmptyArt, Logo } from './ui/Icons';
import { InstallBanner } from './ui/InstallBanner';
import { ResetPasswordPage, VerifyEmailPage } from './ui/LinkPages';
import { SyncChip } from './ui/SyncChip';
import { ThemeToggle } from './ui/ThemeToggle';
import { useNow } from './ui/useNow';

type Route =
  | { view: 'list' }
  | { view: 'detail'; id: string }
  | { view: 'form'; id?: string }
  | { view: 'auth' }
  | { view: 'account' }
  | { view: 'verify'; token: string }
  | { view: 'reset'; token: string };

/** Links dos e-mails: /verify-email?token=... e /reset-password?token=... */
function initialRoute(): Route {
  const token = new URLSearchParams(location.search).get('token');
  if (token && location.pathname === '/verify-email') return { view: 'verify', token };
  if (token && location.pathname === '/reset-password') return { view: 'reset', token };
  return { view: 'list' };
}

export default function App() {
  const [route, setRoute] = useState<Route>(initialRoute);
  const now = useNow();
  const { session } = useAppState();

  useEffect(() => {
    if (location.pathname !== '/') history.replaceState(null, '', '/'); // tira o token da barra de endereço
    void initSession();
    return startAutoSync();
  }, []);
  const counters = useLiveQuery(() => db.counters.toArray());
  const events = useLiveQuery(() => db.events.toArray()) ?? [];

  const byCounter = new Map<string, CounterEvent[]>();
  for (const e of events) byCounter.set(e.counterId, [...(byCounter.get(e.counterId) ?? []), e]);

  const sorted: Counter[] = [...(counters ?? [])].sort(
    (a, b) => Number(b.favorite) - Number(a.favorite) || (a.createdAt < b.createdAt ? 1 : -1),
  );
  const current = 'id' in route && route.id ? counters?.find((c) => c.id === route.id) : undefined;

  const toList = () => setRoute({ view: 'list' });

  return (
    <div className="app">
      <header>
        <h1 className="brand">
          <Logo />
          {APP_NAME}
        </h1>
        <div className="header-actions">
          <SyncChip onOpen={() => setRoute({ view: session.status === 'guest' ? 'auth' : 'account' })} />
          <ThemeToggle />
        </div>
      </header>

      <main>
        {route.view === 'verify' && <VerifyEmailPage token={route.token} onDone={toList} />}
        {route.view === 'reset' && <ResetPasswordPage token={route.token} onDone={() => setRoute({ view: 'auth' })} />}
        {route.view === 'auth' && <AuthScreen onDone={() => setRoute({ view: 'account' })} onCancel={toList} />}
        {route.view === 'account' && <AccountScreen onBack={toList} onSignIn={() => setRoute({ view: 'auth' })} />}

        {route.view === 'form' && (
          <CounterForm
            counter={route.id ? current : undefined}
            onDone={(id) => setRoute(id ? { view: 'detail', id } : { view: 'list' })}
            onCancel={() => (route.id ? setRoute({ view: 'detail', id: route.id }) : toList())}
          />
        )}

        {route.view === 'detail' && current && (
          <CounterDetail
            counter={current}
            now={now}
            onBack={toList}
            onEdit={() => setRoute({ view: 'form', id: current.id })}
          />
        )}

        {route.view === 'list' && <InstallBanner />}
        {route.view === 'list' &&
          (counters && sorted.length === 0 ? (
            <div className="empty">
              <EmptyArt />
              <h2>{t.emptyTitle}</h2>
              <p>{t.emptyHint}</p>
            </div>
          ) : (
            <div className="list">
              {sorted.map((c) => (
                <CounterCard
                  key={c.id}
                  counter={c}
                  events={byCounter.get(c.id) ?? []}
                  now={now}
                  onOpen={() => setRoute({ view: 'detail', id: c.id })}
                />
              ))}
            </div>
          ))}
      </main>

      {route.view === 'list' && (
        <button className="fab" onClick={() => setRoute({ view: 'form' })}>
          + {t.newCounter}
        </button>
      )}

      <footer>{t.offline}</footer>
    </div>
  );
}
