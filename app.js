const { useState, useEffect } = React;
const html = htm.bind(React.createElement);
const api = async (path, o = {}) => {
  const r = await fetch('/api' + path, { method: o.method, headers: { 'Content-Type': 'application/json' }, body: o.body ? JSON.stringify(o.body) : undefined });
  const d = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.details?.join(', ') || d?.error || 'Request failed');
  return d;
};
const useApi = (p) => { const [d, setD] = useState(null); useEffect(() => { api(p).then(setD).catch(() => setD([])); }, [p]); return d; };
const eur = n => '€' + Number(n).toFixed(0);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const today = () => new Date().toLocaleDateString('sv');

function Nav() {
  return html`<nav><a class="logo" href="#/">STUDIO</a><div>
    <a href="#/about">About</a><a href="#/services">Services</a><a href="#/team">Team</a><a href="#/gallery">Gallery</a><a href="#/contact">Contact</a>
    <a class="btn sm" href="#/book">Book</a></div></nav>`;
}
function Footer() {
  return html`<footer><div class="wrap two"><div><div class="logo" style=${{ fontSize: '1.4rem', letterSpacing: '.3em' }}>STUDIO</div><p>Hair & Beauty</p></div>
    <div><p>Example Street 12, 00100 Helsinki (fictional)<br/>hello@studio.example · +358 40 000 0000<br/>Instagram · Facebook</p><a href="#/admin">Staff login</a></div></div></footer>`;
}
function Services({ limit }) {
  const sv = useApi('/services');
  if (!sv) return html`<p>Loading…</p>`;
  const cats = [...new Set(sv.map(s => s.category))];
  if (limit) return html`<div class="grid">${sv.slice(0, limit).map(s => html`<div class="card" key=${s.id}><h3>${s.name}</h3><p class="muted">${s.description}</p><div class="price">${eur(s.price)} · ${s.duration} min</div></div>`)}</div>`;
  return cats.map(c => html`<div key=${c}><h3>${c}</h3>${sv.filter(s => s.category === c).map(s => html`<div class="card row" key=${s.id} style=${{ marginBottom: '1rem' }}>
    <div><b>${s.name}</b><div class="muted">${s.description}</div></div><div class="row"><span class="price">${eur(s.price)} · ${s.duration} min</span><a class="btn sm" href=${'#/book?service=' + s.id}>Book</a></div></div>`)}</div>`);
}
const Frame = ({ src, label, ratio, cls = '' }) => {
  const [i, setI] = useState(0), list = [src, src.replace('.jpg', '.svg')];
  return html`<div class=${'ph ' + cls} style=${ratio ? { aspectRatio: ratio } : null}>${i < list.length ? html`<img src=${list[i]} alt=${label || ''} loading="lazy" onError=${() => setI(i + 1)}/>` : html`<span>${label}</span>`}</div>`;
};
const Bg = ({ src }) => { const [i, setI] = useState(0), list = [src, src.replace('.jpg', '.svg')]; return i < list.length ? html`<img class="herobg" src=${list[i]} alt="" onError=${() => setI(i + 1)}/>` : null; };
const Head = ({ eyebrow, title }) => html`<div style=${{ marginBottom: '2rem' }}><p class="eyebrow">${eyebrow}</p><h2>${title}</h2></div>`;
function Team() {
  const st = useApi('/stylists');
  return html`<div class="grid">${(st || []).map(s => html`<div class="member" key=${s.id}><${Frame} src=${s.profile_image || 'images/stylist-' + s.id + '.jpg'} label=${'Add images/stylist-' + s.id + '.jpg'}/><h3>${s.name}</h3><p class="muted">${s.biography}</p><p class="muted"><b>Specialises in:</b> ${s.specializations}</p><a class="link" href="#/book">Book with ${s.name.split(' ')[0]} →</a></div>`)}</div>`;
}
const Tiles = ({ n }) => html`<div class="gal">${Array.from({ length: n }, (_, i) => html`<${Frame} key=${i} src=${'images/gallery-' + (i + 1) + '.jpg'} label=${'Add images/gallery-' + (i + 1) + '.jpg'} ratio=${i % 3 === 0 ? '3/4' : '1/1'}/>`)}</div>`;

function Home() {
  return html`<div class="page"><div class="hero"><${Bg} src="images/hero.jpg"/><div class="wrap herotxt"><p class="eyebrow">HAIR & BEAUTY · HELSINKI</p><h1>Hair, considered.</h1><p class="lead">An independent salon for precise cutting, natural colour and unhurried care.</p>
    <div class="cta"><a class="btn light" href="#/book">Book an appointment</a><a class="btn ghost light" href="#/services">View services</a></div></div></div>
  <section><div class="wrap"><${Head} eyebrow="WHAT WE DO" title="Featured services"/><${Services} limit=${3}/><p><a class="link" href="#/services">See all services and prices →</a></p></div></section>
  <section class="alt"><div class="wrap two"><${Frame} src="images/about.jpg" label="Add images/about.jpg" ratio="4/5"/><div><p class="eyebrow">THE SALON</p><h2>A calm space for great hair</h2><p>Small team, long appointments, no rush. We start every visit with a proper consultation and finish with a style you can recreate at home.</p><a class="btn" href="#/about">About STUDIO</a></div></div></section>
  <section><div class="wrap"><${Head} eyebrow="THE TEAM" title="Meet our stylists"/><${Team}/></div></section>
  <section class="alt"><div class="wrap"><${Head} eyebrow="GALLERY" title="Recent work"/><${Tiles} n=${6}/><p><a class="link" href="#/gallery">Open the gallery →</a></p></div></section>
  <section><div class="wrap"><${Head} eyebrow="REVIEWS" title="What clients say (sample content)"/><div class="grid">${['Best cut I have had in years.', 'Calm, precise and genuinely friendly.', 'My balayage looks completely natural.'].map((t, i) => html`<div class="card quote" key=${i}>“${t}”<p class="muted">Sample client ${i + 1}</p></div>`)}</div></div></section>
  <section class="band"><div class="wrap"><h2>Ready for a fresh look?</h2><a class="btn light" href="#/book">Book now</a></div></section></div>`;
}
const Page = ({ title, children }) => html`<section class="page"><div class="wrap"><h2>${title}</h2>${children}</div></section>`;
function About() {
  return html`<${Page} title="About STUDIO"><div class="two"><div><p>STUDIO began with a simple idea: great hair takes time, listening and skill. We keep our team small and our appointments unhurried.</p><h3>Our approach</h3><p>Consultation first, healthy hair always, results that grow out beautifully.</p><h3>Our values</h3><p>Craft, honesty, care for your hair, and a calm space.</p></div><${Frame} src="images/about.jpg" label="Add images/about.jpg" ratio="4/5"/></div><h3 style=${{ marginTop: '3rem' }}>Our team</h3><${Team}/><//>`;
}
function Contact() {
  const st = useApi('/settings');
  const [sent, setSent] = useState(false);
  return html`<${Page} title="Contact"><div class="two"><div><p>Example Street 12, 00100 Helsinki (fictional)<br/>hello@studio.example<br/>+358 40 000 0000</p><h3>Opening hours</h3>
    ${st && Object.entries(st.opening_hours).map(([d, h]) => html`<div key=${d}>${DAYS[d]}: ${h[0]}–${h[1]}</div>`)}<div class="ph" style=${{ marginTop: '1rem', aspectRatio: '16/9' }}>Map placeholder</div></div>
    <div>${sent ? html`<p class="ok">Thanks! (Demo form: messages are not stored yet.)</p>` : html`<form onSubmit=${e => { e.preventDefault(); setSent(true); }}><label>Name<input required/></label><label>Email<input type="email" required/></label><label>Message<textarea rows="5" required></textarea></label><button class="btn">Send</button></form>`}</div></div><//>`;
}

function Book({ query }) {
  const sv = useApi('/services'), st = useApi('/stylists'), cfg = useApi('/settings');
  const [serviceId, setServiceId] = useState(+new URLSearchParams(query).get('service') || null);
  const [stylistId, setStylistId] = useState(0);
  const [date, setDate] = useState(''), [slots, setSlots] = useState(null), [time, setTime] = useState('');
  const [by, setBy] = useState({}), [alt, setAlt] = useState([]);
  const [c, setC] = useState({ name: '', email: '', phone: '' }), [err, setErr] = useState(''), [done, setDone] = useState(null), [busy, setBusy] = useState(false);
  const days = []; if (cfg?.opening_hours) { const d = new Date(); for (let i = 0; days.length < 14 && i < 40; i++) { if (cfg.opening_hours[d.getDay()]) days.push(d.toLocaleDateString('sv')); d.setDate(d.getDate() + 1); } }
  const lbl = x => new Date(x + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  useEffect(() => {
    setTime(''); setSlots(null); setErr('');
    if (serviceId && date) api(`/availability?serviceId=${serviceId}&date=${date}` + (stylistId ? `&stylistId=${stylistId}` : '')).then(r => { setSlots(r.slots); setBy(r.byStylist || {}); setAlt([]); if (!r.slots.length && stylistId) api(`/availability?serviceId=${serviceId}&date=${date}`).then(x => setAlt([...new Set(Object.values(x.byStylist).flat())])); }).catch(e => setErr(e.message));
  }, [serviceId, stylistId, date]);
  if (done) return html`<${Page} title="Booking confirmed"><div class="card"><p class="ok"><b>Your appointment is booked.</b></p>
    <p>Reference: <b>${done.reference}</b><br/>Name: ${done.customer_name}<br/>Service: ${done.service_name}<br/>Stylist: ${done.stylist_name}<br/>When: ${lbl(done.appointment_date)} at ${done.start_time.slice(0, 5)}<br/>Price: ${eur(done.price_at_booking)}<br/>Status: ${done.status}</p>
    <p class="muted">To cancel, use <a href="#/cancel">the cancel page</a> with this reference and code: <b>${done.cancel_token}</b>. Save them now.</p></div><//>`;
  const svc = sv?.find(s => s.id === serviceId), sty = st?.find(s => s.id === stylistId);
  const ready = serviceId && date && time && c.name.trim().length > 1 && /\S+@\S+\.\S+/.test(c.email);
  const cur = !serviceId ? 0 : !date ? 1 : !time ? 2 : ready ? 4 : 3;
  const submit = async () => { setErr(''); setBusy(true); try { setDone(await api('/appointments', { method: 'POST', body: { serviceId, stylistId: stylistId || undefined, date, time, customer: { name: c.name, email: c.email, phone: c.phone || undefined } } })); } catch (e) { setErr(e.message); } setBusy(false); };
  return html`<${Page} title="Book an appointment"><div class="steps">${['Service', 'Stylist', 'Time', 'Details', 'Confirm'].map((t, i) => html`<span key=${t} class=${i < cur || (i === 1 && serviceId) ? 'done' : i === cur ? 'now' : ''}>${i + 1}. ${t}</span>`)}</div>
  <div class="book"><div>
    <h3>Choose a service</h3><div class="opts">${(sv || []).map(s => html`<button key=${s.id} class=${'opt' + (s.id === serviceId ? ' on' : '')} onClick=${() => { setServiceId(s.id); setStylistId(0); }}><b>${s.name}</b><span>${eur(s.price)} · ${s.duration} min</span></button>`)}</div>
    ${serviceId && html`<h3>Choose a stylist</h3><div class="opts"><button class=${'opt' + (!stylistId ? ' on' : '')} onClick=${() => setStylistId(0)}><b>Any available</b><span>Fastest option</span></button>${(st || []).filter(s => s.service_ids.includes(serviceId)).map(s => html`<button key=${s.id} class=${'opt' + (s.id === stylistId ? ' on' : '')} onClick=${() => setStylistId(s.id)}><b>${s.name}</b><span>${s.specializations}</span></button>`)}</div>
    <h3>Pick a day</h3><div class="days">${days.map(d => html`<button key=${d} class=${'slot' + (d === date ? ' on' : '')} onClick=${() => setDate(d)}>${lbl(d)}</button>`)}</div>`}
    ${date && html`<h3>Pick a time</h3>${slots === null ? html`<p class="muted">Loading times…</p>` : slots.length === 0 ? html`<p class="muted">${sty?.name || 'This stylist'} has no free times that day.</p>${alt.length > 0 ? html`<p>Free with:</p><div class="slots">${alt.map(id => html`<button key=${id} class="slot" onClick=${() => setStylistId(id)}>${st?.find(s => s.id === id)?.name}</button>`)}</div>` : html`<p class="muted">Nobody is free that day. Try another day.</p>`}` : html`<div class="slots">${slots.map(t => html`<button key=${t} class=${'slot' + (t === time ? ' on' : '')} onClick=${() => setTime(t)}>${t}</button>`)}</div>`}`}
    ${time && html`<h3>Your details</h3><label>Name<input autocomplete="name" value=${c.name} onInput=${e => setC({ ...c, name: e.target.value })}/></label><label>Email<input type="email" autocomplete="email" value=${c.email} onInput=${e => setC({ ...c, email: e.target.value })}/></label><label>Phone (optional)<input type="tel" autocomplete="tel" value=${c.phone} onInput=${e => setC({ ...c, phone: e.target.value })}/></label>`}
  </div><aside class="card sticky"><h3>Your booking</h3><p>${svc ? html`<b>${svc.name}</b><br/>${svc.duration} min` : html`<span class="muted">No service yet</span>`}</p><p>${serviceId ? (sty?.name || (time && by[time] ? st?.find(s => s.id === by[time][0])?.name + ' (assigned)' : 'Any available stylist')) : ''}<br/>${date ? lbl(date) : ''} ${time ? 'at ' + time : ''}</p>
    ${svc && html`<p class="price">${eur(svc.price)}</p>`}<p class="muted">Free cancellation up to ${cfg?.cancellation_hours || 24} h before.</p>
    <button class="btn" disabled=${!ready || busy} onClick=${submit}>${busy ? 'Booking…' : 'Confirm appointment'}</button>${err && html`<p class="err">${err}</p>`}</aside></div><//>`;
}
function Cancel() {
  const [f, setF] = useState({ reference: '', token: '' }), [msg, setMsg] = useState(null);
  const go = async e => { e.preventDefault(); try { await api('/appointments/cancel', { method: 'POST', body: f }); setMsg({ ok: 1, t: 'Your appointment has been cancelled.' }); } catch (x) { setMsg({ t: x.message }); } };
  return html`<${Page} title="Cancel an appointment"><form onSubmit=${go}><label>Booking reference<input required value=${f.reference} onInput=${e => setF({ ...f, reference: e.target.value.trim().toUpperCase() })}/></label><label>Cancel code<input required value=${f.token} onInput=${e => setF({ ...f, token: e.target.value.trim() })}/></label><button class="btn">Cancel appointment</button></form>${msg && html`<p class=${msg.ok ? 'ok' : 'err'}>${msg.t}</p>`}<//>`;
}

function Login({ onIn }) {
  const [f, setF] = useState({ email: '', password: '' }), [err, setErr] = useState('');
  return html`<${Page} title="Staff login"><form onSubmit=${async e => { e.preventDefault(); try { await api('/auth/login', { method: 'POST', body: f }); onIn(); } catch (x) { setErr(x.message); } }}>
    <label>Email<input type="email" required onInput=${e => setF({ ...f, email: e.target.value })}/></label><label>Password<input type="password" required onInput=${e => setF({ ...f, password: e.target.value })}/></label><button class="btn">Log in</button><p class="err">${err}</p></form><//>`;
}
function Overview() {
  const a = useApi('/appointments');
  if (!a) return html`<p>Loading…</p>`;
  const n = s => a.filter(x => x.status === s).length, rev = a.filter(x => ['confirmed', 'completed'].includes(x.status)).reduce((t, x) => t + +x.price_at_booking, 0);
  const up = a.filter(x => x.status === 'confirmed' && x.appointment_date >= today()).length;
  return html`<div class="stats">${[['Total', a.length], ['Upcoming', up], ['Completed', n('completed')], ['Cancelled', n('cancelled')], ['Est. revenue', eur(rev)]].map(([l, v]) => html`<div class="stat" key=${l}><b>${v}</b>${l}</div>`)}</div>
    <h3>Recent bookings</h3><${Table} rows=${a.slice(0, 5)}/>`;
}
const Table = ({ rows, onStatus }) => html`<div class="scroll"><table><tr><th>Ref</th><th>Customer</th><th>Service</th><th>Stylist</th><th>When</th><th>Price</th><th>Status</th></tr>${rows.map(r => html`<tr key=${r.id}><td>${r.reference}</td><td>${r.customer_name}<br/><span class="muted">${r.email}</span></td><td>${r.service_name}</td><td>${r.stylist_name}</td><td>${r.appointment_date} ${r.start_time.slice(0, 5)}</td><td>${eur(r.price_at_booking)}</td>
  <td>${onStatus ? html`<select value=${r.status} onChange=${e => onStatus(r.id, e.target.value)}>${['confirmed', 'completed', 'cancelled', 'no_show'].map(s => html`<option key=${s}>${s}</option>`)}</select>` : r.status}</td></tr>`)}</table></div>`;
function Appointments({ ro }) {
  const [q, setQ] = useState(''), [status, setStatus] = useState(''), [rows, setRows] = useState(null), [msg, setMsg] = useState('');
  const load = () => api(`/appointments?q=${encodeURIComponent(q)}&status=${status}`).then(setRows);
  useEffect(() => { load(); }, [q, status]);
  const change = async (id, s) => { try { await api('/appointments/' + id, { method: 'PUT', body: { status: s } }); setMsg(''); } catch (e) { setMsg(e.message); } load(); };
  return html`<div><input placeholder="Search name, email, reference" value=${q} onInput=${e => setQ(e.target.value)}/> <select value=${status} onChange=${e => setStatus(e.target.value)}><option value="">All statuses</option>${['confirmed', 'completed', 'cancelled', 'no_show'].map(s => html`<option key=${s}>${s}</option>`)}</select><p class="err">${msg}</p>${rows && html`<${Table} rows=${rows} onStatus=${ro ? null : change}/>`}</div>`;
}
function SvcRow({ s, reload }) {
  const [v, setV] = useState({ ...s, price: +s.price }), [m, setM] = useState('');
  const set = (k, x) => setV({ ...v, [k]: x });
  const save = async () => { try { await api(s.id ? '/services/' + s.id : '/services', { method: s.id ? 'PUT' : 'POST', body: { name: v.name, category: v.category, description: v.description || '', price: +v.price, duration: +v.duration, active: v.active } }); setM('Saved'); reload(); } catch (e) { setM(e.message); } };
  return html`<tr><td><input value=${v.name} onInput=${e => set('name', e.target.value)}/></td><td><input value=${v.category} onInput=${e => set('category', e.target.value)}/></td><td><input value=${v.description || ''} onInput=${e => set('description', e.target.value)}/></td>
    <td><input type="number" value=${v.price} onInput=${e => set('price', e.target.value)} style=${{ width: 70 }}/></td><td><input type="number" value=${v.duration} onInput=${e => set('duration', e.target.value)} style=${{ width: 70 }}/></td>
    <td><input type="checkbox" checked=${v.active} onChange=${e => set('active', e.target.checked)}/></td><td><button class="btn sm" onClick=${save}>${s.id ? 'Save' : 'Add'}</button> <span class="muted">${m}</span></td></tr>`;
}
function ServiceAdmin() {
  const [rows, setRows] = useState(null), [k, setK] = useState(0);
  const load = () => api('/admin/services').then(r => { setRows(r); setK(k + 1); });
  useEffect(() => { load(); }, []);
  return html`<div class="scroll"><table><tr><th>Name</th><th>Category</th><th>Description</th><th>Price €</th><th>Min</th><th>Active</th><th></th></tr>
    ${(rows || []).map(s => html`<${SvcRow} key=${s.id + '-' + s.name} s=${s} reload=${load}/>`)}<${SvcRow} key=${'new' + k} s=${{ name: '', category: 'Hair', description: '', price: 0, duration: 30, active: true }} reload=${load}/></table></div>`;
}
function Schedule({ user }) {
  const st = useApi('/stylists');
  const [sid, setSid] = useState(user.role === 'staff' ? user.stylist_id : null);
  const [days, setDays] = useState(null), [blocks, setBlocks] = useState([]), [msg, setMsg] = useState(''), [conf, setConf] = useState([]), [f, setF] = useState({ from: '', to: '', reason: '' });
  useEffect(() => { if (!sid && st && st.length) setSid(st[0].id); }, [st]);
  const load = () => api(`/stylists/${sid}/schedule`).then(r => {
    setBlocks(r.blocked); const d = {};
    for (let i = 0; i < 7; i++) {
      const rows = r.hours.filter(h => h.day_of_week === i);
      d[i] = rows.length ? { on: true, start: rows[0].start_time, end: rows[rows.length - 1].end_time, brk: rows.length > 1, bs: rows.length > 1 ? rows[0].end_time : '12:00', be: rows.length > 1 ? rows[1].start_time : '13:00' } : { on: false, start: '09:00', end: '17:00', brk: true, bs: '12:00', be: '13:00' };
    }
    setDays(d);
  });
  useEffect(() => { if (sid) { setConf([]); setMsg(''); load(); } }, [sid]);
  const set = (i, k, v) => setDays({ ...days, [i]: { ...days[i], [k]: v } });
  const save = async () => {
    const hours = [];
    for (const [i, d] of Object.entries(days)) if (d.on) { if (d.brk) hours.push({ day_of_week: +i, start_time: d.start, end_time: d.bs }, { day_of_week: +i, start_time: d.be, end_time: d.end }); else hours.push({ day_of_week: +i, start_time: d.start, end_time: d.end }); }
    try { await api(`/stylists/${sid}/schedule`, { method: 'PUT', body: { hours } }); setMsg('Schedule saved'); } catch (e) { setMsg(e.message); }
  };
  const add = async () => { try { const r = await api(`/stylists/${sid}/blocked-times`, { method: 'POST', body: { start_datetime: f.from, end_datetime: f.to, reason: f.reason } }); setConf(r.conflicts); setF({ from: '', to: '', reason: '' }); setMsg(''); load(); } catch (e) { setMsg(e.message); } };
  const T = (i, k) => html`<input type="time" value=${days[i][k]} onInput=${e => set(i, k, e.target.value)}/>`;
  return html`<div>${user.role === 'admin' && html`<label>Stylist<select value=${sid || ''} onChange=${e => setSid(+e.target.value)}>${(st || []).map(s => html`<option key=${s.id} value=${s.id}>${s.name}</option>`)}</select></label>`}
    ${days && html`<h3>Weekly working hours</h3><div class="scroll"><table><tr><th>Day</th><th>Works</th><th>From</th><th>To</th><th>Break</th></tr>
      ${[1, 2, 3, 4, 5, 6, 0].map(i => html`<tr key=${i}><td>${DAYS[i]}</td><td><input type="checkbox" checked=${days[i].on} onChange=${e => set(i, 'on', e.target.checked)}/></td>
        <td>${days[i].on && T(i, 'start')}</td><td>${days[i].on && T(i, 'end')}</td>
        <td>${days[i].on && html`<input type="checkbox" checked=${days[i].brk} onChange=${e => set(i, 'brk', e.target.checked)}/> ${days[i].brk && html`${T(i, 'bs')} ${T(i, 'be')}`}`}</td></tr>`)}</table></div><p><button class="btn" onClick=${save}>Save schedule</button> <span class="muted">${msg}</span></p>
    <h3>Time off</h3><label>From<input type="datetime-local" value=${f.from} onInput=${e => setF({ ...f, from: e.target.value })}/></label><label>To<input type="datetime-local" value=${f.to} onInput=${e => setF({ ...f, to: e.target.value })}/></label><label>Reason (optional)<input value=${f.reason} onInput=${e => setF({ ...f, reason: e.target.value })}/></label>
    <button class="btn" disabled=${!f.from || !f.to} onClick=${add}>Block this time</button>
    ${conf.length > 0 && html`<div class="card" style=${{ marginTop: '1rem' }}><p class="err"><b>Warning: ${conf.length} existing booking(s) overlap this time off.</b> They were not cancelled. Contact these customers and cancel or move them in Appointments:</p>${conf.map(x => html`<div key=${x.id}>${x.reference} · ${x.customer_name} · ${x.appointment_date} ${x.start_time.slice(0, 5)}</div>`)}</div>`}
    <h3>Upcoming time off</h3>${blocks.length === 0 ? html`<p class="muted">None.</p>` : blocks.map(b => html`<div class="row card" key=${b.id} style=${{ marginBottom: '.5rem' }}><span>${b.start_datetime.slice(0, 16).replace('T', ' ')} → ${b.end_datetime.slice(0, 16).replace('T', ' ')} ${b.reason && '· ' + b.reason}</span><button class="btn sm ghost" onClick=${async () => { await api('/blocked-times/' + b.id, { method: 'DELETE' }); load(); }}>Remove</button></div>`)}`}</div>`;
}
function Admin() {
  const [me, setMe] = useState(undefined), [tab, setTab] = useState('');
  const load = () => api('/auth/me').then(u => { setMe(u); setTab(u.role === 'admin' ? 'Overview' : 'Appointments'); }).catch(() => setMe(null));
  useEffect(() => { load(); }, []);
  if (me === undefined) return null;
  if (!me) return html`<${Login} onIn=${load}/>`;
  const T = me.role === 'admin' ? { Overview, Appointments, Services: ServiceAdmin, Schedules: Schedule } : { Appointments, 'My schedule': Schedule };
  const Cur = T[tab] || Appointments;
  return html`<${Page} title=${me.role === 'admin' ? 'Dashboard' : 'My dashboard'}><div class="tabs">${Object.keys(T).map(t => html`<button key=${t} class=${'btn sm' + (t === tab ? '' : ' ghost')} onClick=${() => setTab(t)}>${t}</button>`)}
    <button class="btn sm ghost" onClick=${async () => { await api('/auth/logout', { method: 'POST' }); setMe(null); }}>Log out</button></div><${Cur} user=${me} ro=${me.role !== 'admin'} key=${tab}/><//>`;
}

function App() {
  const [h, setH] = useState(location.hash.slice(1) || '/');
  useEffect(() => { const f = () => { setH(location.hash.slice(1) || '/'); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const [path, query = ''] = h.split('?');
  const R = { '/': Home, '/about': About, '/services': () => html`<${Page} title="Services & pricing"><${Services}/><//>`, '/team': () => html`<${Page} title="Our team"><${Team}/><//>`, '/gallery': () => html`<${Page} title="Gallery"><${Tiles} n=${9}/><//>`, '/contact': Contact, '/book': Book, '/cancel': Cancel, '/admin': Admin };
  const C = R[path] || Home;
  return html`<${Nav}/><${C} query=${query} key=${path}/><${Footer}/>${!['/book', '/admin', '/cancel'].includes(path) && html`<a class="fab" href="#/book">Book appointment</a>`}`;
}
ReactDOM.createRoot(document.getElementById('root')).render(html`<${App}/>`);
