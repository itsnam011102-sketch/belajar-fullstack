// Komponen utama aplikasi. Mengatur:
// - apakah user sudah login (session) atau harus tampil halaman login,
// - halaman mana yang sedang dibuka (dashboard / kpi / users),
// - memuat data user dari backend dan menyimpannya di state.
import { useCallback, useEffect, useState } from "react";
import AppLayout, { type Page } from "./componen/app-layout";
import DashboardPage from "./componen/dashboard-page";
import KpiPage from "./componen/kpi-page";
import LoginPage from "./componen/login-page";
import UsersPage from "./componen/users-page";
import {
  ApiError,
  clearSession,
  fetchUsers,
  getSession,
  setSession,
  type Session,
  type User,
} from "./lib/api";

export default function App() {
  // session = data login (token + user) yang disimpan di localStorage.
  const [session, setSessionState] = useState<Session | null>(() => getSession());
  // page = halaman aktif yang ditampilkan di sidebar.
  const [page, setPage] = useState<Page>("dashboard");
  // users = daftar karyawan yang diambil dari backend.
  const [users, setUsers] = useState<User[]>([]);
  // sudahMuat = penanda apakah pengambilan data pertama sudah selesai.
  const [sudahMuat, setSudahMuat] = useState(false);
  const [error, setError] = useState("");
  // reloadKey dinaikkan untuk memicu pemuatan ulang data dari backend.
  const [reloadKey, setReloadKey] = useState(0);

  // logout menghapus session dan mereset semua state ke kondisi awal.
  const logout = useCallback(() => {
    clearSession();
    setSessionState(null);
    setUsers([]);
    setSudahMuat(false);
    setError("");
    setPage("dashboard");
  }, []);

  // Setiap kali session berubah (baru login) atau reloadKey berubah, ambil data user.
  useEffect(() => {
    if (!session) return;

    let aktif = true; // mencegah update state jika komponen sudah tidak dipakai

    fetchUsers()
      .then((data) => {
        if (!aktif) return;
        setUsers(data);
        setSudahMuat(true);
        setError("");
      })
      .catch((err: unknown) => {
        if (!aktif) return;
        if (err instanceof ApiError && err.status === 401) {
          // Token tidak valid/kedaluwarsa -> paksa logout.
          logout();
          return;
        }
        setError(err instanceof Error ? err.message : "Gagal memuat data user");
      });

    return () => {
      aktif = false;
    };
  }, [session, reloadKey, logout]);

  // Dipanggil oleh LoginPage setelah login berhasil.
  function handleLogin(hasil: Session) {
    setSession(hasil);
    setSessionState(hasil);
    setUsers([]);
    setSudahMuat(false);
    setError("");
    setPage("dashboard");
  }

  // muatUlang memicu pemuatan ulang data dengan menaikkan reloadKey.
  function muatUlang() {
    setReloadKey((n) => n + 1);
  }

  // Jika belum login, hanya tampilkan halaman login.
  if (!session) {
    return <LoginPage onLogin={handleLogin} />;
  }

  const loading = !sudahMuat && !error;

  return (
    <AppLayout
      page={page}
      user={session.user}
      onNavigate={setPage}
      onLogout={logout}
    >
      {page === "dashboard" ? (
        <DashboardPage
          users={users}
          loading={loading}
          error={error}
          onRetry={muatUlang}
        />
      ) : page === "kpi" ? (
        <KpiPage />
      ) : (
        <UsersPage
          users={users}
          loading={loading}
          error={error}
          onRetry={muatUlang}
          onRefresh={muatUlang}
          onUnauthorized={logout}
        />
      )}
    </AppLayout>
  );
}
