// Kerangka tampilan aplikasi setelah login: sidebar menu, topbar (judul + info
// user + tombol keluar), area konten (children), dan footer.
import { useState, type ReactNode } from "react";
import type { User } from "../lib/api";
import "./app-layout.css";

// Daftar halaman yang tersedia di aplikasi.
export type Page = "dashboard" | "kpi" | "users";

type Props = {
  page: Page;
  user: User;
  onNavigate: (page: Page) => void;
  onLogout: () => void;
  children: ReactNode;
};

// Isi menu sidebar: key halaman, teks label, dan ikon SVG.
const MENU: { key: Page; label: string; icon: ReactNode }[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    icon: (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M1 1h6v6H1V1Zm8 0h6v4H9V1ZM1 9h6v6H1V9Zm8-2h6v8H9V7Z" />
      </svg>
    ),
  },
  {
    key: "kpi",
    label: "KPI Divisi",
    icon: (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M2 9h3v6H2V9Zm4.5-4h3v10h-3V5ZM11 2h3v13h-3V2Z" />
      </svg>
    ),
  },
  {
    key: "users",
    label: "Data Karyawan",
    icon: (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M5 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM5 9c-2.2 0-4 1.1-4 2.4V14h8v-2.6C9 10.1 7.2 9 5 9Zm7 .5c-.5 0-1 .1-1.4.2.9.6 1.4 1.4 1.4 2.3V14h4v-2.1c0-1.3-1.8-2.4-4-2.4Z" />
      </svg>
    ),
  },
];

// Judul yang tampil di topbar dan header konten untuk tiap halaman.
const JUDUL: Record<Page, string> = {
  dashboard: "Dashboard",
  kpi: "KPI Divisi",
  users: "Data Karyawan",
};

export default function AppLayout({ page, user, onNavigate, onLogout, children }: Props) {
  // Status buka/tutup sidebar untuk tampilan layar kecil (HP/tablet).
  const [sidebarTerbuka, setSidebarTerbuka] = useState(false);

  // Pindah halaman lalu tutup sidebar (di layar kecil).
  function pilihMenu(tujuan: Page) {
    onNavigate(tujuan);
    setSidebarTerbuka(false);
  }

  // Huruf pertama nama user untuk ditampilkan di avatar.
  const inisial = user.nama.trim().charAt(0).toUpperCase();

  return (
    <div className={`app-shell${sidebarTerbuka ? " app-shell--sidebar-open" : ""}`}>
      <aside className="sidebar">
        <div className="sidebar__brand">
          <span className="sidebar__logo">AJB</span>
          <span className="sidebar__brand-text">Dashboard</span>
        </div>

        <nav className="sidebar__nav">
          <p className="sidebar__section">Menu Utama</p>
          {MENU.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`sidebar__link${page === item.key ? " is-active" : ""}`}
              onClick={() => pilihMenu(item.key)}
            >
              <span className="sidebar__icon">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar__footer">v1.0.0</div>
      </aside>

      <div
        className="sidebar-overlay"
        onClick={() => setSidebarTerbuka(false)}
        aria-hidden="true"
      />

      <div className="app-main">
        <header className="topbar">
          <button
            type="button"
            className="topbar__toggle"
            onClick={() => setSidebarTerbuka((buka) => !buka)}
            aria-label="Buka menu"
          >
            <span />
            <span />
            <span />
          </button>

          <h1 className="topbar__title">{JUDUL[page]}</h1>

          <div className="topbar__user">
            <span className="topbar__avatar">{inisial}</span>
            <span className="topbar__identity">
              <strong>{user.nama}</strong>
              <small>
                {user.role === "admin" ? "Admin" : "User"} · {user.stb}
              </small>
            </span>
            <button type="button" className="topbar__logout" onClick={onLogout}>
              Keluar
            </button>
          </div>
        </header>

        <div className="content-wrapper">
          <div className="content-header">
            <h2>{JUDUL[page]}</h2>
            <p className="content-header__breadcrumb">
              Home / {JUDUL[page]}
            </p>
          </div>

          <div className="content">{children}</div>
        </div>

        <footer className="app-footer">
          Dashboard Karyawan · Sekretariat RUA Dekom © 2026
        </footer>
      </div>
    </div>
  );
}
