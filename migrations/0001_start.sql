-- One row per person who can sign in. `google` is their Google key, encrypted.
-- `seq` goes up with every change, so a device can ask for what is new since it last looked.
-- `era` is new after everything is deleted, so a device knows its old `seq` means nothing now.
CREATE TABLE owners (
  id     TEXT PRIMARY KEY,
  google TEXT,
  era    TEXT NOT NULL,
  seq    INTEGER NOT NULL DEFAULT 0
);

-- One row per signed-in browser. Only a fingerprint of its cookie is kept.
CREATE TABLE sessions (
  hash  TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES owners (id) ON DELETE CASCADE,
  until INTEGER NOT NULL
);

-- To-dos, next steps, and events on their way to Google. A deleted one keeps its row for a while
-- with no value, so your other devices hear about it.
CREATE TABLE items (
  owner TEXT NOT NULL REFERENCES owners (id) ON DELETE CASCADE,
  key   TEXT NOT NULL,
  value TEXT,
  at    INTEGER NOT NULL,
  seq   INTEGER NOT NULL,
  PRIMARY KEY (owner, key)
);
CREATE INDEX items_by_seq ON items (owner, seq);
