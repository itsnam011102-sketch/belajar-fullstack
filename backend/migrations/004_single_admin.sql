-- Migration: 004_single_admin
-- Satu akun admin utama dengan username "admin" dan password "admin123".
-- Admin lain dari seed (jabatan kepala) diturunkan menjadi user.

BEGIN;

INSERT INTO users (nama, stb, role, is_active, password_hash)
VALUES (
    'Administrator',
    'admin',
    'admin',
    TRUE,
    crypt('admin123', gen_salt('bf', 10))
)
ON CONFLICT (stb) DO UPDATE
SET nama          = EXCLUDED.nama,
    role          = 'admin',
    is_active     = TRUE,
    password_hash = crypt('admin123', gen_salt('bf', 10));

UPDATE users
SET role = 'user'
WHERE role = 'admin'
  AND stb <> 'admin';

COMMIT;
