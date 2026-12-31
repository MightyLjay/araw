-- Your gym: workouts, weigh-ins, routines, your own exercises and how the 3D body looks. It works as the
-- pages of the journal do: `value` is encrypted before it gets here, so the database only shows on which
-- days there is something. The daily clean-up never touches this table.
CREATE TABLE gym (
  owner TEXT NOT NULL REFERENCES owners (id) ON DELETE CASCADE,
  key   TEXT NOT NULL,
  value TEXT,
  at    INTEGER NOT NULL,
  seq   INTEGER NOT NULL,
  PRIMARY KEY (owner, key)
);
CREATE INDEX gym_by_seq ON gym (owner, seq, key);
