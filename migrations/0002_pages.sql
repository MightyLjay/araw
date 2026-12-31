-- Your journal: what is remembered of each day, and what you write about it. `value` is encrypted
-- before it gets here, so the database only shows which days have a page.
-- The daily clean-up never touches this table. A page you empty keeps its row with no value, so your
-- other devices hear about it. `seq` works as it does for items, and is also the version of the row.
CREATE TABLE pages (
  owner TEXT NOT NULL REFERENCES owners (id) ON DELETE CASCADE,
  key   TEXT NOT NULL,
  value TEXT,
  at    INTEGER NOT NULL,
  seq   INTEGER NOT NULL,
  PRIMARY KEY (owner, key)
);
CREATE INDEX pages_by_seq ON pages (owner, seq, key);
