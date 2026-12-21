import { useCallback, useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import LoginPrompt from '../../components/LoginPrompt.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { navigate } from '../../lib/router.js';
import Dashboard from './Dashboard.jsx';
import PaymentSettings from './PaymentSettings.jsx';
import PinGate from './PinGate.jsx';
import Transfers from './Transfers.jsx';

export default function AdminScreen({ params }) {
  const { user, isAdmin, adminUnlocked, api, lockAdmin, toast } = useApp();
  const [tab, setTab] = useState(params.tab || 'resumen');
  const [bookings, setBookings] = useState(null);

  const load = useCallback(async () => {
    try {
      setBookings(await api.admin.listBookings(user));
    } catch (err) {
      toast(err.message, 'error');
    }
  }, [api, user, toast]);

  useEffect(() => {
    if (adminUnlocked) load();
  }, [adminUnlocked, load]);

  if (!user) {
    return (
      <div className="screen">
        <header className="page-head"><h1>Administración</h1></header>
        <LoginPrompt icon="shield" title="Zona de administradores" text="Inicia sesión con una cuenta de administrador." />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="screen">
        <div className="empty denied-screen">
          <span className="empty-icon denied-icon"><Icon name="lock" size={34} /></span>
          <h2>Acceso denegado</h2>
          <p className="muted">Tu cuenta no tiene permisos de administrador. Si crees que es un error, contacta al dueño de la plataforma.</p>
          <button className="btn btn-primary" onClick={() => navigate('/')}>Volver al inicio</button>
        </div>
      </div>
    );
  }

  if (!adminUnlocked) return <PinGate />;

  const pendingCount = (bookings || []).filter((b) => b.status === 'pending' && b.payment?.method === 'transfer').length;

  return (
    <div className="screen admin">
      <header className="admin-head">
        <div>
          <span className="admin-tag"><Icon name="shield" size={14} /> Admin</span>
          <h1>Panel de control</h1>
        </div>
        <button className="btn btn-sm btn-ghost" onClick={() => { lockAdmin(); navigate('/perfil'); }}><Icon name="lock" size={16} /> Bloquear</button>
      </header>

      <div className="segmented admin-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'resumen'} className={tab === 'resumen' ? 'active' : ''} onClick={() => setTab('resumen')}>Resumen</button>
        <button role="tab" aria-selected={tab === 'transferencias'} className={tab === 'transferencias' ? 'active' : ''} onClick={() => setTab('transferencias')}>
          Pagos {pendingCount > 0 && <span className="count count-warn">{pendingCount}</span>}
        </button>
        <button role="tab" aria-selected={tab === 'ajustes'} className={tab === 'ajustes' ? 'active' : ''} onClick={() => setTab('ajustes')}>Ajustes</button>
      </div>

      {tab === 'resumen' && <Dashboard bookings={bookings} onGoTransfers={() => setTab('transferencias')} />}
      {tab === 'transferencias' && <Transfers bookings={bookings} reload={load} />}
      {tab === 'ajustes' && <PaymentSettings />}
    </div>
  );
}
