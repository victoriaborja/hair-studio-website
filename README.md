# STUDIO – Hair & Beauty (backend)
1. Install Docker Desktop and open a terminal in this folder.
2. Run `docker-compose up --build` (or `docker compose up --build`).
3. Open http://localhost:4000/api/health
Stylist demo login: staff@studio.test / staff12345 (sees only their own bookings and schedule).
Default admin login: admin@studio.test / admin12345 (development only; change via a .env file, see .env.example, before any real use).
Emails run in TEST MODE (printed in the terminal) until SMTP_* is set.
Tests (use a throwaway database; it drops the public schema): `npm install && npm test` with DATABASE_URL set.
