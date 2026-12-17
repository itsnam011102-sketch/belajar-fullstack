// File ini mendefinisikan tipe data KPI dan fungsi bantuan (helper) untuk
// menampilkan data KPI, seperti format nama divisi, inisial, dan persentase.
import data from "../data/kpi.json";

// Satu indikator KPI (satu baris di tabel KPI).
export type KpiItem = {
  no: string;
  sasaran: string;
  program: string;
  kpi: string;
  formula: string;
  satuan: string;
  polaritas: string;
  target: string;
  realisasi: string;
  capaian: string;
  bobotKpi: number;
};

// Satu perspektif (kelompok KPI) milik seseorang, misal "Perspektif A".
export type KpiPerspective = {
  nama: string;
  bobotPerspektif: number | null;
  subtotalBobot: number;
  kpi: KpiItem[];
};

// Data satu orang beserta seluruh perspektif & KPI-nya.
export type KpiPerson = {
  key: string;
  label: string;
  stb: string;
  nama: string;
  jabatan: string;
  unitKerja: string;
  bagian: string;
  direktorat: string;
  kodeSatuanKerja: string;
  totalBobotPerspektif: number;
  jumlahPerspektif: number;
  jumlahKpi: number;
  perspektif: KpiPerspective[];
};

// Satu divisi berisi daftar orang.
export type KpiDivision = {
  key: string;
  nama: string;
  file: string;
  jumlahOrang: number;
  orang: KpiPerson[];
};

// Struktur seluruh file kpi.json.
export type KpiDataset = {
  sumber: string;
  tahun: number;
  dibuat: string;
  divisi: KpiDivision[];
};

// Data KPI awal yang dibaca dari file JSON hasil ekstraksi Excel.
export const kpiData = data as unknown as KpiDataset;

// Singkatan yang harus tetap huruf besar saat nama divisi dirapikan.
const AKRONIM = new Set([
  "RUA",
  "DEKOM",
  "KPI",
  "DAP3",
  "ASKUM",
  "ASPER",
  "AJBB",
  "OJK",
]);

// Mengubah nama divisi HURUF BESAR menjadi Title Case, misal
// "DIVISI KEPATUHAN & HUKUM" -> "Divisi Kepatuhan & Hukum".
export function judulDivisi(nama: string): string {
  if (nama !== nama.toUpperCase()) return nama;
  return nama
    .toLowerCase()
    .split(" ")
    .map((kata) =>
      AKRONIM.has(kata.toUpperCase())
        ? kata.toUpperCase()
        : kata.charAt(0).toUpperCase() + kata.slice(1),
    )
    .join(" ");
}

// Membuat nama divisi versi pendek untuk tab, tanpa kata "DIVISI"/"KADIV".
export function namaPendek(divisi: KpiDivision): string {
  const hasil = divisi.nama
    .replace(/^DIVISI\s+/i, "")
    .replace(/^KADIV\s+/i, "")
    .replace(/\bKEPALA BAGIAN\b/i, "Kabag");
  return judulDivisi(hasil.toUpperCase());
}

// Memilih orang pertama yang punya STB (atau orang pertama jika tidak ada)
// sebagai pilihan awal saat divisi dibuka.
export function orangAwal(divisi: KpiDivision): KpiPerson | undefined {
  return divisi.orang.find((orang) => orang.stb) ?? divisi.orang[0];
}

// Mengambil 1-2 huruf inisial dari nama untuk ditampilkan di avatar bundar.
export function inisial(nama: string): string {
  const bagian = nama
    .replace(/[^\p{L}\s.]/gu, "")
    .split(/\s+/)
    .filter(Boolean);

  if (bagian.length === 0) return "?";
  if (bagian.length === 1) return bagian[0].charAt(0).toUpperCase();
  return (bagian[0].charAt(0) + bagian[bagian.length - 1].charAt(0)).toUpperCase();
}

// Memformat angka menjadi persen gaya Indonesia (misal 12,5%).
export function formatPersen(nilai: number | null): string {
  if (nilai === null) return "—";
  return `${new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(nilai)}%`;
}

// Menggabungkan jabatan dan bagian/unit kerja menjadi satu baris ringkas.
export function posisiRingkas(orang: KpiPerson): string {
  return [orang.jabatan, orang.bagian || orang.unitKerja].filter(Boolean).join(" · ");
}
