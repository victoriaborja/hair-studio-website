// STUDIO – Hair & Beauty: the whole backend in one file (API, booking rules, auth, email, database setup).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const express = require('express'), helmet = require('helmet'), cors = require('cors'), cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken'), rateLimit = require('express-rate-limit');
const nodemailer = require('nodemailer'), { Pool, types } = require('pg'), { z } = require('zod');

// ===== Database connection =====
types.setTypeParser(1082, v => v); types.setTypeParser(1114, v => v); // DATE and TIMESTAMP stay plain strings // keep DATE as 'YYYY-MM-DD' string
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// ===== Login check (who may call admin routes) =====
const requireRole = (...roles) => (req, res, next) => {
  try {
    const p = jwt.verify(req.cookies.token, process.env.JWT_SECRET);
    if (!roles.includes(p.role)) return res.status(403).json({ error: 'Forbidden' });
    req.user = p; next();
  } catch { res.status(401).json({ error: 'Authentication required' }); }
};
const admin = requireRole('admin');
const staff = requireRole('admin', 'staff');

// ===== Availability calculator =====
const toMin = t => { const [h, m] = t.split(':'); return +h * 60 + +m; };
const toStr = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const STEP = 15;

// Returns free start times like ['09:00','09:15']. All booking rules live here (backend only).
async function slotsFor(q, { stylistId, serviceId, date }) {
  const svc = (await q.query('SELECT duration FROM services WHERE id=$1 AND active', [serviceId])).rows[0];
  if (!svc) return [];
  const offers = await q.query(
    'SELECT 1 FROM stylist_services ss JOIN stylists s ON s.id=ss.stylist_id WHERE ss.stylist_id=$1 AND ss.service_id=$2 AND s.active', [stylistId, serviceId]);
  if (!offers.rowCount) return [];
  const dow = new Date(date + 'T00:00:00').getDay();
  const open = JSON.parse((await q.query("SELECT value FROM settings WHERE key='opening_hours'")).rows[0]?.value || '{}')[dow];
  if (!open) return [];
  const [oS, oE] = [toMin(open[0]), toMin(open[1])];
  const wh = (await q.query('SELECT start_time,end_time FROM working_hours WHERE stylist_id=$1 AND day_of_week=$2', [stylistId, dow])).rows;
  const busy = (await q.query(
    "SELECT start_time,end_time FROM appointments WHERE stylist_id=$1 AND appointment_date=$2 AND status IN('confirmed','completed')", [stylistId, date]))
    .rows.map(r => [toMin(r.start_time), toMin(r.end_time)]);
  (await q.query(
    `SELECT EXTRACT(EPOCH FROM (GREATEST(start_datetime,$2::timestamp)-$2::timestamp))/60 s,
            EXTRACT(EPOCH FROM (LEAST(end_datetime,$2::timestamp+interval '1 day')-$2::timestamp))/60 e
     FROM blocked_times WHERE stylist_id=$1 AND start_datetime<$2::timestamp+interval '1 day' AND end_datetime>$2::timestamp`, [stylistId, date]))
    .rows.forEach(r => busy.push([Number(r.s), Number(r.e)]));
  const now = new Date(), today = now.toLocaleDateString('sv');
  if (date < today) return [];
  const nowMin = date === today ? now.getHours() * 60 + now.getMinutes() : -1;
  const out = [];
  for (const w of wh) {
    for (let t = Math.max(toMin(w.start_time), oS); t + svc.duration <= Math.min(toMin(w.end_time), oE); t += STEP) {
      if (t > nowMin && !busy.some(([bs, be]) => t < be && t + svc.duration > bs)) out.push(toStr(t));
    }
  }
  return out;
}

// ===== Email (test mode when SMTP_HOST is empty) =====
// TEST MODE when SMTP_HOST is empty: the email is printed to the log, nothing is sent.
async function sendConfirmation(a) {
  const text = `Hi ${a.customer_name},\n\nYour appointment at STUDIO is confirmed.\nReference: ${a.reference}\nService: ${a.service_name}\nStylist: ${a.stylist_name}\nWhen: ${a.appointment_date} at ${a.start_time.slice(0, 5)}\nPrice: ${a.price_at_booking} EUR\n\nTo cancel (free up to ${process.env.CANCEL_HOURS || 24}h before), use reference ${a.reference} and this code: ${a.cancel_token}\n`;
  if (!process.env.SMTP_HOST) { console.log(`[EMAIL TEST MODE] to ${a.email}\n${text}`); return; }
  const t = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: +process.env.SMTP_PORT, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  await t.sendMail({ from: process.env.MAIL_FROM, to: a.email, subject: `STUDIO booking ${a.reference}`, text });
}

// ===== Booking with transaction =====
const err = (status, message) => Object.assign(new Error(message), { status });

async function book(pool, { serviceId, stylistId, date, time, customer }) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const ids = stylistId ? [stylistId]
      : (await c.query('SELECT stylist_id FROM stylist_services WHERE service_id=$1 ORDER BY stylist_id', [serviceId])).rows.map(r => r.stylist_id);
    let chosen = null;
    for (const id of ids) {
      await c.query('SELECT id FROM stylists WHERE id=$1 FOR UPDATE', [id]); // serialize bookings per stylist
      if ((await slotsFor(c, { stylistId: id, serviceId, date })).includes(time)) { chosen = id; break; }
    }
    if (!chosen) throw err(409, 'That time is not available');
    const svc = (await c.query('SELECT price,duration FROM services WHERE id=$1', [serviceId])).rows[0];
    const cu = (await c.query(
      'INSERT INTO customers(name,email,phone) VALUES($1,$2,$3) ON CONFLICT(email) DO UPDATE SET name=$1,phone=$3 RETURNING id',
      [customer.name, customer.email.toLowerCase(), customer.phone || null])).rows[0];
    const ap = (await c.query(
      `INSERT INTO appointments(reference,cancel_token,customer_id,stylist_id,service_id,appointment_date,start_time,end_time,price_at_booking)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [crypto.randomBytes(4).toString('hex').toUpperCase(), crypto.randomBytes(16).toString('hex'), cu.id, chosen, serviceId, date, time, toStr(toMin(time) + svc.duration), svc.price])).rows[0];
    await c.query('COMMIT');
    return ap.id;
  } catch (e) {
    await c.query('ROLLBACK');
    if (e.code === '23P01') throw err(409, 'That time was just taken');
    throw e;
  } finally { c.release(); }
}

// ===== API routes =====
const router = express.Router();
const wrap = f => (req, res, next) => f(req, res).catch(next);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// ---- Auth
router.post('/auth/login', rateLimit({ windowMs: 15 * 60e3, limit: process.env.NODE_ENV === 'test' ? 1000 : 10 }), wrap(async (req, res) => {
  const { email, password } = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
  const u = (await pool.query('SELECT * FROM users WHERE email=$1', [email.toLowerCase()])).rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash))) throw err(401, 'Invalid credentials');
  const token = jwt.sign({ id: u.id, role: u.role, stylist_id: u.stylist_id }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 3600e3 });
  res.json({ id: u.id, name: u.name, role: u.role, stylist_id: u.stylist_id });
}));
router.post('/auth/logout', (req, res) => { res.clearCookie('token'); res.json({ ok: true }); });

// ---- Services (delete = deactivate, so booking history stays intact)
const svcBody = z.object({ name: z.string().min(1), category: z.string().default('Hair'), description: z.string().default(''), price: z.number().min(0), duration: z.number().int().min(5), active: z.boolean().default(true) });
router.get('/services', wrap(async (req, res) => res.json((await pool.query('SELECT * FROM services WHERE active ORDER BY category,id')).rows)));
router.get('/services/:id', wrap(async (req, res) => {
  const r = (await pool.query('SELECT * FROM services WHERE id=$1', [+req.params.id])).rows[0];
  if (!r) throw err(404, 'Not found'); res.json(r);
}));
router.post('/services', admin, wrap(async (req, res) => {
  const b = svcBody.parse(req.body);
  res.status(201).json((await pool.query('INSERT INTO services(name,category,description,price,duration,active) VALUES($1,$2,$3,$4,$5,$6) RETURNING *', [b.name, b.category, b.description, b.price, b.duration, b.active])).rows[0]);
}));
router.put('/services/:id', admin, wrap(async (req, res) => {
  const b = svcBody.parse(req.body);
  const r = (await pool.query('UPDATE services SET name=$1,category=$2,description=$3,price=$4,duration=$5,active=$6 WHERE id=$7 RETURNING *', [b.name, b.category, b.description, b.price, b.duration, b.active, +req.params.id])).rows[0];
  if (!r) throw err(404, 'Not found'); res.json(r);
}));
router.delete('/services/:id', admin, wrap(async (req, res) => { await pool.query('UPDATE services SET active=false WHERE id=$1', [+req.params.id]); res.status(204).end(); }));

// ---- Stylists
const styBody = z.object({ name: z.string().min(1), biography: z.string().default(''), profile_image: z.string().nullish(), specializations: z.string().default(''), active: z.boolean().default(true), serviceIds: z.array(z.number().int()).default([]) });
router.get('/stylists', wrap(async (req, res) => res.json((await pool.query(
  `SELECT s.*, COALESCE(array_agg(ss.service_id) FILTER (WHERE ss.service_id IS NOT NULL),'{}') AS service_ids FROM stylists s LEFT JOIN stylist_services ss ON ss.stylist_id=s.id WHERE s.active GROUP BY s.id ORDER BY s.id`)).rows)));
router.get('/stylists/:id', wrap(async (req, res) => {
  const r = (await pool.query('SELECT * FROM stylists WHERE id=$1', [+req.params.id])).rows[0];
  if (!r) throw err(404, 'Not found'); res.json(r);
}));
const saveStylist = async (id, b) => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const s = id ? (await c.query('UPDATE stylists SET name=$1,biography=$2,profile_image=$3,specializations=$4,active=$5 WHERE id=$6 RETURNING *', [b.name, b.biography, b.profile_image, b.specializations, b.active, id])).rows[0]
      : (await c.query('INSERT INTO stylists(name,biography,profile_image,specializations,active) VALUES($1,$2,$3,$4,$5) RETURNING *', [b.name, b.biography, b.profile_image, b.specializations, b.active])).rows[0];
    if (!s) throw err(404, 'Not found');
    await c.query('DELETE FROM stylist_services WHERE stylist_id=$1', [s.id]);
    for (const sid of b.serviceIds) await c.query('INSERT INTO stylist_services VALUES($1,$2)', [s.id, sid]);
    await c.query('COMMIT'); return s;
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
};
router.post('/stylists', admin, wrap(async (req, res) => res.status(201).json(await saveStylist(null, styBody.parse(req.body)))));
router.put('/stylists/:id', admin, wrap(async (req, res) => res.json(await saveStylist(+req.params.id, styBody.parse(req.body)))));
router.delete('/stylists/:id', admin, wrap(async (req, res) => { await pool.query('UPDATE stylists SET active=false WHERE id=$1', [+req.params.id]); res.status(204).end(); }));

// ---- Availability
router.get('/availability', wrap(async (req, res) => {
  const q = z.object({ serviceId: z.coerce.number().int(), stylistId: z.coerce.number().int().optional(), date }).parse(req.query);
  const ids = q.stylistId ? [q.stylistId] : (await pool.query('SELECT stylist_id FROM stylist_services WHERE service_id=$1 ORDER BY stylist_id', [q.serviceId])).rows.map(r => r.stylist_id);
  const by = {}; // time -> stylists free then (the first one is who "any stylist" gets)
  for (const id of ids) (await slotsFor(pool, { ...q, stylistId: id })).forEach(t => (by[t] = by[t] || []).push(id));
  res.json({ date: q.date, slots: Object.keys(by).sort(), byStylist: by });
}));

// ---- Appointments
const detail = `SELECT a.*, c.name customer_name, c.email, c.phone, s.name stylist_name, sv.name service_name FROM appointments a JOIN customers c ON c.id=a.customer_id JOIN stylists s ON s.id=a.stylist_id JOIN services sv ON sv.id=a.service_id`;
const pub = ({ cancel_token, ...r }) => r;
router.post('/appointments', wrap(async (req, res) => {
  const b = z.object({ serviceId: z.number().int(), stylistId: z.number().int().optional(), date, time: z.string().regex(/^\d{2}:\d{2}$/),
    customer: z.object({ name: z.string().min(2).max(100), email: z.string().email(), phone: z.string().max(30).optional() }) }).parse(req.body);
  const id = await book(pool, b);
  const a = (await pool.query(detail + ' WHERE a.id=$1', [id])).rows[0];
  sendConfirmation(a).catch(e => console.error('Email failed:', e.message));
  res.status(201).json(a); // token is returned only here, so the confirmation page can offer cancellation
}));
router.get('/appointments/lookup', wrap(async (req, res) => {
  const a = (await pool.query(detail + ' WHERE a.reference=$1 AND a.cancel_token=$2', [req.query.reference, req.query.token])).rows[0];
  if (!a) throw err(404, 'Booking not found'); res.json(pub(a));
}));
router.post('/appointments/cancel', wrap(async (req, res) => {
  const { reference, token } = z.object({ reference: z.string(), token: z.string() }).parse(req.body);
  const a = (await pool.query('SELECT * FROM appointments WHERE reference=$1 AND cancel_token=$2', [reference, token])).rows[0];
  if (!a) throw err(404, 'Booking not found');
  if (a.status !== 'confirmed') throw err(400, 'Booking cannot be cancelled');
  const hours = +((await pool.query("SELECT value FROM settings WHERE key='cancellation_hours'")).rows[0]?.value ?? 24);
  if (new Date(`${a.appointment_date}T${a.start_time}`) - Date.now() < hours * 3600e3) throw err(403, `Cancellations must be made at least ${hours} hours before the appointment`);
  await pool.query("UPDATE appointments SET status='cancelled' WHERE id=$1", [a.id]); res.json({ status: 'cancelled' });
}));
router.get('/appointments', staff, wrap(async (req, res) => {
  const { status, q } = req.query;
  res.json((await pool.query(detail + ' WHERE ($1::text IS NULL OR a.status=$1) AND ($2::text IS NULL OR c.name ILIKE $2 OR c.email ILIKE $2 OR a.reference ILIKE $2) AND ($3::int IS NULL OR a.stylist_id=$3) ORDER BY a.appointment_date DESC,a.start_time DESC', [status || null, q ? `%${q}%` : null, req.user.role === 'staff' ? req.user.stylist_id : null])).rows.map(pub));
}));
router.get('/appointments/:id', admin, wrap(async (req, res) => {
  const a = (await pool.query(detail + ' WHERE a.id=$1', [+req.params.id])).rows[0];
  if (!a) throw err(404, 'Not found'); res.json(pub(a));
}));
router.put('/appointments/:id', admin, wrap(async (req, res) => {
  const { status } = z.object({ status: z.enum(['confirmed', 'completed', 'cancelled', 'no_show']) }).parse(req.body);
  try {
    const r = await pool.query('UPDATE appointments SET status=$1 WHERE id=$2 RETURNING id,status', [status, +req.params.id]);
    if (!r.rowCount) throw err(404, 'Not found'); res.json(r.rows[0]);
  } catch (e) { if (e.code === '23P01') throw err(409, 'Slot now taken; cannot reactivate'); throw e; }
}));
router.delete('/appointments/:id', admin, wrap(async (req, res) => { await pool.query("UPDATE appointments SET status='cancelled' WHERE id=$1", [+req.params.id]); res.status(204).end(); }));

// ---- Extra routes used by the website
router.get('/auth/me', staff, (req, res) => res.json(req.user));
router.get('/admin/services', admin, wrap(async (req, res) => res.json((await pool.query('SELECT * FROM services ORDER BY category,id')).rows)));
router.get('/settings', wrap(async (req, res) => {
  const o = Object.fromEntries((await pool.query('SELECT key,value FROM settings')).rows.map(r => [r.key, r.value]));
  res.json({ opening_hours: JSON.parse(o.opening_hours || '{}'), cancellation_hours: +o.cancellation_hours || 24 });
}));

// ---- Schedules and time off (admin: any stylist; staff: only their own)
const canEdit = (req, id) => req.user.role === 'admin' || (req.user.role === 'staff' && req.user.stylist_id === id);
const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
router.get('/stylists/:id/schedule', staff, wrap(async (req, res) => {
  const id = +req.params.id; if (!canEdit(req, id)) throw err(403, 'Forbidden');
  res.json({
    hours: (await pool.query("SELECT day_of_week, to_char(start_time,'HH24:MI') start_time, to_char(end_time,'HH24:MI') end_time FROM working_hours WHERE stylist_id=$1 ORDER BY day_of_week,start_time", [id])).rows,
    blocked: (await pool.query('SELECT * FROM blocked_times WHERE stylist_id=$1 AND end_datetime>now() ORDER BY start_datetime', [id])).rows });
}));
router.put('/stylists/:id/schedule', staff, wrap(async (req, res) => {
  const id = +req.params.id; if (!canEdit(req, id)) throw err(403, 'Forbidden');
  const { hours } = z.object({ hours: z.array(z.object({ day_of_week: z.number().int().min(0).max(6), start_time: hhmm, end_time: hhmm })) }).parse(req.body);
  if (hours.some(h => h.end_time <= h.start_time)) throw err(400, 'End time must be after start time');
  const c = await pool.connect();
  try {
    await c.query('BEGIN'); await c.query('DELETE FROM working_hours WHERE stylist_id=$1', [id]);
    for (const h of hours) await c.query('INSERT INTO working_hours(stylist_id,day_of_week,start_time,end_time) VALUES($1,$2,$3,$4)', [id, h.day_of_week, h.start_time, h.end_time]);
    await c.query('COMMIT'); res.json({ ok: true });
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}));
router.post('/stylists/:id/blocked-times', staff, wrap(async (req, res) => {
  const id = +req.params.id; if (!canEdit(req, id)) throw err(403, 'Forbidden');
  const dt = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
  const b = z.object({ start_datetime: dt, end_datetime: dt, reason: z.string().max(200).default('') }).parse(req.body);
  if (b.end_datetime <= b.start_datetime) throw err(400, 'End must be after start');
  const block = (await pool.query('INSERT INTO blocked_times(stylist_id,start_datetime,end_datetime,reason) VALUES($1,$2,$3,$4) RETURNING *', [id, b.start_datetime, b.end_datetime, b.reason])).rows[0];
  const conflicts = (await pool.query(
    `SELECT a.id,a.reference,a.appointment_date,a.start_time,c.name customer_name FROM appointments a JOIN customers c ON c.id=a.customer_id
     WHERE a.stylist_id=$1 AND a.status='confirmed' AND tsrange(a.appointment_date+a.start_time,a.appointment_date+a.end_time) && tsrange($2::timestamp,$3::timestamp)`, [id, b.start_datetime, b.end_datetime])).rows;
  res.status(201).json({ block, conflicts }); // existing bookings are not cancelled automatically: the admin decides
}));
router.delete('/blocked-times/:id', staff, wrap(async (req, res) => {
  const b = (await pool.query('SELECT stylist_id FROM blocked_times WHERE id=$1', [+req.params.id])).rows[0];
  if (!b) throw err(404, 'Not found'); if (!canEdit(req, b.stylist_id)) throw err(403, 'Forbidden');
  await pool.query('DELETE FROM blocked_times WHERE id=$1', [+req.params.id]); res.status(204).end();
}));

// ===== Express app =====
const app = express();
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'] } } }), cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }), express.json({ limit: '100kb' }), cookieParser());
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api', router);
app.use(express.static(path.join(__dirname, 'public'))); // the website
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((e, req, res, next) => {
  if (e.name === 'ZodError') return res.status(400).json({ error: 'Validation failed', details: e.issues.map(i => `${i.path.join('.')}: ${i.message}`) });
  if (!e.status) console.error(e);
  res.status(e.status || 500).json({ error: e.status ? e.message : 'Internal server error' }); // never leak internals
});

// ===== First-start setup: tables, admin user, sample data =====
async function initCore() {
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  if (!(await pool.query('SELECT 1 FROM users LIMIT 1')).rowCount)
    await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES('Admin',$1,$2,'admin')", [process.env.ADMIN_EMAIL, await bcrypt.hash(process.env.ADMIN_PASSWORD, 12)]);
  if (!(await pool.query('SELECT 1 FROM services LIMIT 1')).rowCount) {
    const sv = [["Women's haircut", 'Cut', 'Consultation, wash, cut and style.', 65, 60], ["Men's haircut", 'Cut', 'Precision cut and finish.', 40, 30],
      ['Hair coloring', 'Colour', 'Full colour with gloss.', 90, 120], ['Balayage', 'Colour', 'Hand-painted natural highlights.', 150, 180], ['Blow-dry', 'Styling', 'Wash and blow-dry.', 35, 30]];
    for (const s of sv) await pool.query('INSERT INTO services(name,category,description,price,duration) VALUES($1,$2,$3,$4,$5)', s);
    for (const n of ['Aino Virtanen', 'Mikko Laine']) {
      const id = (await pool.query('INSERT INTO stylists(name,biography,specializations) VALUES($1,$2,$3) RETURNING id', [n, 'Sample stylist biography.', 'Cuts, colour'])).rows[0].id;
      await pool.query('INSERT INTO stylist_services SELECT $1,id FROM services', [id]);
      for (let d = 1; d <= 5; d++) await pool.query("INSERT INTO working_hours(stylist_id,day_of_week,start_time,end_time) VALUES($1,$2,'09:00','12:00'),($1,$2,'13:00','17:00')", [id, d]); // 12-13 break
    }
    await pool.query("INSERT INTO settings VALUES('opening_hours',$1),('cancellation_hours',$2) ON CONFLICT DO NOTHING", [JSON.stringify({ 1: ['09:00', '18:00'], 2: ['09:00', '18:00'], 3: ['09:00', '18:00'], 4: ['09:00', '18:00'], 5: ['09:00', '18:00'], 6: ['10:00', '16:00'] }), process.env.CANCEL_HOURS || '24']);
  }
};

async function init() {
  await initCore(); // demo stylist login (development default): staff@studio.test, linked to the first stylist
  const first = (await pool.query('SELECT id FROM stylists ORDER BY id LIMIT 1')).rows[0];
  if (first && !(await pool.query("SELECT 1 FROM users WHERE role='staff'")).rowCount)
    await pool.query("INSERT INTO users(name,email,password_hash,role,stylist_id) VALUES('Aino (stylist)','staff@studio.test',$1,'staff',$2)", [await bcrypt.hash(process.env.STAFF_PASSWORD || 'staff12345', 12), first.id]);
}

// ===== Start =====
if (require.main === module) init().then(() => app.listen(4000, () => console.log('STUDIO API on :4000'))).catch(e => { console.error(e); process.exit(1); });
module.exports = { app, init, pool };
