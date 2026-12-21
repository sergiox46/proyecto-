import BottomNav from './components/BottomNav.jsx';
import Sheet from './components/Sheet.jsx';
import Toast from './components/Toast.jsx';
import { useApp } from './context/AppContext.jsx';
import { match, useRoute } from './lib/router.js';
import { isDemoMode } from './services/api.js';
import AuthScreen from './screens/AuthScreen.jsx';
import CheckoutScreen from './screens/CheckoutScreen.jsx';
import AdminScreen from './screens/admin/AdminScreen.jsx';
import BookingSuccessScreen from './screens/BookingSuccessScreen.jsx';
import CalendarScreen from './screens/CalendarScreen.jsx';
import CourtDetailScreen from './screens/CourtDetailScreen.jsx';
import HomeScreen from './screens/HomeScreen.jsx';
import ProfileScreen from './screens/ProfileScreen.jsx';
import PublishCourtScreen from './screens/PublishCourtScreen.jsx';
import ReservationsScreen from './screens/ReservationsScreen.jsx';

function Screen({ path, params }) {
  let m;
  if ((m = match('/cancha/:id', path))) return <CourtDetailScreen key={m.id} id={m.id} params={params} />;
  if ((m = match('/reserva/:id', path))) return <BookingSuccessScreen id={m.id} params={params} />;
  if (path === '/pago') return <CheckoutScreen params={params} />;
  if (path === '/admin') return <AdminScreen params={params} />;
  if (path === '/calendario') return <CalendarScreen />;
  if (path === '/reservas') return <ReservationsScreen />;
  if (path === '/perfil') return <ProfileScreen />;
  if (path === '/publicar') return <PublishCourtScreen />;
  return <HomeScreen />;
}

export default function App() {
  const { ready, user, guest, authSheet, setAuthSheet, adminUnlocked, isAdmin } = useApp();
  const { path, params } = useRoute();

  if (!ready) {
    return (
      <div className="splash">
        <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width="72" height="72" />
        <p className="muted">Cargando canchas…</p>
      </div>
    );
  }

  if (!user && !guest) {
    return (
      <div className="app">
        <AuthScreen />
        <Toast />
      </div>
    );
  }

  const pinGate = path === '/admin' && isAdmin && !adminUnlocked;
  const hideNav = path.startsWith('/reserva/') || path === '/publicar' || path === '/pago' || pinGate;

  return (
    <div className={`app ${hideNav ? '' : 'with-nav'}`}>
      {isDemoMode && path === '/' && <div className="demo-banner">Modo demo · datos de ejemplo guardados en este dispositivo</div>}
      <main>
        <Screen path={path} params={params} />
      </main>
      {!hideNav && <BottomNav path={path} />}

      <Sheet open={Boolean(authSheet)} onClose={() => setAuthSheet(null)} title="Entra para continuar">
        {authSheet && (
          <AuthScreen
            embedded
            reason={authSheet.reason}
            onDone={(u) => {
              const next = authSheet.onSuccess;
              setAuthSheet(null);
              next?.(u);
            }}
          />
        )}
      </Sheet>
      <Toast />
    </div>
  );
}
