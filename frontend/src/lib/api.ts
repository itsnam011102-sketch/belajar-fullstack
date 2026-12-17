// File ini berisi semua komunikasi frontend ke backend (API):
// alamat backend, tipe data, penyimpanan session di localStorage,
// serta fungsi login / ambil user / ubah user / hapus user.

// Alamat server Go: di development langsung ke :8080, di Docker lewat proxy Nginx (/api).
export const API_BASE =
  import.meta.env.VITE_API_BASE ?? (import.meta.env.DEV ? "http://localhost:8080" : "");

export type Role = "admin" | "user";

// Bentuk data user yang diterima dari backend.
export type User = {
  id: string;
  nama: string;
  stb: string;
  role: Role;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

// Input yang dikirim saat mengubah data user.
export type UserInput = {
  nama: string;
  stb: string;
  role: Role;
  is_active: boolean;
};

// Session = hasil login: token JWT + data user yang sedang login.
export type Session = {
  token: string;
  user: User;
};

// Kunci tempat session disimpan di localStorage browser.
const SESSION_KEY = "ajb.session";

// ApiError adalah error khusus yang membawa status HTTP dari server
// (misal 401 = belum login, 404 = tidak ditemukan).
export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// Membaca session yang tersimpan di localStorage (null jika tidak ada/rusak).
export function getSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

// Menyimpan session setelah login berhasil.
export function setSession(session: Session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

// Menghapus session saat logout.
export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

// Mengambil pesan error dari respons JSON backend; jika tidak ada, pakai pesan default.
function pesanError(data: unknown, status: number): string {
  const pesan = (data as { error?: string } | null)?.error;
  return pesan ?? `Server membalas ${status}`;
}

// request adalah fungsi dasar untuk memanggil backend:
// menyisipkan header Authorization (token) otomatis dan mengubah error HTTP jadi ApiError.
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = getSession();

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
  });

  if (res.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    throw new ApiError(pesanError(data, res.status), res.status);
  }

  return data as T;
}

// POST /api/login -> mengirim STB + password, mengembalikan token dan user.
export function login(stb: string, password: string): Promise<Session> {
  return request<Session>("/api/login", {
    method: "POST",
    body: JSON.stringify({ stb, password }),
  });
}

// GET /api/users -> mengambil daftar seluruh karyawan.
export function fetchUsers(): Promise<User[]> {
  return request<User[]>("/api/users");
}

// PUT /api/users/{id} -> menyimpan perubahan data user.
export function updateUser(id: string, input: UserInput): Promise<User> {
  return request<User>(`/api/users/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

// DELETE /api/users/{id} -> menghapus user.
export function deleteUser(id: string): Promise<void> {
  return request<void>(`/api/users/${id}`, { method: "DELETE" });
}
