-- Migration: 001_create_users
-- Database: PostgreSQL 13+

-- Membuat tabel users untuk menyimpan data karyawan yang bisa login.
-- IF NOT EXISTS membuat perintah ini aman dijalankan berulang kali.
CREATE TABLE IF NOT EXISTS users (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(), -- id unik otomatis
    nama       VARCHAR(150) NOT NULL, -- nama lengkap karyawan
    stb        VARCHAR(50)  NOT NULL, -- nomor STB, dipakai sebagai username login
    role       VARCHAR(30)  NOT NULL DEFAULT 'user', -- hak akses: admin atau user
    is_active  BOOLEAN      NOT NULL DEFAULT TRUE, -- false = tidak boleh login
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(), -- waktu data dibuat
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(), -- waktu terakhir diubah

    -- Batasan (constraint): role hanya boleh admin/user, STB tidak boleh kembar.
    CONSTRAINT users_role_check CHECK (role IN ('admin', 'user')),
    CONSTRAINT users_stb_unique UNIQUE (stb)
);

-- Index mempercepat pencarian/filter berdasarkan status aktif dan role.
CREATE INDEX IF NOT EXISTS idx_users_is_active ON users (is_active);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

-- Trigger untuk mengisi updated_at otomatis setiap kali baris diubah.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Pasang trigger: setiap UPDATE pada tabel users, updated_at otomatis jadi NOW().
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();
