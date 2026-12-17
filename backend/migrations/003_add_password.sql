-- Migration: 003_add_password
-- Menambahkan password login untuk semua karyawan.
-- Default password: ajb1912 (bcrypt per baris, salt unik via gen_salt).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;

UPDATE users
SET password_hash = crypt('ajb1912', gen_salt('bf', 10))
WHERE password_hash IS NULL;

ALTER TABLE users ALTER COLUMN password_hash SET NOT NULL;

-- User baru yang dibuat lewat API otomatis memakai default password yang sama.
ALTER TABLE users
    ALTER COLUMN password_hash
    SET DEFAULT crypt('ajb1912', gen_salt('bf', 10));

COMMENT ON COLUMN users.password_hash IS
    'Hash bcrypt (pgcrypto). Password awal seluruh karyawan: ajb1912';
