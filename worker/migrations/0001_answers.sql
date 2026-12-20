CREATE TABLE answers (
  flight_id    TEXT NOT NULL,
  key_hash     TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  reason30     TEXT,
  notice       TEXT,
  refreshments TEXT,
  offered      TEXT,
  hotel        TEXT,
  status       TEXT,
  status_time  TEXT,
  told_via     TEXT,
  PRIMARY KEY (flight_id, key_hash)
) WITHOUT ROWID;

CREATE INDEX answers_updated_at ON answers (updated_at);
