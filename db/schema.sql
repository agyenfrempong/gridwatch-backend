-- GridWatch GH database schema
-- Runs automatically when the server starts (safe to run many times).

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(10)  NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  area          VARCHAR(100),               -- city / suburb / neighbourhood
  backup_setup  VARCHAR(30) DEFAULT 'None'  -- Inverter, Solar, Power Bank, Generator, None
                CHECK (backup_setup IN ('Inverter', 'Solar', 'Power Bank', 'Generator', 'None')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
  id                 SERIAL PRIMARY KEY,
  user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  area               VARCHAR(100) NOT NULL,
  status             VARCHAR(20)  NOT NULL CHECK (status IN ('Power On', 'Outage', 'Low Voltage')),
  estimated_duration VARCHAR(50),
  notes              TEXT,
  is_verified        BOOLEAN NOT NULL DEFAULT FALSE,   -- set by an admin
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One row per user per report they confirmed (prevents double voting)
CREATE TABLE IF NOT EXISTS report_confirmations (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_id  INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, report_id)
);

-- Educational Safety & Energy-Saving guides
CREATE TABLE IF NOT EXISTS tips (
  id         SERIAL PRIMARY KEY,
  title      VARCHAR(150) NOT NULL,
  category   VARCHAR(40)  NOT NULL,   -- Surge Protection, Load Management, Battery Care, Generator Safety, Energy Saving
  content    TEXT NOT NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tip_id     INTEGER NOT NULL REFERENCES tips(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, tip_id)
);

-- Official safety advisories published by admins
CREATE TABLE IF NOT EXISTS advisories (
  id         SERIAL PRIMARY KEY,
  title      VARCHAR(150) NOT NULL,
  message    TEXT NOT NULL,
  area       VARCHAR(100),             -- NULL means it applies everywhere
  severity   VARCHAR(10) NOT NULL DEFAULT 'Info' CHECK (severity IN ('Info', 'Warning', 'Urgent')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_area    ON reports (LOWER(area));
CREATE INDEX IF NOT EXISTS idx_reports_created ON reports (created_at DESC);
