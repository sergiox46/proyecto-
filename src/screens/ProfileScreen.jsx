import { useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import BookingItem from '../components/BookingItem.jsx';
import Icon from '../components/Icon.jsx';
import LoginPrompt from '../components/LoginPrompt.jsx';
import Sheet from '../components/Sheet.jsx';
import { useApp } from '../context/AppContext.jsx';
import { resizeImage } from '../lib/image.js';
import { navigate } from '../lib/router.js';
import { computeStats, evaluateAchievements, LEVELS } from '../utils/achievements.js';
import { formatMoney } from '../utils/format.js';
import { CancelSheet, useSplitBookings } from './ReservationsScreen.jsx';

export default function ProfileScreen() {
  const { user, bookings, courts, api, setUser, signOut, toast, isAdmin } = useApp();
  const [tab, setTab] = useState('upcoming');
  const [editing, setEditing] = useState(false);
  const [toCancel, setToCancel] = useState(null);
  const fileRef = useRef(null);
  const { upcoming, history } = useSplitBookings();

  if (!user) {
    return (
      <div className="screen">
        <header className="page-head"><h1>Mi perfil</h1></header>
        <LoginPrompt icon="trophy" title="Gana logros jugando" text="Crea tu cuenta para subir de nivel, mantener tu racha y desbloquear insignias." />
      </div>
    );
  }

  const stats = computeStats(bookings);
  const achievements = evaluateAchievements(bookings);
  const unlocked = achievements.filter((a) => a.unlocked).length;
  const myCourts = courts.filter((c) => c.ownerId === user.id);

  const onAvatar = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const avatar = await resizeImage(file, 320, 0.85);
    setUser(await api.auth.updateProfile(user.id, { avatar }));
    toast('Foto actualizada');
  };

  return (
    <div className="screen profile">
      <section className="profile-hero">
        <div className="profile-avatar">
          <Avatar user={user} size={96} />
          <button className="avatar-edit" onClick={() => fileRef.current?.click()} aria-label="Cambiar foto"><Icon name="camera" size={16} /></button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onAvatar} />
        </div>
        <h1>{user.name}</h1>
        <p className="muted">{user.phone || user.email}</p>
        <span className="level-pill">{stats.level.emoji} {stats.level.name}</span>
        <button className="link-btn accent" onClick={() => setEditing(true)}><Icon name="edit" size={14} /> Editar perfil</button>
      </section>

      <section className="card level-card">
        <div className="level-row">
          {LEVELS.map((l) => (
            <span key={l.name} className={`level-step ${stats.played >= l.min ? 'done' : ''} ${l.name === stats.level.name ? 'current' : ''}`}>
              <span className="level-emoji">{l.emoji}</span>
              <small>{l.name}</small>
            </span>
          ))}
        </div>
        <div className="progress"><div className="progress-fill" style={{ width: `${Math.round(stats.levelProgress * 100)}%` }} /></div>
        <p className="small muted center">
          {stats.next ? <>Te faltan <strong className="text">{stats.next.min - stats.played}</strong> partidos para ser <strong className="accent">{stats.next.name}</strong></> : '¡Eres una leyenda de la cancha!'}
        </p>
      </section>

      <section className="stats">
        <div className="stat"><Icon name="ball" size={22} /><strong>{stats.played}</strong><small>Partidos jugados</small></div>
        <div className="stat"><Icon name="clock" size={22} /><strong>{stats.hours}</strong><small>Horas reservadas</small></div>
        <div className="stat stat-hot"><Icon name="flame" size={22} /><strong>{stats.streak}</strong><small>{stats.streak === 1 ? 'Semana de racha' : 'Semanas de racha'}</small></div>
      </section>

      <section>
        <div className="section-head">
          <h2>Logros e insignias</h2>
          <span className="muted small">{unlocked}/{achievements.length} desbloqueados</span>
        </div>
        <div className="achievements">
          {achievements.map((a) => (
            <article key={a.id} className={`achievement ${a.unlocked ? 'is-unlocked' : 'is-locked'}`}>
              <span className={`achv-icon ${a.unlocked ? 'unlocked' : ''}`}>
                <Icon name={a.unlocked ? a.icon : 'lock'} size={24} />
              </span>
              <div className="grow">
                <div className="achievement-top">
                  <strong>{a.title}</strong>
                  <span className={`badge ${a.unlocked ? 'badge-free' : 'badge-muted'}`}>{a.unlocked ? 'Desbloqueado' : 'Bloqueado'}</span>
                </div>
                <p className="small muted">{a.description}</p>
                <div className="progress progress-sm"><div className="progress-fill" style={{ width: `${Math.round(a.ratio * 100)}%` }} /></div>
                <small className="muted">{a.value}/{a.goal}</small>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>Mis reservas</h2>
          <button className="link-btn accent" onClick={() => navigate('/reservas')}>Ver todas</button>
        </div>
        <div className="segmented">
          <button className={tab === 'upcoming' ? 'active' : ''} onClick={() => setTab('upcoming')}>Próximas <span className="count">{upcoming.length}</span></button>
          <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>Historial <span className="count">{history.length}</span></button>
        </div>
        <div className="booking-list">
          {(tab === 'upcoming' ? upcoming : history).slice(0, 3).map((b) => (
            <BookingItem key={b.id} booking={b} past={tab === 'history'} onCancel={setToCancel} />
          ))}
          {!(tab === 'upcoming' ? upcoming : history).length && <p className="muted center small">Nada por aquí todavía.</p>}
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>Mis canchas</h2>
          <button className="link-btn accent" onClick={() => navigate('/publicar')}><Icon name="plus" size={14} /> Publicar</button>
        </div>
        {myCourts.length ? (
          <div className="my-courts">
            {myCourts.map((c) => (
              <button key={c.id} className="card my-court" onClick={() => navigate(`/cancha/${c.id}`)}>
                <Icon name="store" size={20} />
                <span className="grow"><strong>{c.name}</strong><small className="muted">{c.type} · {formatMoney(c.pricePerHour)}/h</small></span>
                <Icon name="right" size={18} />
              </button>
            ))}
          </div>
        ) : (
          <p className="muted small">¿Eres dueño de una cancha? Publícala y empieza a recibir reservas.</p>
        )}
      </section>

      {isAdmin && (
        <button className="card admin-entry" onClick={() => navigate('/admin')}>
          <Icon name="shield" size={20} />
          <span className="grow"><strong>Panel de administración</strong><small className="muted">Reservas, pagos y ajustes de anticipo</small></span>
          <Icon name="lock" size={16} />
        </button>
      )}

      <button className="btn btn-outline btn-block logout" onClick={signOut}><Icon name="logout" size={18} /> Cerrar sesión</button>

      <EditProfileSheet open={editing} onClose={() => setEditing(false)} />
      <CancelSheet booking={toCancel} onClose={() => setToCancel(null)} />
    </div>
  );
}

function EditProfileSheet({ open, onClose }) {
  const { user, api, setUser, toast } = useApp();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || '');
  const save = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return;
    setUser(await api.auth.updateProfile(user.id, { name: name.trim(), phone: phone.trim() }));
    toast('Perfil actualizado');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Editar perfil">
      <form className="form" onSubmit={save}>
        <label className="field"><span>Nombre</span><div className="input-wrap"><input value={name} onChange={(e) => setName(e.target.value)} /></div></label>
        <label className="field"><span>Teléfono</span><div className="input-wrap"><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+57 300 123 4567" /></div></label>
        <button className="btn btn-primary btn-lg btn-block">Guardar cambios</button>
      </form>
    </Sheet>
  );
}
