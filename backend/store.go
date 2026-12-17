// File ini adalah lapisan akses database (store) untuk tabel users.
// Semua perintah SQL (SELECT/INSERT/UPDATE/DELETE) ada di sini, terpisah dari
// kode HTTP, supaya handler di user.go lebih mudah dibaca.
package main

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ErrNotFound dipakai saat user dengan id tertentu tidak ada di database.
var ErrNotFound = errors.New("user tidak ditemukan")

// userColumns adalah daftar kolom yang selalu diambil agar urutan scan konsisten.
const userColumns = "id, nama, stb, role, is_active, created_at, updated_at"

// UserStore menyimpan koneksi database yang dipakai oleh semua method di bawah.
type UserStore struct {
	DB *pgxpool.Pool
}

// List mengambil semua user dari database, diurutkan dari yang terbaru.
func (s *UserStore) List(ctx context.Context) ([]User, error) {
	rows, err := s.DB.Query(ctx,
		"SELECT "+userColumns+" FROM users ORDER BY created_at DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	// pgx.CollectRows selalu mengembalikan slice kosong, bukan nil,
	// sehingga JSON-nya menjadi [] dan bukan null.
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (User, error) {
		return scanUser(row)
	})
}

// Get mengambil satu user berdasarkan id (UUID).
func (s *UserStore) Get(ctx context.Context, id string) (User, error) {
	row := s.DB.QueryRow(ctx,
		"SELECT "+userColumns+" FROM users WHERE id = $1", id)

	user, err := scanUser(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, ErrNotFound
	}
	return user, err
}

// Create menyimpan user baru. RETURNING mengembalikan baris yang baru dibuat
// (termasuk id, created_at, dll) agar bisa langsung dikirim ke frontend.
func (s *UserStore) Create(ctx context.Context, req userRequest) (User, error) {
	row := s.DB.QueryRow(ctx,
		"INSERT INTO users (nama, stb, role, is_active) VALUES ($1, $2, $3, $4) RETURNING "+userColumns,
		req.Nama, req.STB, req.Role, *req.IsActive)

	return scanUser(row)
}

// Update mengubah data user berdasarkan id. Jika id tidak ada -> ErrNotFound.
func (s *UserStore) Update(ctx context.Context, id string, req userRequest) (User, error) {
	row := s.DB.QueryRow(ctx,
		"UPDATE users SET nama = $2, stb = $3, role = $4, is_active = $5 WHERE id = $1 RETURNING "+userColumns,
		id, req.Nama, req.STB, req.Role, *req.IsActive)

	user, err := scanUser(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, ErrNotFound
	}
	return user, err
}

// Authenticate mencocokkan STB + password memakai bcrypt (crypt) di PostgreSQL.
func (s *UserStore) Authenticate(ctx context.Context, stb, password string) (User, error) {
	row := s.DB.QueryRow(ctx,
		"SELECT "+userColumns+" FROM users WHERE stb = $1 AND password_hash = crypt($2, password_hash)",
		stb, password)

	user, err := scanUser(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, ErrInvalidCredentials
	}
	if err != nil {
		return User{}, err
	}
	if !user.IsActive {
		return User{}, ErrInactiveUser
	}
	return user, nil
}

// Delete menghapus user berdasarkan id. Jika tidak ada baris terhapus -> ErrNotFound.
func (s *UserStore) Delete(ctx context.Context, id string) error {
	tag, err := s.DB.Exec(ctx, "DELETE FROM users WHERE id = $1", id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// rowScanner adalah interface kecil agar scanUser bisa menerima satu baris
// hasil QueryRow (pgx.Row) maupun baris dari iterator CollectRows.
type rowScanner interface {
	Scan(dest ...any) error
}

// scanUser menyalin kolom-kolom hasil query ke field struct User.
func scanUser(row rowScanner) (User, error) {
	var user User
	err := row.Scan(
		&user.ID,
		&user.Nama,
		&user.STB,
		&user.Role,
		&user.IsActive,
		&user.CreatedAt,
		&user.UpdatedAt,
	)
	return user, err
}

// isUniqueViolation mendeteksi pelanggaran constraint UNIQUE (stb sudah dipakai).
func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

// isInvalidUUID mendeteksi nilai yang tidak bisa dibaca sebagai uuid (22P02).
func isInvalidUUID(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "22P02"
}
