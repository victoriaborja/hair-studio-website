process.env.JWT_SECRET = 'test'; process.env.NODE_ENV = 'test';
process.env.ADMIN_EMAIL = 'admin@test.io'; process.env.ADMIN_PASSWORD = 'pw12345678';
const request = require('supertest'), { app, pool, init } = require('./server');
const nextWeekday = () => { const d = new Date(); do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); return d.toLocaleDateString('sv'); };
const body = (o = {}) => ({ serviceId: 2, stylistId: 1, date: nextWeekday(), time: '10:00', customer: { name: 'Test User', email: 't@t.io' }, ...o });
beforeAll(async () => { await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); await init(); });
afterAll(() => pool.end());
test('lists availability and respects the lunch break', async () => {
  const r = await request(app).get('/api/availability').query({ serviceId: 2, stylistId: 1, date: nextWeekday() });
  expect(r.body.slots).toContain('09:00'); expect(r.body.slots).not.toContain('12:00');
});
test('books, then blocks double and overlapping bookings', async () => {
  expect((await request(app).post('/api/appointments').send(body())).status).toBe(201);
  expect((await request(app).post('/api/appointments').send(body())).status).toBe(409);
  expect((await request(app).post('/api/appointments').send(body({ time: '10:15' }))).status).toBe(409);
});
test('rejects past dates and invalid input', async () => {
  expect((await request(app).post('/api/appointments').send(body({ date: '2020-01-06' }))).status).toBe(409);
  expect((await request(app).post('/api/appointments').send({ foo: 1 })).status).toBe(400);
});
test('admin routes need auth; cancelling frees the slot', async () => {
  expect((await request(app).get('/api/appointments')).status).toBe(401);
  expect((await request(app).post('/api/auth/login').send({ email: 'admin@test.io', password: 'wrong' })).status).toBe(401);
  const cookie = (await request(app).post('/api/auth/login').send({ email: 'admin@test.io', password: 'pw12345678' })).headers['set-cookie'];
  const list = await request(app).get('/api/appointments').set('Cookie', cookie);
  expect(list.body.length).toBe(1);
  await request(app).delete(`/api/appointments/${list.body[0].id}`).set('Cookie', cookie);
  expect((await request(app).post('/api/appointments').send(body())).status).toBe(201);
});
test('time off removes slots and warns about clashing bookings', async () => {
  const cookie = (await request(app).post('/api/auth/login').send({ email: 'admin@test.io', password: 'pw12345678' })).headers['set-cookie'];
  const d = nextWeekday();
  const r = await request(app).post('/api/stylists/1/blocked-times').set('Cookie', cookie).send({ start_datetime: `${d}T09:00`, end_datetime: `${d}T12:00`, reason: 'Sick' });
  expect(r.status).toBe(201); expect(r.body.conflicts.length).toBe(1);
  const a = await request(app).get('/api/availability').query({ serviceId: 2, stylistId: 1, date: d });
  expect(a.body.slots).not.toContain('09:00');
});
