// File ini berisi model User, validasi input user, dan handler HTTP untuk
// CRUD (tambah, baca, ubah, hapus) data karyawan di endpoint /api/users.
package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
)

// User adalah bentuk data user yang dikirim ke frontend (tanpa password).
type User struct {
	ID        string    `json:"id"`
	Nama      string    `json:"nama"`
	STB       string    `json:"stb"`
	Role      string    `json:"role"`
	IsActive  bool      `json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// userRequest adalah payload dari frontend. IsActive dibuat pointer agar
// bisa membedakan "tidak dikirim" (pakai default true) dari false.
type userRequest struct {
	Nama     string `json:"nama"`
	STB      string `json:"stb"`
	Role     string `json:"role"`
	IsActive *bool  `json:"is_active"`
}

// normalize merapikan input (spasi di-trim, role huruf kecil) dan memvalidasi:
// nama & STB wajib, role hanya "admin" atau "user", is_active default true.
func (r *userRequest) normalize() error {
	r.Nama = strings.TrimSpace(r.Nama)
	r.STB = strings.TrimSpace(r.STB)
	r.Role = strings.ToLower(strings.TrimSpace(r.Role))

	if r.Nama == "" {
		return errors.New("nama wajib diisi")
	}
	if r.STB == "" {
		return errors.New("stb wajib diisi")
	}
	if r.Role == "" {
		r.Role = "user"
	}
	if r.Role != "admin" && r.Role != "user" {
		return errors.New("role harus 'admin' atau 'user'")
	}
	if r.IsActive == nil {
		aktif := true
		r.IsActive = &aktif
	}
	return nil
}

// UserHandler menyimpan Store dan menyediakan method handler per endpoint.
type UserHandler struct {
	Store *UserStore
}

// List menangani GET /api/users -> mengembalikan seluruh daftar user (JSON).
func (h *UserHandler) List(w http.ResponseWriter, r *http.Request) {
	users, err := h.Store.List(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "gagal mengambil data users")
		return
	}
	writeJSON(w, http.StatusOK, users)
}

// Get menangani GET /api/users/{id} -> mengambil satu user.
func (h *UserHandler) Get(w http.ResponseWriter, r *http.Request) {
	user, err := h.Store.Get(r.Context(), r.PathValue("id"))
	if errors.Is(err, ErrNotFound) {
		writeError(w, http.StatusNotFound, "user tidak ditemukan")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "gagal mengambil user")
		return
	}
	writeJSON(w, http.StatusOK, user)
}

// Create menangani POST /api/users -> membuat user baru.
func (h *UserHandler) Create(w http.ResponseWriter, r *http.Request) {
	req, ok := decodeUserRequest(w, r)
	if !ok {
		return
	}

	user, err := h.Store.Create(r.Context(), req)
	if err != nil {
		if isInvalidUUID(err) {
			writeError(w, http.StatusBadRequest, "format id tidak valid")
			return
		}
		if isUniqueViolation(err) {
			writeError(w, http.StatusConflict, "stb sudah terdaftar")
			return
		}
		writeError(w, http.StatusInternalServerError, "gagal menyimpan user")
		return
	}
	writeJSON(w, http.StatusCreated, user)
}

// Update menangani PUT /api/users/{id} -> mengubah data user.
func (h *UserHandler) Update(w http.ResponseWriter, r *http.Request) {
	req, ok := decodeUserRequest(w, r)
	if !ok {
		return
	}

	user, err := h.Store.Update(r.Context(), r.PathValue("id"), req)
	if errors.Is(err, ErrNotFound) {
		writeError(w, http.StatusNotFound, "user tidak ditemukan")
		return
	}
	if err != nil {
		if isInvalidUUID(err) {
			writeError(w, http.StatusBadRequest, "format id tidak valid")
			return
		}
		if isUniqueViolation(err) {
			writeError(w, http.StatusConflict, "stb sudah terdaftar")
			return
		}
		writeError(w, http.StatusInternalServerError, "gagal memperbarui user")
		return
	}
	writeJSON(w, http.StatusOK, user)
}

// Delete menangani DELETE /api/users/{id} -> menghapus user.
func (h *UserHandler) Delete(w http.ResponseWriter, r *http.Request) {
	err := h.Store.Delete(r.Context(), r.PathValue("id"))
	if errors.Is(err, ErrNotFound) {
		writeError(w, http.StatusNotFound, "user tidak ditemukan")
		return
	}
	if err != nil {
		if isInvalidUUID(err) {
			writeError(w, http.StatusBadRequest, "format id tidak valid")
			return
		}
		writeError(w, http.StatusInternalServerError, "gagal menghapus user")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// decodeUserRequest membaca body JSON menjadi userRequest lalu memvalidasinya.
// Mengembalikan ok=false jika tidak valid (respons error sudah ditulis).
func decodeUserRequest(w http.ResponseWriter, r *http.Request) (userRequest, bool) {
	var req userRequest
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	decoder.DisallowUnknownFields()

	if err := decoder.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "body JSON tidak valid")
		return userRequest{}, false
	}
	if err := req.normalize(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return userRequest{}, false
	}
	return req, true
}

// writeJSON adalah helper untuk menulis respons JSON dengan status HTTP tertentu.
func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if data != nil {
		json.NewEncoder(w).Encode(data)
	}
}

// writeError adalah helper untuk membalas error dengan format {"error": "..."}.
func writeError(w http.ResponseWriter, status int, pesan string) {
	writeJSON(w, status, map[string]string{"error": pesan})
}
