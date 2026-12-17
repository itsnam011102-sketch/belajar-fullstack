// File ini adalah titik awal (entry point) aplikasi backend Go.
// Tugasnya: membuka koneksi PostgreSQL, mendaftarkan semua rute/endpoint API,
// lalu menjalankan server HTTP di port 8080 (bisa diubah lewat env PORT).
package main

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Pesan adalah struktur data yang dikirim balik oleh endpoint /api/halo.
// Tag `json:"..."` menentukan nama field saat dikonversi ke JSON.
type Pesan struct {
	Judul string `json:"judul"`
	Isi   string `json:"isi"`
}

// haloHandler menangani GET /api/halo — hanya untuk tes cepat apakah server hidup.
func haloHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	data := Pesan{
		Judul: "Halo dari Backend Go!",
		Isi:   "Server berhasil jalan di port 8080.",
	}

	json.NewEncoder(w).Encode(data)
}

// main adalah fungsi utama yang dijalankan pertama kali saat program dimulai.
func main() {
	ctx := context.Background()

	// Alamat koneksi PostgreSQL diambil dari env DATABASE_URL; jika tidak ada,
	// dipakai nilai default untuk development lokal.
	dbURL := getenv("DATABASE_URL",
		"postgres://postgres:postgres@localhost:5432/postgres?sslmode=disable")

	// pgxpool membuat kumpulan koneksi (connection pool) yang dipakai ulang.
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		log.Fatalf("konfigurasi database tidak valid: %v", err)
	}
	defer pool.Close() // tutup koneksi saat program selesai

	// Ping ke database dengan batas waktu 5 detik untuk memastikan koneksi hidup.
	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		log.Fatalf("gagal konek ke PostgreSQL (%s): %v", dbURL, err)
	}
	log.Println("terhubung ke PostgreSQL")

	logConfig() // beri peringatan jika JWT_SECRET belum di-set

	// Store = lapisan akses database; Handler = lapisan penerima request HTTP.
	store := &UserStore{DB: pool}
	userHandler := &UserHandler{Store: store}
	authHandler := &AuthHandler{Store: store}

	// mux adalah router yang memetakan URL + method ke fungsi handler.
	mux := http.NewServeMux()
	mux.HandleFunc("/api/halo", haloHandler)
	mux.HandleFunc("POST /api/login", authHandler.Login)
	// requireAuth membungkus handler agar hanya bisa diakses jika punya token JWT valid.
	mux.Handle("GET /api/users", requireAuth(http.HandlerFunc(userHandler.List)))
	mux.Handle("POST /api/users", requireAuth(http.HandlerFunc(userHandler.Create)))
	mux.Handle("GET /api/users/{id}", requireAuth(http.HandlerFunc(userHandler.Get)))
	mux.Handle("PUT /api/users/{id}", requireAuth(http.HandlerFunc(userHandler.Update)))
	mux.Handle("DELETE /api/users/{id}", requireAuth(http.HandlerFunc(userHandler.Delete)))

	addr := ":" + getenv("PORT", "8080")
	log.Printf("Server jalan di http://localhost%s", addr)
	// withCORS membungkus router agar browser dari alamat lain boleh memanggil API.
	if err := http.ListenAndServe(addr, withCORS(mux)); err != nil {
		log.Fatalf("server berhenti: %v", err)
	}
}

// getenv mengambil nilai environment variable; kalau kosong/tidak diset,
// mengembalikan nilai fallback (default).
func getenv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

// withCORS menambahkan header CORS ke setiap respons dan menangani preflight
// OPTIONS, supaya frontend (port 5173) boleh memanggil backend (port 8080).
func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Max-Age", "600")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
