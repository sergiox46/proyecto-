import { useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import LoginPrompt from '../components/LoginPrompt.jsx';
import MapView from '../components/MapView.jsx';
import TopBar from '../components/TopBar.jsx';
import { AMENITIES, APP, COURT_TYPES } from '../config.js';
import { useApp } from '../context/AppContext.jsx';
import { resizeImage } from '../lib/image.js';
import { navigate } from '../lib/router.js';
import { formatHour } from '../utils/date.js';

const HOURS = Array.from({ length: 25 }, (_, h) => h);

const INITIAL = {
  name: '',
  type: 'Fútbol 5',
  address: '',
  city: '',
  location: null,
  photos: [],
  pricePerHour: '',
  weekday: [6, 23],
  weekend: [7, 22],
  amenities: ['iluminacion'],
  phone: '',
  description: '',
};

export default function PublishCourtScreen() {
  const { api, user, refreshCourts, toast } = useApp();
  const [f, setF] = useState(INITIAL);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  if (!user) {
    return (
      <div className="screen">
        <TopBar back title="Publicar cancha" />
        <LoginPrompt icon="store" title="Publica tu cancha" text="Inicia sesión para registrar tu cancha y recibir reservas." />
      </div>
    );
  }

  const addPhotos = async (e) => {
    const files = [...(e.target.files || [])].slice(0, 5 - f.photos.length);
    const urls = await Promise.all(files.map((file) => resizeImage(file)));
    set('photos', [...f.photos, ...urls]);
    e.target.value = '';
  };

  const useMyLocation = () => {
    navigator.geolocation?.getCurrentPosition(
      (p) => set('location', { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }),
      () => toast('No pudimos obtener tu ubicación. Toca el mapa para marcarla.', 'error'),
      { timeout: 8000 }
    );
  };

  const validate = () => {
    const e = {};
    if (f.name.trim().length < 3) e.name = 'Escribe el nombre de la cancha.';
    if (f.address.trim().length < 5) e.address = 'Escribe la dirección.';
    if (!f.location) e.location = 'Marca la ubicación en el mapa.';
    if (!(Number(f.pricePerHour) > 0)) e.pricePerHour = 'Indica el precio por hora.';
    if (f.weekday[0] >= f.weekday[1] || f.weekend[0] >= f.weekend[1]) e.hours = 'La hora de cierre debe ser después de la apertura.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) {
      toast('Revisa los campos marcados', 'error');
      return;
    }
    setSaving(true);
    try {
      const court = await api.courts.create(
        {
          name: f.name.trim(),
          type: f.type,
          address: f.address.trim(),
          city: f.city.trim(),
          lat: f.location.lat,
          lng: f.location.lng,
          pricePerHour: Number(f.pricePerHour),
          hours: { weekday: f.weekday, weekend: f.weekend },
          amenities: f.amenities,
          phone: f.phone.trim(),
          description: f.description.trim(),
          photos: f.photos,
        },
        user
      );
      await refreshCourts();
      toast('¡Cancha publicada! Ya puede recibir reservas.');
      navigate(`/cancha/${court.id}`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleAmenity = (id) => set('amenities', f.amenities.includes(id) ? f.amenities.filter((a) => a !== id) : [...f.amenities, id]);

  return (
    <div className="screen">
      <TopBar back="/perfil" title="Publicar cancha" />
      <form className="form publish" onSubmit={submit} noValidate>
        <p className="muted">Completa los datos y tu cancha aparecerá de inmediato para todos los jugadores.</p>

        <fieldset className="card">
          <legend>1. Información básica</legend>
          <Field label="Nombre de la cancha" error={errors.name}>
            <input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Ej. La Cancha del Barrio" />
          </Field>
          <div className="field">
            <span>Tipo de cancha</span>
            <div className="segmented">
              {COURT_TYPES.map((t) => (
                <button type="button" key={t} className={f.type === t ? 'active' : ''} onClick={() => set('type', t)}>{t}</button>
              ))}
            </div>
          </div>
          <Field label="Precio por hora" error={errors.pricePerHour} prefix="$">
            <input type="number" inputMode="numeric" min="0" step="1000" value={f.pricePerHour} onChange={(e) => set('pricePerHour', e.target.value)} placeholder="90000" />
          </Field>
          <Field label="Teléfono / WhatsApp de contacto">
            <input type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+57 300 123 4567" />
          </Field>
        </fieldset>

        <fieldset className="card">
          <legend>2. Ubicación</legend>
          <Field label="Dirección" error={errors.address}>
            <input value={f.address} onChange={(e) => set('address', e.target.value)} placeholder="Calle 00 #00-00, Barrio" autoComplete="street-address" />
          </Field>
          <Field label="Ciudad">
            <input value={f.city} onChange={(e) => set('city', e.target.value)} placeholder="Bogotá" autoComplete="address-level2" />
          </Field>
          <div className="field">
            <span>Marca el punto exacto en el mapa</span>
            <div className={`map-picker ${errors.location ? 'has-error' : ''}`}>
              <MapView picker value={f.location} onPick={(loc) => set('location', loc)} height={220} zoom={12} />
              {!f.location && <div className="map-picker-hint"><Icon name="pin" size={18} /> Toca el mapa</div>}
            </div>
            <div className="map-picker-foot">
              <button type="button" className="btn btn-sm btn-ghost" onClick={useMyLocation}><Icon name="nav" size={16} /> Usar mi ubicación</button>
              {f.location && <small className="muted">{f.location.lat}, {f.location.lng}</small>}
            </div>
            {errors.location && <small className="form-error">{errors.location}</small>}
          </div>
        </fieldset>

        <fieldset className="card">
          <legend>3. Fotos</legend>
          <div className="photo-grid">
            {f.photos.map((p, i) => (
              <div key={i} className="photo">
                <img src={p} alt={`Foto ${i + 1}`} />
                <button type="button" className="photo-remove" onClick={() => set('photos', f.photos.filter((_, j) => j !== i))} aria-label="Quitar foto"><Icon name="x" size={14} /></button>
              </div>
            ))}
            {f.photos.length < 5 && (
              <button type="button" className="photo-add" onClick={() => fileRef.current?.click()}>
                <Icon name="camera" size={24} />
                <small>Agregar</small>
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={addPhotos} />
          <small className="muted">Hasta 5 fotos. La primera será la portada.</small>
        </fieldset>

        <fieldset className="card">
          <legend>4. Horarios de atención</legend>
          <HoursRow label="Lunes a viernes" value={f.weekday} onChange={(v) => set('weekday', v)} />
          <HoursRow label="Sábados y domingos" value={f.weekend} onChange={(v) => set('weekend', v)} />
          {errors.hours && <small className="form-error">{errors.hours}</small>}
        </fieldset>

        <fieldset className="card">
          <legend>5. Comodidades</legend>
          <div className="amenity-picker">
            {AMENITIES.map((a) => (
              <button type="button" key={a.id} className={`amenity-toggle ${f.amenities.includes(a.id) ? 'active' : ''}`} onClick={() => toggleAmenity(a.id)} aria-pressed={f.amenities.includes(a.id)}>
                <Icon name={a.icon} size={22} />
                <span>{a.label}</span>
              </button>
            ))}
          </div>
          <Field label="Descripción (opcional)">
            <textarea rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Cuenta qué hace especial a tu cancha" />
          </Field>
        </fieldset>

        <button className="btn btn-primary btn-lg btn-block" disabled={saving}>{saving ? 'Publicando…' : 'Publicar cancha'}</button>
        <p className="fine-print">Moneda: {APP.currency}. Podrás editar estos datos más adelante.</p>
      </form>
    </div>
  );
}

function Field({ label, error, prefix, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className={`input-wrap ${error ? 'has-error' : ''}`}>
        {prefix && <span className="muted">{prefix}</span>}
        {children}
      </div>
      {error && <small className="form-error">{error}</small>}
    </label>
  );
}

function HoursRow({ label, value, onChange }) {
  return (
    <div className="hours-row">
      <span>{label}</span>
      <div className="hours-selects">
        <select value={value[0]} onChange={(e) => onChange([Number(e.target.value), value[1]])} aria-label={`${label}: apertura`}>
          {HOURS.slice(0, 24).map((h) => <option key={h} value={h}>{formatHour(h)}</option>)}
        </select>
        <span className="muted">a</span>
        <select value={value[1]} onChange={(e) => onChange([value[0], Number(e.target.value)])} aria-label={`${label}: cierre`}>
          {HOURS.slice(1).map((h) => <option key={h} value={h}>{h === 24 ? '12:00 AM' : formatHour(h)}</option>)}
        </select>
      </div>
    </div>
  );
}
