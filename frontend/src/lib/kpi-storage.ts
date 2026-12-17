// File ini mengurus penyimpanan data KPI yang sudah diubah/diimpor ke
// localStorage browser, supaya perubahan tetap ada walau halaman di-refresh.
import type { KpiDataset, KpiDivision } from "./kpi";

// Kunci localStorage tempat data KPI disimpan.
const STORAGE_KEY = "ajb.kpi.divisi.v1";

// Bentuk data yang disimpan: hanya daftar divisi.
type StoredDivisions = {
  divisi: KpiDivision[];
};

// Memeriksa apakah data dari localStorage benar-benar berbentuk { divisi: [...] }
// agar tidak error jika isinya rusak/diubah manual.
function validasiPenyimpanan(value: unknown): value is StoredDivisions {
  return (
    typeof value === "object" &&
    value !== null &&
    "divisi" in value &&
    Array.isArray(value.divisi) &&
    value.divisi.every(
      (item) =>
        item &&
        typeof item.key === "string" &&
        Array.isArray(item.orang),
    )
  );
}

// Membaca data KPI tersimpan lalu menggabungkannya dengan data dasar (kpi.json):
// - divisi yang ada di localStorage menggantikan divisi dasar dengan key sama,
// - divisi baru yang tidak ada di dasar ikut ditambahkan.
// Jika data rusak, kembalikan data dasar + pesan error.
export function bacaKpiTersimpan(
  dasar: KpiDataset,
): { data: KpiDataset; error: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { data: dasar, error: "" };

    const parsed: unknown = JSON.parse(raw);
    if (!validasiPenyimpanan(parsed)) {
      throw new Error("Format penyimpanan KPI tidak valid.");
    }
    const tersimpan = parsed;

    // Peta key -> divisi tersimpan untuk pencocokan cepat.
    const pengganti = new Map(tersimpan.divisi.map((item) => [item.key, item]));
    const divisi = dasar.divisi.map((item) => pengganti.get(item.key) ?? item);
    for (const item of tersimpan.divisi) {
      if (!dasar.divisi.some((dasarItem) => dasarItem.key === item.key)) {
        divisi.push(item);
      }
    }

    return { data: { ...dasar, divisi }, error: "" };
  } catch (error) {
    console.error(error);
    return {
      data: dasar,
      error: "Data KPI tersimpan tidak dapat dibaca. Impor ulang file KPI untuk menggantinya.",
    };
  }
}

// Menyimpan satu divisi (setelah edit/import) ke localStorage.
// Divisi lain yang sudah tersimpan tetap dipertahankan.
// Mengembalikan true jika penyimpanan lama rusak dan berhasil dipulihkan.
export function simpanKpiTersimpan(divisi: KpiDivision): boolean {
  const raw = localStorage.getItem(STORAGE_KEY);
  let divisiLama: KpiDivision[] = [];
  let memulihkanPenyimpanan = false;
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!validasiPenyimpanan(parsed)) {
        throw new Error("Format penyimpanan KPI tidak valid.");
      }
      divisiLama = parsed.divisi;
    } catch (error) {
      console.error(error);
      memulihkanPenyimpanan = true; // data lama rusak, mulai dari kosong
    }
  }

  // Ganti divisi dengan key yang sama, atau tambahkan sebagai divisi baru.
  const divisiTersimpan = new Map(divisiLama.map((item) => [item.key, item]));
  divisiTersimpan.set(divisi.key, divisi);
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ divisi: [...divisiTersimpan.values()] }),
  );
  return memulihkanPenyimpanan;
}
