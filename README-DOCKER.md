# Menjalankan dengan Docker

Semua service (PostgreSQL, backend Go, frontend React/Nginx) ada di `docker-compose.yml`.

## Jalankan

```bash
docker compose up -d --build
```

- Frontend: http://localhost:3000
- Backend API: http://localhost:8080
- PostgreSQL: localhost:5432 (user `postgres`, password `postgres`, database `belajar`)

Login admin: STB `admin`, password `admin123`.
Karyawan: STB masing-masing, password `ajb1912`.

## Berhenti

```bash
docker compose down
```

Hapus database juga (hati-hati, data hilang):

```bash
docker compose down -v
```

## Catatan

- Migration di `backend/migrations/` dijalankan otomatis saat volume database masih kosong.
- Jika migration diubah dan ingin dibuat ulang dari awal, jalankan `docker compose down -v` lalu `docker compose up -d --build`.
- Ganti `JWT_SECRET` lewat environment variable sebelum dipakai di produksi.
