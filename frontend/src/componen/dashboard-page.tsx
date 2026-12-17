// Halaman Dashboard: menampilkan 4 kotak statistik karyawan (total, aktif,
// non-aktif, admin), tabel 5 karyawan terbaru, dan ringkasan status.
import { useMemo, type ReactNode } from "react";
import type { User } from "../lib/api";
import "./dashboard-page.css";

type Props = {
  users: User[];
  loading: boolean;
  error: string;
  onRetry: () => void;
};

export default function DashboardPage({ users, loading, error, onRetry }: Props) {
  // Hitung statistik dari daftar users (dihitung ulang hanya saat users berubah).
  const statistik = useMemo(() => {
    const total = users.length;
    const aktif = users.filter((u) => u.is_active).length;
    const admin = users.filter((u) => u.role === "admin").length;
    return {
      total,
      aktif,
      nonaktif: total - aktif,
      admin,
      persenAktif: total ? Math.round((aktif / total) * 100) : 0,
      persenAdmin: total ? Math.round((admin / total) * 100) : 0,
    };
  }, [users]);

  // Ambil 5 karyawan terbaru berdasarkan created_at, lalu STB.
  const terbaru = useMemo(() => {
    return [...users]
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.stb.localeCompare(a.stb))
      .slice(0, 5);
  }, [users]);

  // Jika gagal memuat data, tampilkan pesan error + tombol coba lagi.
  if (error) {
    return (
      <div className="card">
        <div className="card__body dashboard__error">
          <span>{error}</span>
          <button type="button" onClick={onRetry}>
            Coba lagi
          </button>
        </div>
      </div>
    );
  }

  // Definisi 4 kotak statistik beserta warna dan ikonnya.
  const kotak: { label: string; nilai: number; warna: string; ikon: ReactNode }[] = [
    {
      label: "Total Karyawan",
      nilai: statistik.total,
      warna: "info",
      ikon: (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M5 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM5 9c-2.2 0-4 1.1-4 2.4V14h8v-2.6C9 10.1 7.2 9 5 9Zm7 .5c-.5 0-1 .1-1.4.2.9.6 1.4 1.4 1.4 2.3V14h4v-2.1c0-1.3-1.8-2.4-4-2.4Z" />
        </svg>
      ),
    },
    {
      label: "Aktif",
      nilai: statistik.aktif,
      warna: "success",
      ikon: (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M13.8 3.2 6.5 10.5 2.2 6.2l1.4-1.4 2.9 2.9 5.9-5.9 1.4 1.4Z" />
        </svg>
      ),
    },
    {
      label: "Non-aktif",
      nilai: statistik.nonaktif,
      warna: "danger",
      ikon: (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M11.9 4.1 8 8l3.9 3.9-1.1 1.1L6.9 9.1 3 13l-1.1-1.1 3.9-3.9-3.9-3.9L3 3l3.9 3.9L10.8 3l1.1 1.1Z" />
        </svg>
      ),
    },
    {
      label: "Admin",
      nilai: statistik.admin,
      warna: "warning",
      ikon: (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1.5l2 4 4.5.6-3.3 3.2.8 4.5L8 11.7 4 13.8l.8-4.5L1.5 6.1 6 5.5l2-4Z" />
        </svg>
      ),
    },
  ];

  return (
    <>
      <div className="dashboard__boxes">
        {kotak.map((box) => (
          <div key={box.label} className={`small-box small-box--${box.warna}`}>
            <div className="small-box__body">
              <p className="small-box__value">{loading ? "—" : box.nilai}</p>
              <p className="small-box__label">{box.label}</p>
            </div>
            <span className="small-box__icon" aria-hidden="true">
              {box.ikon}
            </span>
          </div>
        ))}
      </div>

      <div className="dashboard__grid">
        <div className="card">
          <div className="card__header">Karyawan Terbaru</div>
          <div className="card__body dashboard__table-body">
            <table className="dashboard__table">
              <thead>
                <tr>
                  <th scope="col">Nama</th>
                  <th scope="col">STB</th>
                  <th scope="col">Role</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={3} className="dashboard__empty">
                      Memuat data…
                    </td>
                  </tr>
                ) : terbaru.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="dashboard__empty">
                      Belum ada data.
                    </td>
                  </tr>
                ) : (
                  terbaru.map((user) => (
                    <tr key={user.id}>
                      <td>{user.nama}</td>
                      <td className="dashboard__mono">{user.stb}</td>
                      <td>{user.role === "admin" ? "Admin" : "User"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card__header">Ringkasan Status</div>
          <div className="card__body dashboard__ringkasan">
            <div className="dashboard__row">
              <span>Karyawan aktif</span>
              <strong>
                {statistik.aktif} / {statistik.total} ({statistik.persenAktif}%)
              </strong>
            </div>
            <div className="dashboard__bar">
              <span style={{ width: `${statistik.persenAktif}%` }} />
            </div>

            <div className="dashboard__row">
              <span>Karyawan non-aktif</span>
              <strong>{statistik.nonaktif}</strong>
            </div>

            <div className="dashboard__row">
              <span>Role admin</span>
              <strong>
                {statistik.admin} ({statistik.persenAdmin}%)
              </strong>
            </div>
            <div className="dashboard__bar dashboard__bar--admin">
              <span style={{ width: `${statistik.persenAdmin}%` }} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
