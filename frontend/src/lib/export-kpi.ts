// File ini membuat file Excel (.xlsx) untuk diekspor pengguna:
// - exportKpiDivision: rekap KPI satu divisi (semua orang sebagai kolom)
// - exportKpiPerson: lembar penilaian KPI satu pegawai (satu orang)
import type { Cell, Worksheet } from "exceljs";
import {
  judulDivisi,
  type KpiDivision,
  type KpiItem,
  type KpiPerson,
  type KpiPerspective,
} from "./kpi";

// Satu baris KPI gabungan (untuk rekap divisi) + bobot tiap orang.
type BarisKpi = KpiItem & {
  kunci: string;
  bobot: Map<string, number>;
  realisasi: string;
  capaian: string;
};

// Warna-warna dipakai di file Excel (format ARGB: FF + kode hex).
const WARNA = {
  judul: "FF0F2F5B",
  kepala: "FF1D4ED8",
  subKepala: "FFEFF6FF",
  perspektif: "FFDBEAFE",
  subtotal: "FFF1F5F9",
  garis: "FFCBD5E1",
};

// Menormalkan teks agar KPI yang sama dari orang berbeda dikenali sama.
function normal(nilai: string): string {
  return nilai.trim().toLowerCase().replace(/\s+/g, " ");
}

// Kunci unik sebuah KPI (kombinasi nama, formula, satuan, polaritas, target).
function kunciItem(item: KpiItem): string {
  return [item.kpi, item.formula, item.satuan, item.polaritas, item.target]
    .map(normal)
    .join("\u0001");
}

// Mencari perspektif milik seseorang berdasarkan namanya.
function perspektifOrang(orang: KpiPerson, nama: string) {
  return orang.perspektif.find((p) => p.nama === nama);
}

/** Menggabungkan KPI semua orang dalam satu perspektif menjadi baris unik. */
function gabungBaris(orang: KpiPerson[], namaPerspektif: string): BarisKpi[] {
  const baris = new Map<string, BarisKpi>();

  // Pakai orang dengan daftar KPI paling lengkap sebagai acuan urutan baris,
  // supaya urutan mengikuti file sumber dan KPI yang hanya dimiliki orang
  // lain ditambahkan di bawahnya.
  const urutan = [...orang].sort(
    (a, b) =>
      (perspektifOrang(b, namaPerspektif)?.kpi.length ?? 0) -
      (perspektifOrang(a, namaPerspektif)?.kpi.length ?? 0),
  );

  for (const person of urutan) {
    const perspektif = perspektifOrang(person, namaPerspektif);
    if (!perspektif) continue;

    const kemunculan = new Map<string, number>();
    for (const item of perspektif.kpi) {
      const dasar = kunciItem(item);
      const urutan = kemunculan.get(dasar) ?? 0;
      kemunculan.set(dasar, urutan + 1);

      const kunci = `${dasar}#${urutan}`;
      let target = baris.get(kunci);
      if (!target) {
        target = { ...item, kunci, bobot: new Map(), realisasi: "", capaian: "" };
        baris.set(kunci, target);
      }

      target.bobot.set(person.key, item.bobotKpi);
      if (!target.sasaran) target.sasaran = item.sasaran;
      if (!target.program) target.program = item.program;
      if (!target.realisasi) target.realisasi = item.realisasi;
      if (!target.capaian) target.capaian = item.capaian;
    }
  }

  return [...baris.values()];
}

// Membuat nama file Excel yang aman dipakai di Windows (tanpa karakter terlarang).
function namaBerkas(divisi: KpiDivision, tahun: number): string {
  const bersih = judulDivisi(divisi.nama)
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return `KPI ${bersih} ${tahun}.xlsx`;
}

// Nama sheet Excel (maksimal 31 karakter, tanpa karakter terlarang).
function namaSheet(divisi: KpiDivision): string {
  return judulDivisi(divisi.nama)
    .replace(/[\\/:*?[\]]/g, "-")
    .slice(0, 31)
    .trim();
}

// Mengekspor rekap KPI seluruh divisi: kolom berisi daftar pegawai,
// baris berisi KPI per perspektif. Hasilnya langsung diunduh di browser.
export async function exportKpiDivision(
  divisi: KpiDivision,
  tahun: number,
): Promise<void> {
  const { default: ExcelJS } = await import("exceljs");

  const orang = divisi.orang;
  if (orang.length === 0) throw new Error("Divisi tidak memiliki data KPI.");

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Dashboard Karyawan AJB";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(namaSheet(divisi), {
    views: [{ state: "frozen", xSplit: 3, ySplit: 5 }],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });

  const kolomAwalOrang = 8;
  const kolomAkhirOrang = kolomAwalOrang + orang.length - 1;
  const kolomRealisasi = kolomAkhirOrang + 1;
  const kolomCapaian = kolomRealisasi + 1;
  const kolomRating = kolomCapaian + 1;
  const kolomNilai = kolomRating + 1;
  const kolomAkhir = kolomNilai;

  sheet.columns = [
    { width: 6 },
    { width: 24 },
    { width: 44 },
    { width: 28 },
    { width: 9 },
    { width: 10 },
    { width: 22 },
    ...orang.map(() => ({ width: 12 })),
    { width: 20 },
    { width: 13 },
    { width: 9 },
    { width: 10 },
  ];

  // Judul di baris 1 dan subjudul di baris 2.
  sheet.mergeCells(1, 1, 1, kolomAkhir);
  const judul = sheet.getCell(1, 1);
  judul.value = divisi.nama.toUpperCase();
  judul.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 16 };
  judul.alignment = { vertical: "middle", horizontal: "center" };
  judul.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WARNA.judul } };
  sheet.getRow(1).height = 30;

  sheet.mergeCells(2, 1, 2, kolomAkhir);
  const subjudul = sheet.getCell(2, 1);
  subjudul.value = `KPI Tahun ${tahun} · ${orang.length} orang · Sumber: ${divisi.file}`;
  subjudul.font = { italic: true, color: { argb: "FF475569" }, size: 10 };
  subjudul.alignment = { vertical: "middle", horizontal: "center" };
  subjudul.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WARNA.subKepala } };
  sheet.getRow(2).height = 20;

  // Header tabel
  const kepala = sheet.getRow(4);
  const judulKolom = [
    "NO",
    "SASARAN STRATEGIS",
    "KEY PERFORMANCE INDIKATOR (KPI)",
    "FORMULA",
    "SATUAN",
    "POLARITAS",
    "TARGET",
    ...orang.map((p) => p.label || p.nama),
    "REALISASI",
    "CAPAIAN",
    "RATING",
    "NILAI KPI",
  ];

  judulKolom.forEach((teks, indeks) => {
    const sel = kepala.getCell(indeks + 1);
    sel.value = teks;
    sel.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    sel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WARNA.kepala } };
    sel.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  kepala.height = 36;

  // Baris STB
  const barisStb = sheet.getRow(5);
  sheet.mergeCells(5, 1, 5, 3);
  const labelStb = barisStb.getCell(1);
  labelStb.value = "STB SETIAP PEGAWAI";
  labelStb.font = { bold: true, size: 9, color: { argb: "FF1E3A8A" } };
  labelStb.alignment = { vertical: "middle", horizontal: "left" };

  orang.forEach((person, indeks) => {
    const sel = barisStb.getCell(kolomAwalOrang + indeks);
    sel.value = person.stb || "";
    sel.font = { size: 9, color: { argb: "FF1E3A8A" } };
    sel.alignment = { vertical: "middle", horizontal: "center" };
  });
  barisStb.height = 18;

  const namaPerspektif: string[] = [];
  for (const person of orang) {
    for (const p of person.perspektif) {
      if (!namaPerspektif.includes(p.nama)) namaPerspektif.push(p.nama);
    }
  }

  let baris = 6;
  for (const [indeksPerspektif, nama] of namaPerspektif.entries()) {
    const huruf = String.fromCharCode(65 + indeksPerspektif);

    // Judul perspektif + bobot perspektif tiap orang
    sheet.mergeCells(baris, 1, baris, 2);
    sheet.mergeCells(baris, 4, baris, 7);
    const selPerspektif = sheet.getCell(baris, 1);
    selPerspektif.value = `PERSPEKTIF ${judulDivisi(nama).toUpperCase()}`;
    sheet.getCell(baris, 3).value = `BOBOT PERSPEKTIF ${judulDivisi(nama).toUpperCase()} ( ${huruf} )`;
    sheet.getCell(baris, 3).alignment = { vertical: "middle", horizontal: "left", wrapText: true };

    orang.forEach((person, indeks) => {
      const p = perspektifOrang(person, nama);
      const sel = sheet.getCell(baris, kolomAwalOrang + indeks);
      if (p && p.bobotPerspektif !== null) {
        sel.value = p.bobotPerspektif;
        sel.numFmt = '0"%"';
      }
      sel.alignment = { vertical: "middle", horizontal: "center" };
      sel.font = { bold: true, size: 10 };
    });

    for (let kolom = 1; kolom <= kolomAkhir; kolom++) {
      const sel = sheet.getCell(baris, kolom);
      sel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WARNA.perspektif } };
      if (kolom <= 7) sel.font = { bold: true, size: 10 };
    }
    sheet.getRow(baris).height = 24;
    baris += 1;

    const daftarKpi = gabungBaris(orang, nama);
    for (const item of daftarKpi) {
      const row = sheet.getRow(baris);
      row.getCell(1).value = item.no || "";
      row.getCell(2).value = item.sasaran || "";
      row.getCell(3).value = item.kpi || "";
      row.getCell(4).value = item.formula || "";
      row.getCell(5).value = item.satuan || "";
      row.getCell(6).value = item.polaritas || "";
      row.getCell(7).value = item.target || "";

      orang.forEach((person, indeks) => {
        const bobot = item.bobot.get(person.key);
        const sel = row.getCell(kolomAwalOrang + indeks);
        if (bobot !== undefined) {
          sel.value = bobot;
          sel.numFmt = '0"%"';
        }
        sel.alignment = { vertical: "middle", horizontal: "center" };
      });

      row.getCell(kolomRealisasi).value = item.realisasi || "";
      row.getCell(kolomCapaian).value = item.capaian || "";
      row.getCell(kolomRating).value = "";
      row.getCell(kolomNilai).value = "";

      row.getCell(2).alignment = { vertical: "top", wrapText: true };
      row.getCell(3).alignment = { vertical: "top", wrapText: true };
      row.getCell(4).alignment = { vertical: "top", wrapText: true };
      row.getCell(7).alignment = { vertical: "top", wrapText: true };
      row.getCell(1).alignment = { vertical: "top", horizontal: "center" };
      row.getCell(5).alignment = { vertical: "top", horizontal: "center" };
      row.getCell(6).alignment = { vertical: "top", horizontal: "center" };
      row.getCell(kolomRealisasi).alignment = { vertical: "top", wrapText: true };
      row.getCell(kolomCapaian).alignment = { vertical: "top", horizontal: "center" };

      const panjang = Math.max(
        item.kpi.length / 42,
        item.formula.length / 26,
        item.sasaran.length / 22,
        item.target.length / 22,
      );
      row.height = 16 * Math.max(1, Math.min(Math.ceil(panjang), 5)) + 2;
      baris += 1;
    }

    // Subtotal bobot KPI per orang
    sheet.mergeCells(baris, 1, baris, 3);
    sheet.mergeCells(baris, 4, baris, 7);
    const labelSubtotal = sheet.getCell(baris, 4);
    labelSubtotal.value = "SUB TOTAL BOBOT KPI";
    labelSubtotal.alignment = { vertical: "middle", horizontal: "right" };
    labelSubtotal.font = { bold: true, size: 10 };

    orang.forEach((person, indeks) => {
      const p = perspektifOrang(person, nama);
      const sel = sheet.getCell(baris, kolomAwalOrang + indeks);
      if (p) {
        sel.value = p.subtotalBobot;
        sel.numFmt = '0"%"';
      }
      sel.alignment = { vertical: "middle", horizontal: "center" };
      sel.font = { bold: true, size: 10 };
    });

    for (let kolom = 1; kolom <= kolomAkhir; kolom++) {
      sheet.getCell(baris, kolom).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: WARNA.subtotal },
      };
    }
    sheet.getRow(baris).height = 20;
    baris += 2;
  }

  // Catatan sumber
  const catatan = `Bobot diambil dari sheet Original KPI pada ${divisi.file}. Nilai ditampilkan apa adanya; sel kosong berarti KPI tersebut bukan milik orang di kolomnya.`;
  sheet.mergeCells(baris, 1, baris, kolomAkhir);
  const selCatatan = sheet.getCell(baris, 1);
  selCatatan.value = catatan;
  selCatatan.font = { italic: true, size: 9, color: { argb: "FF64748B" } };
  selCatatan.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  sheet.getRow(baris).height = 28;

  // Border seluruh tabel
  const barisTerakhir = baris;
  for (let r = 4; r <= barisTerakhir; r++) {
    for (let c = 1; c <= kolomAkhir; c++) {
      sheet.getCell(r, c).border = {
        top: { style: "thin", color: { argb: WARNA.garis } },
        left: { style: "thin", color: { argb: WARNA.garis } },
        bottom: { style: "thin", color: { argb: WARNA.garis } },
        right: { style: "thin", color: { argb: WARNA.garis } },
      };
    }
  }

  sheet.properties.defaultRowHeight = 16;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const tautan = document.createElement("a");
  tautan.href = url;
  tautan.download = namaBerkas(divisi, tahun);
  document.body.appendChild(tautan);
  tautan.click();
  tautan.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Membersihkan nama berkas dari karakter yang tidak boleh dipakai di nama file.
function amanNamaBerkas(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").trim();
}

// Mengubah teks capaian (misal "105%" atau "1,05") menjadi angka desimal.
function capaianSebagaiAngka(value: string): number | null {
  const raw = value.trim().replace(/\s/g, "");
  if (!raw) return null;
  const isPersen = raw.endsWith("%");
  const angka = raw.replace(/%$/, "");
  const normalized =
    angka.includes(",") && !angka.includes(".")
      ? angka.replace(",", ".")
      : angka.replace(/,/g, "");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return isPersen ? parsed / 100 : parsed;
}

// Helper styling sel: judul utama (latar biru tua, teks putih).
function gayaJudul(cell: Cell, size: number) {
  cell.font = { name: "Arial", size, bold: true, color: { argb: "FFFFFFFF" } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WARNA.judul } };
  cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
}

// Helper styling sel: header kolom tabel.
function gayaHeader(cell: Cell) {
  cell.font = { name: "Arial", size: 9, bold: true, color: { argb: "FFFFFFFF" } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WARNA.kepala } };
  cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  cell.border = {
    top: { style: "thin", color: { argb: WARNA.garis } },
    left: { style: "thin", color: { argb: WARNA.garis } },
    bottom: { style: "thin", color: { argb: WARNA.garis } },
    right: { style: "thin", color: { argb: WARNA.garis } },
  };
}

// Helper styling sel: isi tabel biasa (dengan border tipis + opsi warna latar).
function gayaIsi(cell: Cell, fill?: string) {
  cell.font = { name: "Arial", size: 9, color: { argb: "FF1F2937" } };
  cell.alignment = { vertical: "top", wrapText: true };
  cell.border = {
    top: { style: "thin", color: { argb: WARNA.garis } },
    left: { style: "thin", color: { argb: WARNA.garis } },
    bottom: { style: "thin", color: { argb: WARNA.garis } },
    right: { style: "thin", color: { argb: WARNA.garis } },
  };
  if (fill) {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
  }
}

// Helper styling sel: baris judul perspektif.
function gayaPerspektif(cell: Cell) {
  gayaIsi(cell, WARNA.perspektif);
  cell.font = { name: "Arial", size: 9, bold: true, color: { argb: "FF1E3A8A" } };
  cell.alignment = { vertical: "middle", wrapText: true };
}

// Menulis baris header tabel pada lembar penilaian per pegawai.
function isiBarisHeader(sheet: Worksheet, rowNumber: number) {
  const row = sheet.getRow(rowNumber);
  row.values = [
    undefined,
    "NO",
    "KEY PERFORMANCE INDIKATOR (KPI)",
    undefined,
    undefined,
    undefined,
    "TARGET",
    "PENCAPAIAN",
    "REALISASI",
    undefined,
    "BOBOT KPI",
    "NILAI",
  ];
  sheet.mergeCells(rowNumber, 3, rowNumber, 6);
  sheet.mergeCells(rowNumber, 9, rowNumber, 10);
  for (let column = 2; column <= 12; column += 1) {
    gayaHeader(row.getCell(column));
  }
  row.height = 30;
}

// Menulis satu baris KPI beserta rumus nilai = capaian x bobot KPI x bobot perspektif.
// Mengembalikan nilai KPI baris ini (untuk dijumlahkan di subtotal).
function isiBarisKpi(
  sheet: Worksheet,
  rowNumber: number,
  item: KpiItem,
  rowPerspektif: number,
  bobotPerspektif: number,
): number {
  const row = sheet.getRow(rowNumber);
  const capaian = capaianSebagaiAngka(item.capaian);
  const bobotKpi = item.bobotKpi / 100;
  row.getCell(2).value = item.no;
  row.getCell(3).value = item.kpi;
  row.getCell(7).value = item.target;
  row.getCell(8).value = item.realisasi;
  row.getCell(9).value = "";
  row.getCell(10).value = capaian ?? "";
  row.getCell(11).value = bobotKpi;
  row.getCell(11).numFmt = "0%";
  row.getCell(12).value =
    capaian === null
      ? ""
      : {
          formula: `J${rowNumber}*K${rowNumber}*$K$${rowPerspektif}`,
          result: capaian * bobotKpi * bobotPerspektif,
        };
  row.getCell(10).numFmt = "0.00%";
  row.getCell(12).numFmt = "0.00%";
  sheet.mergeCells(rowNumber, 3, rowNumber, 6);

  for (let column = 2; column <= 12; column += 1) {
    gayaIsi(row.getCell(column));
  }
  row.getCell(2).alignment = { horizontal: "center", vertical: "top" };
  row.getCell(7).alignment = { horizontal: "center", vertical: "top", wrapText: true };
  row.getCell(8).alignment = { horizontal: "center", vertical: "top", wrapText: true };
  row.getCell(10).alignment = { horizontal: "center", vertical: "top" };
  row.getCell(11).alignment = { horizontal: "center", vertical: "top" };
  row.getCell(12).alignment = { horizontal: "center", vertical: "top" };
  row.height = Math.min(60, Math.max(20, 15 * Math.ceil(item.kpi.length / 45)));
  return capaian === null ? 0 : capaian * bobotKpi * bobotPerspektif;
}

// Menulis baris SUB TOTAL: rumus SUM bobot dan nilai seluruh KPI dalam perspektif.
function isiSubtotal(
  sheet: Worksheet,
  rowNumber: number,
  rowAwal: number,
  rowAkhir: number,
  totalBobot: number,
  totalNilai: number,
) {
  const row = sheet.getRow(rowNumber);
  row.getCell(10).value = "NILAI";
  row.getCell(11).value =
    rowAkhir >= rowAwal
      ? {
          formula: `SUM(K${rowAwal}:K${rowAkhir})`,
          result: totalBobot,
        }
      : 0;
  row.getCell(12).value =
    rowAkhir >= rowAwal
      ? {
          formula: `SUM(L${rowAwal}:L${rowAkhir})`,
          result: totalNilai,
        }
      : 0;
  row.getCell(11).numFmt = "0%";
  row.getCell(12).numFmt = "0.00%";
  for (let column = 2; column <= 12; column += 1) {
    gayaIsi(row.getCell(column), WARNA.subtotal);
    row.getCell(column).font = {
      name: "Arial",
      size: 9,
      bold: true,
      color: { argb: "FF1F2937" },
    };
  }
  row.getCell(10).alignment = { horizontal: "right", vertical: "middle" };
  row.getCell(11).alignment = { horizontal: "center", vertical: "middle" };
  row.getCell(12).alignment = { horizontal: "center", vertical: "middle" };
  row.height = 20;
}

// Menulis baris ringkasan per perspektif (nama perspektif + nilai dari subtotal).
function barisRingkasan(
  sheet: Worksheet,
  rowNumber: number,
  perspektif: KpiPerspective,
  rowSubtotal: number,
  totalNilai: number,
) {
  const row = sheet.getRow(rowNumber);
  row.getCell(2).value = judulDivisi(perspektif.nama).toUpperCase();
  row.getCell(7).value = {
    formula: `+L${rowSubtotal}`,
    result: totalNilai,
  };
  row.getCell(7).numFmt = "0.00%";
  sheet.mergeCells(rowNumber, 2, rowNumber, 6);
  for (let column = 2; column <= 12; column += 1) {
    gayaIsi(row.getCell(column));
  }
  row.getCell(2).font = { name: "Arial", size: 9, bold: true };
  row.getCell(7).alignment = { horizontal: "center" };
}

// Mengekspor "Lembar Penilaian KPI" untuk satu pegawai, lengkap dengan identitas,
// tabel KPI per perspektif, total nilai, dan kriteria penilaian.
export async function exportKpiPerson(
  divisi: KpiDivision,
  orang: KpiPerson,
  tahun: number,
): Promise<void> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Dashboard Karyawan AJB";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("NILAI KPI", {
    views: [{ state: "frozen", ySplit: 15 }],
    pageSetup: {
      orientation: "portrait",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });
  sheet.columns = [
    { width: 3 },
    { width: 7 },
    { width: 17 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 17 },
    { width: 17 },
    { width: 9 },
    { width: 9 },
    { width: 12 },
    { width: 12 },
  ];

  sheet.mergeCells("B6:L6");
  sheet.getCell("B6").value = "LEMBAR PENILAIAN KPI (KEY PERFORMANCE INDICATOR)";
  gayaJudul(sheet.getCell("B6"), 14);
  sheet.getRow(6).height = 25;

  sheet.mergeCells("B7:L7");
  sheet.getCell("B7").value = `TAHUN PENILAIAN ${tahun}`;
  sheet.getCell("B7").font = { name: "Arial", size: 10, bold: true };
  sheet.getCell("B7").alignment = { horizontal: "center", vertical: "middle" };
  sheet.getRow(7).height = 20;

  const metadata: Array<[number, string, string, string, string]> = [
    [9, "Nomor Induk Pekerja", orang.stb, "Kode Satuan Kerja", orang.kodeSatuanKerja],
    [10, "Nama", orang.nama, "Jabatan", orang.jabatan],
    [11, "Direktorat", orang.direktorat, "Divisi/ Wilayah", divisi.nama],
    [12, "Bagian/ Cabang", orang.bagian || orang.unitKerja, "Nomor Induk Atasan", ""],
    [13, "", "", "Nama Atasan", ""],
  ];
  for (const [rowNumber, labelLeft, valueLeft, labelRight, valueRight] of metadata) {
    const row = sheet.getRow(rowNumber);
    row.getCell(2).value = labelLeft;
    row.getCell(4).value = labelLeft ? ":" : "";
    row.getCell(5).value = valueLeft;
    row.getCell(8).value = labelRight;
    row.getCell(9).value = labelRight ? ":" : "";
    row.getCell(10).value = valueRight;
    sheet.mergeCells(rowNumber, 5, rowNumber, 6);
    sheet.mergeCells(rowNumber, 10, rowNumber, 11);
    for (const column of [2, 4, 5, 8, 9, 10]) {
      const cell = row.getCell(column);
      cell.font = { name: "Arial", size: 9 };
      cell.alignment = { vertical: "middle", wrapText: true };
    }
    row.height = 19;
  }

  let rowNumber = 14;
  const barisSubtotal: number[] = [];
  const nilaiPerspektif: number[] = [];
  const barisBobotPerspektif: number[] = [];
  orang.perspektif.forEach((perspektif, index) => {
    const row = sheet.getRow(rowNumber);
    const rowPerspektif = rowNumber;
    const bobotPerspektif = (perspektif.bobotPerspektif ?? 0) / 100;
    row.getCell(2).value = `PERSPEKTIF ${judulDivisi(perspektif.nama).toUpperCase()}`;
    if (perspektif.bobotPerspektif !== null) {
      row.getCell(11).value = bobotPerspektif;
      row.getCell(11).numFmt = "0%";
    }
    sheet.mergeCells(rowNumber, 2, rowNumber, 10);
    for (let column = 2; column <= 11; column += 1) {
      gayaPerspektif(row.getCell(column));
    }
    row.getCell(11).alignment = { horizontal: "center", vertical: "middle" };
    row.height = 22;
    rowNumber += 1;

    isiBarisHeader(sheet, rowNumber);
    rowNumber += 1;
    const rowAwal = rowNumber;
    let totalBobot = 0;
    let totalNilai = 0;
    for (const item of perspektif.kpi) {
      totalBobot += item.bobotKpi / 100;
      totalNilai += isiBarisKpi(
        sheet,
        rowNumber,
        item,
        rowPerspektif,
        bobotPerspektif,
      );
      rowNumber += 1;
    }
    const rowSubtotal = rowNumber;
    isiSubtotal(
      sheet,
      rowSubtotal,
      rowAwal,
      rowNumber - 1,
      totalBobot,
      totalNilai,
    );
    barisSubtotal.push(rowSubtotal);
    nilaiPerspektif.push(totalNilai);
    barisBobotPerspektif.push(rowPerspektif);
    rowNumber += index === orang.perspektif.length - 1 ? 2 : 1;
  });

  const totalRow = sheet.getRow(rowNumber);
  totalRow.getCell(10).value = "NILAI";
  totalRow.getCell(11).value = {
    formula: barisBobotPerspektif.length
      ? barisBobotPerspektif.map((row) => `K${row}`).join("+")
      : "0",
    result: orang.perspektif.reduce(
      (total, item) => total + (item.bobotPerspektif ?? 0) / 100,
      0,
    ),
  };
  totalRow.getCell(11).numFmt = "0%";
  for (let column = 2; column <= 12; column += 1) {
    gayaIsi(totalRow.getCell(column), WARNA.subtotal);
  }
  totalRow.getCell(10).font = { name: "Arial", size: 9, bold: true };
  totalRow.getCell(11).font = { name: "Arial", size: 9, bold: true };
  rowNumber += 1;

  const overviewHeader = sheet.getRow(rowNumber);
  overviewHeader.getCell(2).value = "PERSPEKTIF";
  overviewHeader.getCell(7).value = "NILAI";
  sheet.mergeCells(rowNumber, 2, rowNumber, 6);
  for (let column = 2; column <= 7; column += 1) {
    gayaHeader(overviewHeader.getCell(column));
  }
  rowNumber += 1;
  const rowAwalRingkasan = rowNumber;
  for (const [index, perspektif] of orang.perspektif.entries()) {
    barisRingkasan(
      sheet,
      rowNumber,
      perspektif,
      barisSubtotal[index],
      nilaiPerspektif[index],
    );
    rowNumber += 1;
  }
  const totalNilai = nilaiPerspektif.reduce((total, nilai) => total + nilai, 0);
  const totalNilaiRow = sheet.getRow(rowNumber);
  totalNilaiRow.getCell(7).value = {
    formula: `SUM(G${rowAwalRingkasan}:G${rowNumber - 1})`,
    result: totalNilai,
  };
  totalNilaiRow.getCell(7).numFmt = "0.00%";
  gayaIsi(totalNilaiRow.getCell(7), WARNA.subtotal);
  totalNilaiRow.getCell(7).font = { name: "Arial", size: 9, bold: true };
  rowNumber += 4;

  const kriteria = [
    ["Kriteria Penilaian"],
    ["No.", "Hasil", "Predikat", "Naik Grade Gaji"],
    ["saat ini"],
    ["1.", ">= 115%", "AA", "4"],
    ["2.", ">= 105% - < 115%", "A", "3"],
    ["3.", ">= 100% - < 105%", "BBB", "2"],
    ["4.", ">= 80% - < 100%", "BB", "1"],
    ["5.", "dibawah 80%", "B", "0"],
  ];
  for (const [index, values] of kriteria.entries()) {
    const row = sheet.getRow(rowNumber);
    if (index === 0) {
      row.getCell(9).value = values[0];
      row.getCell(9).font = { name: "Arial", size: 9, bold: true };
    } else if (index === 2) {
      row.getCell(12).value = values[0];
      row.getCell(12).font = { name: "Arial", size: 9 };
    } else {
      values.forEach((value, valueIndex) => {
        row.getCell(9 + valueIndex).value = value;
      });
      for (let column = 9; column <= 12; column += 1) {
        gayaIsi(row.getCell(column));
        if (index === 1) gayaHeader(row.getCell(column));
      }
    }
    rowNumber += 1;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const tautan = document.createElement("a");
  tautan.href = url;
  tautan.download = `KPI ${amanNamaBerkas(orang.stb || orang.nama)} ${tahun}.xlsx`;
  document.body.appendChild(tautan);
  tautan.click();
  tautan.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
