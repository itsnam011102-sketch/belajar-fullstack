// File ini mengurus autentikasi: login (membuat token JWT) dan pengecekan token
// untuk melindungi endpoint yang butuh login (middleware requireAuth).
package main

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// Masa berlaku token login: 12 jam sejak dibuat.
const tokenTTL = 12 * time.Hour

// Error khusus yang nanti dicocokkan handler untuk menentukan kode HTTP.
var (
	ErrInvalidCredentials = errors.New("username atau password salah")
	ErrInactiveUser       = errors.New("akun tidak aktif")
)

// jwtSecret mengambil kunci rahasia untuk menandatangani token dari env JWT_SECRET.
// Jika tidak di-set, memakai secret default (hanya aman untuk development).
func jwtSecret() []byte {
	if secret := os.Getenv("JWT_SECRET"); secret != "" {
		return []byte(secret)
	}
	return []byte("dev-secret-ajb-ganti-di-produksi")
}

// loginRequest adalah bentuk body JSON yang dikirim saat login.
type loginRequest struct {
	STB      string `json:"stb"`
	Password string `json:"password"`
}

// tokenClaims adalah isi token JWT: siapa yang login (STB, role) + waktu berlaku.
type tokenClaims struct {
	STB  string `json:"stb"`
	Role string `json:"role"`
	jwt.RegisteredClaims
}

// AuthHandler menyimpan dependensi Store untuk mengecek user di database.
type AuthHandler struct {
	Store *UserStore
}

// Login menangani POST /api/login: validasi input, cek STB + password ke database,
// lalu balas dengan token JWT dan data user.
func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req loginRequest

	// Batasi ukuran body 1 MB dan tolak field JSON yang tidak dikenal.
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "body JSON tidak valid")
		return
	}

	req.STB = strings.TrimSpace(req.STB)
	if req.STB == "" || req.Password == "" {
		writeError(w, http.StatusBadRequest, "username dan password wajib diisi")
		return
	}

	// Authenticate mencocokkan password memakai fungsi crypt() di PostgreSQL.
	user, err := h.Store.Authenticate(r.Context(), req.STB, req.Password)
	if errors.Is(err, ErrInvalidCredentials) {
		writeError(w, http.StatusUnauthorized, "Username atau password salah")
		return
	}
	if errors.Is(err, ErrInactiveUser) {
		writeError(w, http.StatusForbidden, "akun tidak aktif, hubungi admin")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "gagal memproses login")
		return
	}

	// Buat token JWT dari data user yang berhasil login.
	token, err := signToken(user)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "gagal membuat token")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"token": token,
		"user":  user,
	})
}

// signToken membuat string token JWT yang ditandatangani dengan HS256.
func signToken(user User) (string, error) {
	sekarang := time.Now()
	claims := tokenClaims{
		STB:  user.STB,
		Role: user.Role,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   user.ID,
			IssuedAt:  jwt.NewNumericDate(sekarang),
			ExpiresAt: jwt.NewNumericDate(sekarang.Add(tokenTTL)),
		},
	}

	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(jwtSecret())
}

// requireAuth adalah middleware (penjaga) yang dipasang di rute terlindungi.
// Alurnya: ambil header "Authorization: Bearer <token>" -> verifikasi JWT ->
// jika valid lanjut ke handler berikutnya, jika tidak balas 401 Unauthorized.
func requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := r.Header.Get("Authorization")
		token, ok := strings.CutPrefix(header, "Bearer ")
		if !ok || strings.TrimSpace(token) == "" {
			writeError(w, http.StatusUnauthorized, "silakan login terlebih dahulu")
			return
		}

		claims := &tokenClaims{}
		parsed, err := jwt.ParseWithClaims(strings.TrimSpace(token), claims, func(t *jwt.Token) (any, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, errors.New("algoritma token tidak didukung")
			}
			return jwtSecret(), nil
		})

		if err != nil {
			if errors.Is(err, jwt.ErrTokenExpired) {
				writeError(w, http.StatusUnauthorized, "sesi berakhir, silakan login ulang")
				return
			}
			writeError(w, http.StatusUnauthorized, "token tidak valid")
			return
		}
		if !parsed.Valid {
			writeError(w, http.StatusUnauthorized, "token tidak valid")
			return
		}

		next.ServeHTTP(w, r)
	})
}

// logConfig hanya mencetak peringatan bila JWT_SECRET belum diset.
func logConfig() {
	if os.Getenv("JWT_SECRET") == "" {
		log.Println("peringatan: JWT_SECRET belum di-set, memakai secret default (hanya untuk development)")
	}
}
