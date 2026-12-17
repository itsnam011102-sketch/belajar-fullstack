// File ini membaca file Excel KPI (.xlsx) yang diimpor pengguna, lalu
// mengubahnya menjadi objek KpiDivision (daftar orang + perspektif + KPI).
// Mendukung dua format:
// 1. File sumber KPI (sheet "Original KPI", banyak pegawai per kolom).
// 2. File hasil "Export Divisi" (satu sheet, nama divisi di sel A1).
import type { Cell, Worksheet, Workbook } from "exceljs";
import type {
  KpiDataset,
  KpiDivision,
  KpiItem,
  KpiPerson,
  KpiPerspective,
} from "./kpi";

// Mengambil isi sel Excel sebagai teks biasa (menangani angka, rumus, richText).
function teks(cell: Cell): string {
  const value = cell.value;
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return formatAngka(cell, value);
  if (typeof value === "object") {
    if ("result" in value && typeof value.result === "number") {
      return formatAngka(cell, value.result);
    }
    if ("text" in value && typeof value.text === "string") return value.text.trim();
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text).join("").trim();
    }
    if ("result" in value) return String(value.result ?? "").trim();
  }
  return cell.text.trim() || String(value).trim();
}

// Membaca sel pada baris/kolom (1-based). Jika sel adalah bagian dari merge,
// ambil nilai dari sel induk (kiri-atas) supaya isinya tidak kosong.
function nilai(sheet: Worksheet, baris: number, kolom: number): string {
  const cell = sheet.getCell(baris, kolom);
  const master = cell.isMerged ? cell.master : cell;
  return teks(master);
}

// Memformat angka sesuai format sel Excel (misal nol di depan STB, persen, desimal).
function formatAngka(cell: Cell, value: number): string {
  const format = cell.numFmt ?? "";
  const formatAngka = format.split(";")[0];
  const padding = formatAngka.match(/^0+$/)?.[0].length;
  if (padding) return String(Math.trunc(value)).padStart(padding, "0");
  const decimals = formatAngka.match(/\.([0#?]+)/)?.[1].length ?? 0;
  const persen = formatAngka.includes("%");
  return `${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: !persen && formatAngka.includes(","),
  }).format(persen ? value * 100 : value)}${persen ? "%" : ""}`;
}

// Membaca sebuah sel sebagai angka persen (misal "12,5%" / 0,125 -> 12.5).
function persen(sheet: Worksheet, baris: number, kolom: number): number | null {
  const cell = sheet.getCell(baris, kolom);
  const master = cell.isMerged ? cell.master : cell;
  const value = master.value;
  if (typeof value === "number") {
    return (master.numFmt ?? "").includes("%") && Math.abs(value) <= 1
      ? value * 100
      : value;
  }

  const raw = teks(master).replace(/\s/g, "").replace(/%$/, "");
  if (!raw) return null;
  const normalized =
    raw.includes(",") && !raw.includes(".")
      ? raw.replace(",", ".")
      : raw.replace(/,/g, "");
  const result = Number(normalized);
  return Number.isFinite(result) ? result : null;
}

// Merapikan spasi berlebih di dalam teks.
function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

// Menormalkan teks untuk pencocokan: huruf besar, hanya huruf & angka.
function norm(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// Menebak apakah teks berbentuk nomor STB (misal 4520, CP1153, 0001).
function isStb(value: string): boolean {
  return /^[A-Za-z]{0,3}\d{2,7}$/.test(clean(value));
}

// Membulatkan angka ke 2 desimal.
function bulat(nilaiAngka: number): number {
  return Math.round(nilaiAngka * 100) / 100;
}

// Menormalkan nama untuk pencocokan: huruf kecil, tanpa awalan divisi/kadiv,
// dan hanya huruf/angka.
function kunciNama(value: string): string {
  return value
    .toLowerCase()
    .replace(/^(divisi|kadiv|kepala bagian)\s+/i, "")
    .replace(/[^a-z0-9]/g, "");
}

// Membuat beberapa variasi kunci nama (nama utuh + bagian setelah "DIVISI").
function aliasNama(value: string): string[] {
  const suffixDivisi = value.match(/\bDIVISI\s+(.+)$/i)?.[1];
  return [kunciNama(value), suffixDivisi ? kunciNama(suffixDivisi) : ""].filter(
    Boolean,
  );
}

// Kunci pembanding nama/STB orang (huruf kecil, tanpa tanda baca).
function kunciOrang(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Membuat key URL-friendly dari nama, misal "Divisi Askum" -> "divisi-askum".
function buatNamaKey(nama: string): string {
  return nama
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// Mencari divisi yang sudah ada di dataset dengan mencocokkan nama/alias.
function cariDivisi(dasar: KpiDataset, nama: string): KpiDivision | undefined {
  const alias = new Set(aliasNama(nama));
  return dasar.divisi.find((item) =>
    aliasNama(item.nama).some((kunci) => alias.has(kunci)),
  );
}

// Mengambil nama divisi dari judul sheet (membersihkan teks "KPI ... TAHUN ...").
function namaDivisiDariJudul(judul: string): string {
  let hasil = clean(judul);
  hasil = hasil.replace(/^\s*KPI\s*\(KEY PERFORMANCE INDICATOR\)\s*/i, "");
  hasil = hasil.replace(/\s*-\s*TAHUN\s+\d{4}.*$/i, "");
  hasil = hasil.replace(/\s+TAHUN\s+\d{4}.*$/i, "");
  return clean(hasil);
}

// Nama divisi cadangan dari nama file, misal "KPI RUA.xlsx" -> "Sekretariat RUA / DEKOM".
function namaDivisiDariFile(namaFile: string): string {
  const hasil = namaFile
    .replace(/\.xlsx$/i, "")
    .replace(/^KPI\s*/i, "")
    .replace(/^DIV(ISI)?\s*/i, "")
    .trim();
  return /^RUA$/i.test(hasil) ? "Sekretariat RUA / DEKOM" : hasil;
}

// Mencari sheet "Original KPI" (nama sheet boleh punya spasi ekstra).
function cariSheetOriginal(workbook: Workbook): Worksheet | undefined {
  return workbook.worksheets.find(
    (sheet) => norm(sheet.name) === "ORIGINALKPI",
  );
}

// Membaca sheet "Master Pegawai" menjadi Map: STB -> profil pegawai.
function bacaMasterPegawai(
  workbook: Workbook,
): Map<string, Partial<KpiPerson>> {
  const map = new Map<string, Partial<KpiPerson>>();
  const sheet = workbook.worksheets.find(
    (item) => norm(item.name) === "MASTERPEGAWAI",
  );
  if (!sheet) return map;

  let barisHeader = -1;
  for (let r = 1; r <= Math.min(12, sheet.rowCount); r += 1) {
    if (norm(nilai(sheet, r, 2)) === "STAMBUK") {
      barisHeader = r;
      break;
    }
  }
  if (barisHeader < 0) return map;

  const header: string[] = [];
  for (let c = 1; c <= sheet.columnCount; c += 1) {
    header.push(norm(nilai(sheet, barisHeader, c)));
  }
  const kolom = (nama: string) => header.indexOf(norm(nama));
  const cStb = kolom("Stambuk");
  const cNama = kolom("N a m a");
  const cJabatan = kolom("Jabatan");
  const cUnit = kolom("Unit Kerja");
  const cBagian = kolom("Bagian");
  const cKode = kolom("Kode Satuan Kerja");
  const cDir = kolom("DIREKTORAT");
  if (cStb < 0) return map;

  for (let r = barisHeader + 1; r <= sheet.rowCount; r += 1) {
    const stb = clean(nilai(sheet, r, cStb + 1));
    if (!stb || /^stambuk$/i.test(stb)) continue;
    map.set(stb.toUpperCase(), {
      stb,
      nama: cNama >= 0 ? clean(nilai(sheet, r, cNama + 1)) : "",
      jabatan: cJabatan >= 0 ? clean(nilai(sheet, r, cJabatan + 1)) : "",
      unitKerja: cUnit >= 0 ? clean(nilai(sheet, r, cUnit + 1)) : "",
      bagian: cBagian >= 0 ? clean(nilai(sheet, r, cBagian + 1)) : "",
      kodeSatuanKerja: cKode >= 0 ? clean(nilai(sheet, r, cKode + 1)) : "",
      direktorat: cDir >= 0 ? clean(nilai(sheet, r, cDir + 1)) : "",
    });
  }
  return map;
}

// ---------------------------------------------------------------------------
// Format 1: file sumber dengan sheet "Original KPI"
// ---------------------------------------------------------------------------

type OrangKolom = {
  kolom: number;
  label: string;
  stb: string;
  orangLama?: KpiPerson;
  profil: Partial<KpiPerson>;
};

type PerspektifMentah = {
  nama: string;
  bobot: Map<number, number>;
  // item KPI: data umum + bobot per indeks pegawai
  items: Array<{ item: Omit<KpiItem, "bobotKpi">; bobot: Map<number, number> }>;
};

function imporFormatSumber(
  workbook: Workbook,
  sheet: Worksheet,
  namaFile: string,
  dasar: KpiDataset,
): KpiDivision {
  // Nama divisi dari judul (baris 1-5) atau dari nama file.
  let namaDivisi = "";
  for (let r = 1; r <= Math.min(5, sheet.rowCount); r += 1) {
    const gabung: string[] = [];
    for (let c = 1; c <= Math.min(sheet.columnCount, 8); c += 1) {
      const isi = clean(nilai(sheet, r, c));
      if (isi) gabung.push(isi);
    }
    const baris = gabung.join(" ");
    if (/KPI/i.test(baris) && /TAHUN/i.test(baris)) {
      namaDivisi = namaDivisiDariJudul(baris);
      break;
    }
  }
  if (!namaDivisi) namaDivisi = namaDivisiDariFile(namaFile);
  if (!namaDivisi) namaDivisi = namaFile.replace(/\.xlsx$/i, "");

  // Cari baris header KPI (baris 1-10).
  let barisHeader = -1;
  for (let r = 1; r <= Math.min(10, sheet.rowCount); r += 1) {
    const kolom: string[] = [];
    for (let c = 1; c <= sheet.columnCount; c += 1) {
      kolom.push(norm(nilai(sheet, r, c)));
    }
    const adaKpi = kolom.some((sel) => sel.includes("KEYPERFORMANCEINDIKATOR"));
    const adaNo = kolom.includes("NO");
    const adaTarget = kolom.includes("TARGET");
    const adaBobot = kolom.some((sel) => sel.startsWith("BOBOT"));
    if (adaKpi && adaNo && (adaTarget || adaBobot)) {
      barisHeader = r;
      break;
    }
  }
  if (barisHeader < 0) {
    throw new Error("Header tabel KPI tidak ditemukan pada sheet Original KPI.");
  }

  const header: string[] = [];
  for (let c = 1; c <= sheet.columnCount; c += 1) {
    header.push(norm(nilai(sheet, barisHeader, c)));
  }
  const cariKolom = (...nama: string[]) => {
    for (const n of nama) {
      const indeks = header.indexOf(norm(n));
      if (indeks >= 0) return indeks + 1;
    }
    return 0;
  };
  const cariKolomMengandung = (...bagian: string[]) => {
    for (let i = 0; i < header.length; i += 1) {
      if (bagian.every((b) => header[i].includes(norm(b)))) return i + 1;
    }
    return 0;
  };

  const kolomNo = cariKolom("NO");
  const kolomSasaran = cariKolomMengandung("SASARAN", "STRATEGIS");
  const kolomProgram = cariKolomMengandung("PROGRAM");
  const kolomKpi = cariKolomMengandung("KEY", "PERFORMANCE", "INDIKATOR");
  const kolomFormula = cariKolom("FORMULA");
  const kolomSatuan = cariKolom("SATUAN");
  const kolomPolaritas = cariKolom("POLARITAS");
  const kolomTarget = cariKolom("TARGET");
  const kolomBobot = cariKolomMengandung("BOBOT");
  const kolomRealisasi = cariKolom("REALISASI");
  const kolomCapaian = cariKolom("CAPAIAN");
  const kolomRating = cariKolom("RATING");
  const kolomNilai = cariKolom("NILAI KPI");
  if (!kolomKpi) {
    throw new Error("Kolom KEY PERFORMANCE INDICATOR tidak ditemukan pada file.");
  }

  // Sebagian file (misal KPI RUA) tidak punya header "BOBOT KPI"; kolom
  // pegawai langsung berada setelah TARGET/POLARITAS/SATUAN/KPI.
  const kolomAwalOrang = kolomBobot
    ? kolomBobot
    : Math.max(kolomTarget, kolomPolaritas, kolomSatuan, kolomKpi) + 1;
  const setelahBobot = [kolomRealisasi, kolomCapaian, kolomRating, kolomNilai].filter(
    (c) => c > kolomAwalOrang,
  );
  const kolomAkhirOrang = (setelahBobot.length ? Math.min(...setelahBobot) : sheet.columnCount + 1) - 1;

  // Baca nama & STB pegawai (maks 4 baris di bawah header).
  const batasHeaderPegawai = Math.min(barisHeader + 4, sheet.rowCount);
  const master = bacaMasterPegawai(workbook);
  const kolomOrang: OrangKolom[] = [];
  for (let c = kolomAwalOrang; c <= kolomAkhirOrang; c += 1) {
    let label = "";
    let stb = "";
    for (let r = barisHeader + 1; r <= batasHeaderPegawai; r += 1) {
      const isi = clean(nilai(sheet, r, c));
      if (!isi) continue;
      if (isStb(isi)) {
        if (!stb) stb = isi;
        continue;
      }
      const n = norm(isi);
      if (n.startsWith("BOBOT") || n.startsWith("REALISASI") || n.startsWith("SUB")) continue;
      if (!label) label = isi;
    }
    if (!label && !stb) continue;
    kolomOrang.push({ kolom: c, label: label || stb, stb, profil: {} });
  }
  if (kolomOrang.length === 0) {
    throw new Error("Tidak ada pegawai yang ditemukan pada header file.");
  }

  const existing = cariDivisi(dasar, namaDivisi);
  for (const orang of kolomOrang) {
    const profilMaster = orang.stb ? master.get(orang.stb.toUpperCase()) : undefined;
    orang.orangLama = existing?.orang.find(
      (lama) =>
        (orang.stb && kunciOrang(lama.stb) === kunciOrang(orang.stb)) ||
        (!orang.stb && kunciOrang(lama.nama) === kunciOrang(orang.label)),
    );
    orang.profil = {
      stb: orang.stb || orang.orangLama?.stb || profilMaster?.stb || "",
      nama: profilMaster?.nama || orang.orangLama?.nama || orang.label,
      label: orang.label || orang.orangLama?.label || orang.label,
      jabatan: profilMaster?.jabatan || orang.orangLama?.jabatan || "",
      unitKerja: profilMaster?.unitKerja || orang.orangLama?.unitKerja || "",
      bagian: profilMaster?.bagian || orang.orangLama?.bagian || "",
      direktorat: profilMaster?.direktorat || orang.orangLama?.direktorat || "",
      kodeSatuanKerja:
        profilMaster?.kodeSatuanKerja || orang.orangLama?.kodeSatuanKerja || "",
    };
  }

  // Telusuri baris data: perspektif, bobot perspektif, dan indikator KPI.
  const perspektif: PerspektifMentah[] = [];
  let aktif: PerspektifMentah | undefined;

  for (let r = barisHeader + 1; r <= sheet.rowCount; r += 1) {
    const kolomAwal = Math.max(1, kolomAwalOrang - 1);
    const nilaiAwal: string[] = [];
    for (let c = 1; c <= kolomAwal; c += 1) {
      nilaiAwal.push(clean(nilai(sheet, r, c)));
    }
    const pertama = nilaiAwal[0] ?? "";
    const selPerspektif = nilaiAwal.find((sel) =>
      norm(sel).startsWith("PERSPEKTIF"),
    );

    if (selPerspektif) {
      const nama = selPerspektif.replace(/^PERSPEKTIF\s*/i, "").trim() || selPerspektif;
      aktif = { nama, bobot: new Map(), items: [] };
      for (const orang of kolomOrang) {
        const n = persen(sheet, r, orang.kolom);
        if (n !== null) aktif.bobot.set(orang.kolom, n);
      }
      perspektif.push(aktif);
      continue;
    }

    if (!aktif) continue;

    const adaLabelBobot = nilaiAwal.some((sel) =>
      norm(sel).includes("BOBOTPERSPEKTIF"),
    );
    if (adaLabelBobot) {
      const total = nilaiAwal.some((sel) =>
        norm(sel).includes("TOTALBOBOTPERSPEKTIF"),
      );
      if (!total) {
        for (const orang of kolomOrang) {
          if (aktif.bobot.has(orang.kolom)) continue;
          const n = persen(sheet, r, orang.kolom);
          if (n !== null) aktif.bobot.set(orang.kolom, n);
        }
      }
      continue;
    }

    const namaKpi = clean(nilai(sheet, r, kolomKpi));
    if (!namaKpi) continue;
    if (/^SUB\s*TOTAL/i.test(namaKpi) || /^SUB\s*TOTAL/i.test(pertama)) continue;
    if (/^BOBOT\s*PERSPEKTIF/i.test(namaKpi)) continue;
    if (/^TOTAL\s*BOBOT\s*PERSPEKTIF/i.test(namaKpi)) continue;

    const bobot = new Map<number, number>();
    for (const orang of kolomOrang) {
      const n = persen(sheet, r, orang.kolom);
      if (n !== null && n !== 0) bobot.set(orang.kolom, n);
    }
    if (bobot.size === 0) continue;

    aktif.items.push({
      item: {
        no: kolomNo ? clean(nilai(sheet, r, kolomNo)) : "",
        sasaran: kolomSasaran ? clean(nilai(sheet, r, kolomSasaran)) : "",
        program: kolomProgram ? clean(nilai(sheet, r, kolomProgram)) : "",
        kpi: namaKpi,
        formula: kolomFormula ? clean(nilai(sheet, r, kolomFormula)) : "",
        satuan: kolomSatuan ? clean(nilai(sheet, r, kolomSatuan)) : "",
        polaritas: kolomPolaritas ? clean(nilai(sheet, r, kolomPolaritas)) : "",
        target: kolomTarget ? clean(nilai(sheet, r, kolomTarget)) : "",
        realisasi: kolomRealisasi ? clean(nilai(sheet, r, kolomRealisasi)) : "",
        capaian: kolomCapaian ? clean(nilai(sheet, r, kolomCapaian)) : "",
      },
      bobot,
    });
  }

  if (
    perspektif.length === 0 ||
    !perspektif.some((item) => item.items.length > 0)
  ) {
    throw new Error("Tidak ditemukan perspektif dan indikator KPI pada file.");
  }

  const divisionKey = existing?.key ?? `impor-${buatNamaKey(namaDivisi)}`;

  // Susun data per pegawai.
  const orang: KpiPerson[] = kolomOrang
    .map((kolom) => {
      const daftarPerspektif = perspektif
        .map((pers): KpiPerspective | null => {
          const kpi: KpiItem[] = pers.items
            .filter((baris) => baris.bobot.has(kolom.kolom))
            .map((baris) => ({
              ...baris.item,
              bobotKpi: baris.bobot.get(kolom.kolom) ?? 0,
            }));
          if (kpi.length === 0) return null;
          return {
            nama: pers.nama,
            bobotPerspektif: pers.bobot.get(kolom.kolom) ?? null,
            subtotalBobot: bulat(
              kpi.reduce((total, item) => total + item.bobotKpi, 0),
            ),
            kpi,
          };
        })
        .filter((item): item is KpiPerspective => item !== null);

      const totalBobotPerspektif = bulat(
        daftarPerspektif.reduce(
          (total, item) => total + (item.bobotPerspektif ?? 0),
          0,
        ),
      );

      return {
        key:
          kolom.orangLama?.key ??
          `impor:${divisionKey}:${kolom.stb || buatNamaKey(kolom.label)}`,
        label: kolom.label,
        stb: kolom.profil.stb ?? "",
        nama: kolom.profil.nama ?? kolom.label,
        jabatan: kolom.profil.jabatan ?? "",
        unitKerja: kolom.profil.unitKerja ?? "",
        bagian: kolom.profil.bagian ?? "",
        direktorat: kolom.profil.direktorat ?? "",
        kodeSatuanKerja: kolom.profil.kodeSatuanKerja ?? "",
        totalBobotPerspektif,
        jumlahPerspektif: daftarPerspektif.length,
        jumlahKpi: daftarPerspektif.reduce(
          (total, item) => total + item.kpi.length,
          0,
        ),
        perspektif: daftarPerspektif,
      };
    })
    .filter((item) => item.jumlahKpi > 0);

  if (orang.length === 0) {
    throw new Error("Tidak ada pegawai yang memiliki bobot KPI pada file.");
  }

  return {
    key: divisionKey,
    nama: existing?.nama ?? namaDivisi,
    file: namaFile,
    jumlahOrang: orang.length,
    orang,
  };
}

// ---------------------------------------------------------------------------
// Format 2: file hasil "Export Divisi" (satu sheet, nama divisi di sel A1)
// ---------------------------------------------------------------------------

function imporFormatEkspor(
  sheet: Worksheet,
  namaFile: string,
  dasar: KpiDataset,
): KpiDivision {
  const namaWorkbook = teks(sheet.getCell("A1")).trim();
  if (!/^(DIVISI|DIREKSI)\b/i.test(namaWorkbook)) {
    throw new Error(
      "Format tidak sesuai: file harus punya sheet \"Original KPI\" atau nama divisi di sel A1.",
    );
  }

  const header = sheet.getRow(6);
  const kolomFormula = Array.from(
    { length: sheet.columnCount },
    (_, index) => index + 1,
  ).find((column) => nilai(sheet, 6, column).toUpperCase() === "FORMULA");
  if (!kolomFormula) {
    throw new Error("Header FORMULA pada baris 6 tidak ditemukan.");
  }
  const kolomKpi = kolomFormula - 1;
  const kolomSasaran = kolomKpi === 3 ? 2 : 0;
  const kolomTarget = kolomFormula + 3;
  const kolomAwalOrang = kolomTarget + 1;
  const kolomRealisasi = Array.from(
    { length: sheet.columnCount },
    (_, index) => index + 1,
  ).find((column) => teks(header.getCell(column)).toUpperCase() === "REALISASI");
  if (!kolomRealisasi || kolomRealisasi <= kolomAwalOrang) {
    throw new Error("Header REALISASI pada baris 6 tidak ditemukan.");
  }

  const existing = cariDivisi(dasar, namaWorkbook);
  const divisionKey = existing?.key ?? `impor-${buatNamaKey(namaWorkbook)}`;

  const employees = Array.from(
    { length: kolomRealisasi - kolomAwalOrang },
    (_, index) => {
      const column = index + kolomAwalOrang;
      const label = nilai(sheet, 7, column);
      const stb = nilai(sheet, 9, column);
      if (!label && !stb) return undefined;

      const orangLama = existing?.orang.find(
        (orang) =>
          (stb && kunciOrang(orang.stb) === kunciOrang(stb)) ||
          (!stb && label && kunciOrang(orang.nama) === kunciOrang(label)),
      );

      return {
        column,
        person: {
          ...(orangLama ?? {
            key: `impor:${divisionKey}:${stb || buatNamaKey(label) || index}`,
            label,
            stb,
            nama: label || stb,
            jabatan: "",
            unitKerja: "",
            bagian: "",
            direktorat: "",
            kodeSatuanKerja: "",
            totalBobotPerspektif: 0,
            jumlahPerspektif: 0,
            jumlahKpi: 0,
            perspektif: [],
          }),
          label: label || orangLama?.label || orangLama?.nama || stb,
          stb: stb || orangLama?.stb || "",
          perspektif: [] as KpiPerspective[],
        } satisfies KpiPerson,
      };
    },
  ).filter((employee): employee is NonNullable<typeof employee> => employee !== undefined);

  if (employees.length === 0) {
    throw new Error("Tidak ada pegawai pada baris 7 dan 9.");
  }

  const perspektif: Array<{
    nama: string;
    bobot: (number | null)[];
    subtotal: (number | null)[];
    items: KpiItem[][];
  }> = [];
  let aktif: (typeof perspektif)[number] | undefined;

  for (let rowNumber = 10; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const labelPerspektif = nilai(sheet, rowNumber, 1);
    const labelKpi = nilai(sheet, rowNumber, kolomKpi);
    const labelAwal: string[] = [];
    for (let c = 1; c < kolomAwalOrang; c += 1) {
      labelAwal.push(nilai(sheet, rowNumber, c));
    }
    const penandaBobot = labelAwal.find((label) => /^BOBOT PERSPEKTIF\b/i.test(label));
    const penandaSubtotal = labelAwal.find((label) => /^SUB TOTAL BOBOT KPI\b/i.test(label));

    if (/^PERSPEKTIF\b/i.test(labelPerspektif)) {
      aktif = {
        nama: labelPerspektif.replace(/^PERSPEKTIF\s*/i, "").trim(),
        bobot: employees.map(({ column }) => persen(sheet, rowNumber, column)),
        subtotal: employees.map(() => null),
        items: employees.map(() => []),
      };
      perspektif.push(aktif);
    }

    if (!aktif) continue;

    if (penandaBobot) {
      aktif.bobot = employees.map(({ column }) => persen(sheet, rowNumber, column));
      continue;
    }

    if (penandaSubtotal) {
      aktif.subtotal = employees.map(({ column }) => persen(sheet, rowNumber, column));
      continue;
    }

    if (
      !labelKpi ||
      /^KEY PERFORMANCE/i.test(labelKpi) ||
      /^PERSPEKTIF\b/i.test(labelPerspektif)
    ) {
      continue;
    }

    const perspektifAktif = aktif;
    employees.forEach(({ column }, index) => {
      const bobotKpi = persen(sheet, rowNumber, column);
      if (bobotKpi === null) return;
      perspektifAktif.items[index].push({
        no: nilai(sheet, rowNumber, 1),
        sasaran: kolomSasaran ? nilai(sheet, rowNumber, kolomSasaran) : "",
        program: "",
        kpi: labelKpi,
        formula: nilai(sheet, rowNumber, kolomFormula),
        satuan: nilai(sheet, rowNumber, kolomFormula + 1),
        polaritas: nilai(sheet, rowNumber, kolomFormula + 2),
        target: nilai(sheet, rowNumber, kolomTarget),
        realisasi: nilai(sheet, rowNumber, kolomRealisasi),
        capaian: nilai(sheet, rowNumber, kolomRealisasi + 1),
        bobotKpi,
      });
    });
  }

  if (
    perspektif.length === 0 ||
    !perspektif.some((item) => item.items.some((items) => items.length > 0))
  ) {
    throw new Error("Tidak ditemukan perspektif dan indikator KPI pada file.");
  }

  const orang = employees.map(({ person }, index) => {
    const daftarPerspektif = perspektif.map((item): KpiPerspective => {
      const items = item.items[index];
      return {
        nama: item.nama,
        bobotPerspektif: item.bobot[index],
        subtotalBobot:
          item.subtotal[index] ??
          bulat(items.reduce((total, kpi) => total + kpi.bobotKpi, 0)),
        kpi: items.map((kpi) => ({ ...kpi })),
      };
    });

    return {
      ...person,
      perspektif: daftarPerspektif,
      jumlahPerspektif: daftarPerspektif.length,
      jumlahKpi: daftarPerspektif.reduce((total, item) => total + item.kpi.length, 0),
      totalBobotPerspektif: bulat(
        daftarPerspektif.reduce(
          (total, item) => total + (item.bobotPerspektif ?? 0),
          0,
        ),
      ),
    };
  });

  return {
    key: divisionKey,
    nama: existing?.nama ?? namaWorkbook,
    file: namaFile,
    jumlahOrang: orang.length,
    orang,
  };
}

// Fungsi utama: membaca file Excel -> memilih format -> mengembalikan
// dataset baru dan divisi yang berhasil diimpor.
export async function imporKpiDivisi(
  file: File,
  dasar: KpiDataset,
): Promise<{ data: KpiDataset; divisi: KpiDivision }> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());

  const sheetOriginal = cariSheetOriginal(workbook);
  const sheet = sheetOriginal ?? workbook.worksheets[0];
  if (!sheet) throw new Error("File Excel tidak memiliki sheet.");

  const divisi = sheetOriginal
    ? imporFormatSumber(workbook, sheetOriginal, file.name, dasar)
    : imporFormatEkspor(sheet, file.name, dasar);

  const existing = dasar.divisi.find((item) => item.key === divisi.key);
  const nextDivisions = existing
    ? dasar.divisi.map((item) => (item.key === divisi.key ? divisi : item))
    : [...dasar.divisi, divisi];

  return {
    data: { ...dasar, divisi: nextDivisions },
    divisi,
  };
}
