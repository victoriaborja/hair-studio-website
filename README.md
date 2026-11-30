[README (1).md](https://github.com/user-attachments/files/35612195/README.1.md)
# STUDIO – Hair & Beauty

A full-stack salon website with online booking and an admin dashboard. Portfolio project for a Business Information Technology degree. The salon is fictional; testimonials, address and images are sample content.

## Run it
1. Install Docker Desktop and open a terminal in this folder.
2. `docker-compose up --build` (or `docker compose up --build`)
3. Open http://localhost:4000 (staff login: http://localhost:4000/#/admin)

Development logins (change them with a `.env` file, see `.env.example`, before any real use):
- Admin: `admin@studio.test` / `admin12345`
- Stylist: `staff@studio.test` / `staff12345` (sees only their own bookings and schedule)

Emails run in **test mode** until `SMTP_*` is set: the confirmation is printed in the terminal and nothing is sent. Reset the database with `docker-compose down -v`.

## Architecture
Browser (React) ⇄ one Node.js/Express server (website + REST API) ⇄ PostgreSQL. Docker Compose runs two containers: the app and the database. React is loaded in the browser from a CDN (internet needed).

## Features
- Public site: home, about, services and pricing, team, gallery, contact.
- Booking: service → stylist (or any available) → day → time → details → confirm, with a live summary and a confirmation reference. If a stylist is full, the page shows who is free.
- Availability is calculated on the server each time from service duration, stylist hours and breaks, salon opening hours, time off and existing bookings. Nothing is stored as "available".
- Double bookings are prevented by a transaction plus a database constraint on overlapping time ranges.
- Customers cancel with a reference and private code up to a configurable number of hours before.
- Admin dashboard: overview stats, appointment search/filter/status, services (prices, durations, active), stylists (details, services offered), schedules and time off, business settings (opening hours, cancellation policy, contact info).
- Time off that overlaps existing bookings returns a warning listing the affected customers; nothing is cancelled automatically.
- Roles: admins manage everything; stylists manage only their own schedule and view their own bookings.

## Database
`users`, `stylists`, `services`, `stylist_services`, `customers`, `working_hours`, `blocked_times`, `appointments`, `settings`, all with foreign keys and checks. Prices are saved with each booking. Deleting a service, stylist or appointment deactivates or cancels it so history stays intact.

## Security
bcrypt password hashing, JWT in an httpOnly cookie, role checks on the server, zod validation on every endpoint, parameterised SQL, login rate limiting, no internal errors exposed, secrets in environment variables.

## Tests
Jest + Supertest against a real PostgreSQL database (`npm install && npm test` with `DATABASE_URL` pointing at a throwaway database; the tests drop the `public` schema). Covers availability, booking, double and overlapping bookings, past dates, validation, authentication, cancellation, time off and settings.

## Known limitations
- No image upload: stylist photos are referenced by file path inside `public/images`.
- The contact form is a demo and does not store messages.
- Images are generated illustrations; add `.jpg` files with the same names to replace them.
- Booking days are not greyed out when fully booked.
- No browser/UI tests.
