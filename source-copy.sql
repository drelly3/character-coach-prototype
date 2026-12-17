CREATE TABLE IF NOT EXISTS source_copy(ref TEXT PRIMARY KEY, profile TEXT NOT NULL, nonce_hash TEXT NOT NULL, zone TEXT NOT NULL, expires INTEGER NOT NULL, share_id TEXT UNIQUE REFERENCES share(id), connected INTEGER NOT NULL DEFAULT 0 CHECK(connected IN (0,1)));
CREATE INDEX IF NOT EXISTS source_copy_expiry ON source_copy(expires);
