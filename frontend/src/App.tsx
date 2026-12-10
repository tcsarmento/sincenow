import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { APP_NAME } from '../app.config';
import { db } from './data/db';
import { refreshHolidays } from './data/holidayService';
import type { Counter, CounterEvent } from './domain/types';
import { useI18n } from './i18n';
import { counterIdFromPath } from './push/payload';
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
  const id = counterIdFromPath(location.pathname); // abertura por notificação push
  if (id) return { view: 'detail', id };
  return { view: 'list' };
}

export default function App() {
  const { t } = useI18n();
  const [route, setRoute] = useState<Route>(initialRoute);
  const now = useNow();
  const { session } = useAppState();
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (location.pathname !== '/') history.replaceState(null, '', '/'); // tira o token da barra de endereço
    void initSession().then(() => refreshHolidays());
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshHolidays();
    };
    document.addEventListener('visibilitychange', onVisible);
    // Clique em notificação com o app já aberto: o service worker pede a navegação.
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== 'navigate' || typeof e.data.url !== 'string') return;
      const id = counterIdFromPath(e.data.url);
      setRoute(id ? { view: 'detail', id } : { view: 'list' });
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    const stopSync = startAutoSync();
    return () => {
      navigator.serviceWorker?.removeEventListener('message', onMessage);
      document.removeEventListener('visibilitychange', onVisible);
      stopSync();
    };
  }, []);
  const counters = useLiveQuery(() => db.counters.toArray());
  const events = useLiveQuery(() => db.events.toArray()) ?? [];

  const byCounter = new Map<string, CounterEvent[]>();
  for (const e of events) byCounter.set(e.counterId, [...(byCounter.get(e.counterId) ?? []), e]);

  const sorted: Counter[] = [...(counters ?? [])].sort(
    (a, b) => Number(b.favorite) - Number(a.favorite) || (a.createdAt < b.createdAt ? 1 : -1),
  );
  const current = 'id' in route && route.id ? counters?.find((c) => c.id === route.id) : undefined;

  const toList = () => {
    setNotice('');
    setRoute({ view: 'list' });
  };

  // Detalhe de contador que não existe neste aparelho (ex.: notificação antes de sincronizar): volta à lista.
  useEffect(() => {
    if (route.view === 'detail' && counters && !current) setRoute({ view: 'list' });
  }, [route, counters, current]);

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
            onSignUp={() => setRoute({ view: 'auth' })}
            onDone={(id, msg) => {
              setNotice(msg ?? '');
              setRoute(id ? { view: 'detail', id } : { view: 'list' });
            }}
            onCancel={() => (route.id ? setRoute({ view: 'detail', id: route.id }) : toList())}
          />
        )}

        {notice && route.view === 'detail' && (
          <p className="errors" role="alert">
            {notice}
          </p>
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
