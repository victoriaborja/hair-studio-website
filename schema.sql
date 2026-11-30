CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'admin' CHECK(role IN('admin','staff')));
CREATE TABLE IF NOT EXISTS stylists(id SERIAL PRIMARY KEY,name TEXT NOT NULL,biography TEXT,profile_image TEXT,specializations TEXT,active BOOLEAN NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS services(id SERIAL PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL DEFAULT 'Hair',description TEXT,price NUMERIC(8,2) NOT NULL CHECK(price>=0),duration INT NOT NULL CHECK(duration>0),active BOOLEAN NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS stylist_services(stylist_id INT REFERENCES stylists(id) ON DELETE CASCADE,service_id INT REFERENCES services(id) ON DELETE CASCADE,PRIMARY KEY(stylist_id,service_id));
CREATE TABLE IF NOT EXISTS customers(id SERIAL PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,phone TEXT);
CREATE TABLE IF NOT EXISTS working_hours(id SERIAL PRIMARY KEY,stylist_id INT NOT NULL REFERENCES stylists(id) ON DELETE CASCADE,day_of_week INT NOT NULL CHECK(day_of_week BETWEEN 0 AND 6),start_time TIME NOT NULL,end_time TIME NOT NULL,CHECK(end_time>start_time));
CREATE TABLE IF NOT EXISTS blocked_times(id SERIAL PRIMARY KEY,stylist_id INT NOT NULL REFERENCES stylists(id) ON DELETE CASCADE,start_datetime TIMESTAMP NOT NULL,end_datetime TIMESTAMP NOT NULL,reason TEXT,CHECK(end_datetime>start_datetime));
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS appointments(
 id SERIAL PRIMARY KEY,reference VARCHAR(12) UNIQUE NOT NULL,cancel_token VARCHAR(64) NOT NULL,
 customer_id INT NOT NULL REFERENCES customers(id),stylist_id INT NOT NULL REFERENCES stylists(id),service_id INT NOT NULL REFERENCES services(id),
 appointment_date DATE NOT NULL,start_time TIME NOT NULL,end_time TIME NOT NULL CHECK(end_time>start_time),
 price_at_booking NUMERIC(8,2) NOT NULL,status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN('confirmed','completed','cancelled','no_show')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 EXCLUDE USING gist(stylist_id WITH =,tsrange(appointment_date+start_time,appointment_date+end_time) WITH &&) WHERE(status IN('confirmed','completed')));
ALTER TABLE users ADD COLUMN IF NOT EXISTS stylist_id INT REFERENCES stylists(id) ON DELETE SET NULL;
