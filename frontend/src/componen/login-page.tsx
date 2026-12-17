// Halaman login: form input STB + password, memanggil API login,
// lalu mengirim hasil session ke komponen App lewat prop onLogin.
import { useState } from "react";
import { ApiError, login, type Session } from "../lib/api";
import "./login-page.css";

// Props: onLogin dipanggil App saat login berhasil.
type Props = {
  onLogin: (session: Session) => void;
};

export default function LoginPage({ onLogin }: Props) {
  // State form: isian STB, password, pesan error, dan status sedang memproses.
  const [stb, setStb] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Dijalankan saat tombol "Masuk" diklik / form di-submit.
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const session = await login(stb.trim(), password);
      onLogin(session);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Tidak bisa menghubungi server. Pastikan backend jalan di http://localhost:8080.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-box">
        <div className="login-box__brand">
          <span className="login-box__logo">AJB</span>
          <h1>Dashboard Karyawan</h1>
          <p>Masuk dengan STB dan password Anda</p>
        </div>

        <form className="login-box__form" onSubmit={handleSubmit}>
          {error && (
            <p className="login-box__error" role="alert">
              {error}
            </p>
          )}

          <label htmlFor="stb">Username / STB</label>
          <input
            id="stb"
            name="stb"
            type="text"
            inputMode="numeric"
            autoComplete="username"
            placeholder="admin atau 4520"
            value={stb}
            onChange={(e) => setStb(e.target.value)}
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button type="submit" disabled={loading}>
            {loading ? "Memproses…" : "Masuk"}
          </button>

          <p className="login-box__hint">
            Akun admin: <strong>admin</strong> / <strong>admin123</strong>
          </p>
        </form>
      </div>

      <p className="login-page__footer">© 2026 Nur Afiffah Masna</p>
    </div>
  );
}
