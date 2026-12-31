-- One photo a day for your journal. `value` is encrypted before it gets here. A photo never changes:
-- another photo has another id, and which day it belongs to is only written on that day's page.
CREATE TABLE photos (
  owner TEXT NOT NULL REFERENCES owners (id) ON DELETE CASCADE,
  id    TEXT NOT NULL,
  at    INTEGER NOT NULL,
  size  INTEGER NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (owner, id)
);
-- Lists the photos without reading them.
CREATE INDEX photos_list ON photos (owner, id, at, size);
