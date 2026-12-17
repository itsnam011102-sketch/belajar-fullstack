// Halaman Data Karyawan: menampilkan tabel semua user dengan fitur cari,
// filter role/status, tombol edit (membuka modal EditUserModal), dan hapus.
import { useMemo, useState } from "react";
import {
  ApiError,
  deleteUser,
  updateUser,
  type Role,
  type User,
  type UserInput,
} from "../lib/api";
import "./users-page.css";

type FilterRole = "semua" | Role;
type FilterStatus = "semua" | "aktif" | "nonaktif";

type Props = {
  users: User[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  onRefresh: () => void;
  onUnauthorized: () => void;
};

export default function UsersPage({
  users,
  loading,
  error,
  onRetry,
  onRefresh,
  onUnauthorized,
}: Props) {
  // State filter pencarian dan modal edit.
  const [cari, setCari] = useState("");
  const [filterRole, setFilterRole] = useState<FilterRole>("semua");
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("semua");
  const [editing, setEditing] = useState<User | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [aksiError, setAksiError] = useState("");

  const kataKunci = cari.trim().toLowerCase();

  // Daftar user yang lolos pencarian + filter role + filter status.
  const hasil = useMemo(() => {
    return users.filter((user) => {
      const cocokCari =
        kataKunci === "" ||
        user.nama.toLowerCase().includes(kataKunci) ||
        user.stb.toLowerCase().includes(kataKunci);

      const cocokRole = filterRole === "semua" || user.role === filterRole;

      const cocokStatus =
        filterStatus === "semua" ||
        (filterStatus === "aktif" ? user.is_active : !user.is_active);

      return cocokCari && cocokRole && cocokStatus;
    });
  }, [users, kataKunci, filterRole, filterStatus]);

  const adaFilter =
    kataKunci !== "" || filterRole !== "semua" || filterStatus !== "semua";

  // Mengosongkan semua filter.
  function resetFilter() {
    setCari("");
    setFilterRole("semua");
    setFilterStatus("semua");
  }

  // Hapus user setelah konfirmasi; jika token kedaluwarsa (401) paksa logout.
  async function hapus(user: User) {
    const setuju = window.confirm(
      `Hapus user "${user.nama}" (STB ${user.stb})? Tindakan ini tidak bisa dibatalkan.`,
    );
    if (!setuju) return;

    setAksiError("");
    setBusyId(user.id);
    try {
      await deleteUser(user.id);
      onRefresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setAksiError(err instanceof Error ? err.message : "Gagal menghapus user");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="card users-page">
      <div className="card__header users-page__card-header">
        <span>Daftar Karyawan</span>
        <span className="users-page__count">
          {loading ? "Memuat…" : `${users.length} user · ${users.filter((u) => u.is_active).length} aktif`}
        </span>
      </div>

      <div className="card__body users-page__body">
        <div className="users-page__toolbar">
          <div className="users-page__field users-page__field--grow">
            <label htmlFor="cari">Cari</label>
            <input
              id="cari"
              type="search"
              placeholder="Nama atau STB…"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
            />
          </div>

          <div className="users-page__field">
            <label htmlFor="filter-role">Role</label>
            <select
              id="filter-role"
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value as FilterRole)}
            >
              <option value="semua">Semua role</option>
              <option value="admin">Admin</option>
              <option value="user">User</option>
            </select>
          </div>

          <div className="users-page__field">
            <label htmlFor="filter-status">Status</label>
            <select
              id="filter-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as FilterStatus)}
            >
              <option value="semua">Semua status</option>
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Non-aktif</option>
            </select>
          </div>

          {adaFilter && (
            <button type="button" className="btn btn--ghost" onClick={resetFilter}>
              Reset filter
            </button>
          )}
        </div>

        {aksiError && (
          <p className="users-page__error" role="alert">
            {aksiError}
          </p>
        )}

        {error && (
          <div className="users-page__error" role="alert">
            <span>{error}</span>
            <button type="button" className="btn btn--ghost" onClick={onRetry}>
              Coba lagi
            </button>
          </div>
        )}

        {!error && !loading && (
          <p className="users-page__hint">
            Menampilkan {hasil.length} dari {users.length} user
          </p>
        )}

        <div className="users-page__table-wrap">
          <table className="users-page__table">
            <thead>
              <tr>
                <th scope="col">Nama</th>
                <th scope="col">STB</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col" className="users-page__col-aksi">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="users-page__empty">
                    Memuat data…
                  </td>
                </tr>
              ) : hasil.length === 0 ? (
                <tr>
                  <td colSpan={5} className="users-page__empty">
                    Tidak ada user yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                hasil.map((user) => (
                  <tr key={user.id}>
                    <td>{user.nama}</td>
                    <td className="users-page__mono">{user.stb}</td>
                    <td>
                      <span className={`badge badge--${user.role}`}>
                        {user.role === "admin" ? "Admin" : "User"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge badge--${user.is_active ? "aktif" : "nonaktif"}`}
                      >
                        {user.is_active ? "Aktif" : "Non-aktif"}
                      </span>
                    </td>
                    <td className="users-page__actions">
                      <button
                        type="button"
                        className="btn btn--sm btn--edit"
                        onClick={() => {
                          setAksiError("");
                          setEditing(user);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm btn--danger"
                        onClick={() => hapus(user)}
                        disabled={busyId === user.id}
                      >
                        {busyId === user.id ? "Menghapus…" : "Hapus"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <EditUserModal
          user={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onRefresh();
          }}
          onUnauthorized={onUnauthorized}
        />
      )}
    </div>
  );
}

type EditProps = {
  user: User;
  onClose: () => void;
  onSaved: () => void;
  onUnauthorized: () => void;
};

// Modal untuk mengubah data satu user (nama, STB, role, status aktif).
// Mengirim perubahan ke backend, lalu memanggil onSaved agar tabel di-refresh.
function EditUserModal({ user, onClose, onSaved, onUnauthorized }: EditProps) {
  const [form, setForm] = useState<UserInput>({
    nama: user.nama,
    stb: user.stb,
    role: user.role,
    is_active: user.is_active,
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Simpan perubahan ke backend saat form dikirim.
  async function simpan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);

    try {
      await updateUser(user.id, {
        ...form,
        nama: form.nama.trim(),
        stb: form.stb.trim(),
      });
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : "Gagal menyimpan perubahan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="judul-edit">
      <div className="modal__backdrop" onClick={onClose} />

      <form className="modal__box" onSubmit={simpan}>
        <header className="modal__header">
          <h2 id="judul-edit">Edit User</h2>
          <button
            type="button"
            className="modal__close"
            onClick={onClose}
            aria-label="Tutup"
          >
            ×
          </button>
        </header>

        <div className="modal__body">
          {error && (
            <p className="modal__error" role="alert">
              {error}
            </p>
          )}

          <label htmlFor="edit-nama">Nama</label>
          <input
            id="edit-nama"
            value={form.nama}
            onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
            required
          />

          <label htmlFor="edit-stb">STB</label>
          <input
            id="edit-stb"
            value={form.stb}
            onChange={(e) => setForm((f) => ({ ...f, stb: e.target.value }))}
            required
          />

          <label htmlFor="edit-role">Role</label>
          <select
            id="edit-role"
            value={form.role}
            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as Role }))}
          >
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>

          <label className="modal__checkbox" htmlFor="edit-aktif">
            <input
              id="edit-aktif"
              type="checkbox"
              checked={form.is_active}
              onChange={(e) =>
                setForm((f) => ({ ...f, is_active: e.target.checked }))
              }
            />
            Aktif (boleh login)
          </label>
        </div>

        <footer className="modal__footer">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? "Menyimpan…" : "Simpan"}
          </button>
        </footer>
      </form>
    </div>
  );
}
