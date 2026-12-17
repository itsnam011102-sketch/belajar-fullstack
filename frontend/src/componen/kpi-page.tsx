// Halaman KPI Divisi. Isinya:
// - pemilih divisi (tab) + tombol Export STB, Export Divisi, dan Impor KPI,
// - daftar orang di divisi terpilih (bisa dicari),
// - detail KPI orang terpilih (tambah/edit/hapus KPI),
// - modal EditorKpi untuk mengisi form KPI.
// Perubahan KPI disimpan ke localStorage lewat kpi-storage.ts.
import { useMemo, useState, type ChangeEvent } from "react";
import {
  exportKpiDivision,
  exportKpiPerson,
} from "../lib/export-kpi";
import { imporKpiDivisi } from "../lib/import-kpi";
import { bacaKpiTersimpan, simpanKpiTersimpan } from "../lib/kpi-storage";
import {
  formatPersen,
  inisial,
  judulDivisi,
  kpiData,
  namaPendek,
  orangAwal,
  posisiRingkas,
  type KpiDivision,
  type KpiItem,
  type KpiPerspective,
} from "../lib/kpi";
import "./kpi-page.css";

// State untuk modal editor: KPI milik perspektif & baris mana yang sedang diedit.
// indeksBaris = null berarti sedang menambah KPI baru.
type EditorKpiState = {
  indeksPerspektif: number;
  indeksBaris: number | null;
  item: KpiItem;
};

export default function KpiPage() {
  // Baca data KPI: gabungan kpi.json + perubahan yang tersimpan di browser.
  const [dataAwal] = useState(() => bacaKpiTersimpan(kpiData));
  const [dataset, setDataset] = useState(dataAwal.data);
  const DIVISI = dataset.divisi;
  const [divisiKey, setDivisiKey] = useState(DIVISI[0]?.key ?? "");
  const [orangKey, setOrangKey] = useState(orangAwal(DIVISI[0])?.key ?? "");
  const [cari, setCari] = useState("");
  const [mengekspor, setMengekspor] = useState(false);
  const [errorEkspor, setErrorEkspor] = useState("");
  const [mengeksporStb, setMengeksporStb] = useState(false);
  const [errorEksporStb, setErrorEksporStb] = useState("");
  const [mengimpor, setMengimpor] = useState(false);
  const [errorImpor, setErrorImpor] = useState(dataAwal.error);
  const [suksesImpor, setSuksesImpor] = useState("");
  const [editorKpi, setEditorKpi] = useState<EditorKpiState | null>(null);
  const [errorSimpanKpi, setErrorSimpanKpi] = useState("");

  // Divisi dan orang yang sedang dipilih (fallback ke yang pertama jika key tidak ketemu).
  const divisi = DIVISI.find((d) => d.key === divisiKey) ?? DIVISI[0]!;
  const totalKpi = useMemo(
    () => divisi?.orang.reduce((jumlah, orang) => jumlah + orang.jumlahKpi, 0) ?? 0,
    [divisi],
  );

  // Orang dengan STB ditampilkan lebih dulu; kolom peran/direksi di bawahnya.
  const urut = useMemo(
    () =>
      [...(divisi?.orang ?? [])].sort(
        (a, b) => Number(Boolean(b.stb)) - Number(Boolean(a.stb)),
      ),
    [divisi],
  );

  const orang = urut.find((o) => o.key === orangKey) ?? orangAwal(divisi);

  // Filter daftar orang berdasarkan kata kunci (nama / STB / label).
  const kataKunci = cari.trim().toLowerCase();
  const hasil = useMemo(() => {
    if (!kataKunci) return urut;
    return urut.filter(
      (o) =>
        o.nama.toLowerCase().includes(kataKunci) ||
        o.stb.toLowerCase().includes(kataKunci) ||
        o.label.toLowerCase().includes(kataKunci),
    );
  }, [urut, kataKunci]);

  // Ganti divisi aktif, reset pilihan orang, pencarian, dan pesan-pesan status.
  function pilihDivisi(berikut: KpiDivision) {
    setDivisiKey(berikut.key);
    setOrangKey(orangAwal(berikut)?.key ?? "");
    setCari("");
    setErrorEkspor("");
    setErrorEksporStb("");
    setSuksesImpor("");
  }

  // Tombol "Export Divisi": unduh rekap KPI seluruh orang di divisi ini.
  async function handleEksporDivisi() {
    if (!divisi) return;
    setMengekspor(true);
    setErrorEkspor("");
    try {
      await exportKpiDivision(divisi, dataset.tahun);
    } catch (err) {
      console.error(err);
      setErrorEkspor("Gagal membuat file Excel. Coba lagi.");
    } finally {
      setMengekspor(false);
    }
  }

  // Tombol "Export STB": unduh lembar penilaian KPI satu pegawai terpilih.
  async function handleEksporStb() {
    if (!divisi || !orang?.stb) return;
    setMengeksporStb(true);
    setErrorEksporStb("");
    try {
      await exportKpiPerson(divisi, orang, dataset.tahun);
    } catch (err) {
      console.error(err);
      setErrorEksporStb("Gagal membuat file KPI pegawai. Coba lagi.");
    } finally {
      setMengeksporStb(false);
    }
  }

  // Tombol "Impor KPI Divisi": baca file Excel lalu simpan hasilnya ke state + localStorage.
  async function handleImpor(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setMengimpor(true);
    setErrorImpor("");
    setSuksesImpor("");
    try {
      const hasil = await imporKpiDivisi(file, dataset);
      const pulih = simpanKpiTersimpan(hasil.divisi);
      setDataset(hasil.data);
      setDivisiKey(hasil.divisi.key);
      setOrangKey(orangAwal(hasil.divisi)?.key ?? "");
      setCari("");
      setSuksesImpor(
        pulih
          ? `KPI ${judulDivisi(hasil.divisi.nama)} berhasil diimpor. Data impor lain yang sebelumnya rusak di browser ini telah dihapus.`
          : `KPI ${judulDivisi(hasil.divisi.nama)} berhasil diimpor dan disimpan di browser ini.`,
      );
    } catch (err) {
      console.error(err);
      setErrorImpor(
        err instanceof Error ? err.message : "Gagal mengimpor file KPI.",
      );
    } finally {
      input.value = "";
      setMengimpor(false);
    }
  }

  // Simpan hasil modal editor: tambah KPI baru atau ubah KPI yang sudah ada,
  // lalu hitung ulang subtotal bobot, jumlahKpi, dan simpan ke localStorage.
  function simpanPerubahanKpi(item: KpiItem) {
    if (!divisi || !orang || !editorKpi) return;

    const perspektif = orang.perspektif.map((itemPerspektif, indeks) => {
      if (indeks !== editorKpi.indeksPerspektif) return itemPerspektif;
      const kpi = [...itemPerspektif.kpi];
      if (editorKpi.indeksBaris === null) {
        kpi.push(item);
      } else {
        kpi[editorKpi.indeksBaris] = item;
      }
      return {
        ...itemPerspektif,
        kpi,
        subtotalBobot: kpi.reduce((total, itemKpi) => total + itemKpi.bobotKpi, 0),
      };
    });
    const orangBaru = {
      ...orang,
      perspektif,
      jumlahKpi: perspektif.reduce((total, itemPerspektif) => total + itemPerspektif.kpi.length, 0),
    };
    const divisiBaru = {
      ...divisi,
      orang: divisi.orang.map((itemOrang) =>
        itemOrang.key === orang.key ? orangBaru : itemOrang,
      ),
    };

    try {
      simpanKpiTersimpan(divisiBaru);
      setDataset((data) => ({
        ...data,
        divisi: data.divisi.map((itemDivisi) =>
          itemDivisi.key === divisiBaru.key ? divisiBaru : itemDivisi,
        ),
      }));
      setErrorSimpanKpi("");
      setEditorKpi(null);
    } catch (err) {
      console.error(err);
      setErrorSimpanKpi(
        err instanceof Error
          ? `Perubahan KPI gagal disimpan: ${err.message}`
          : "Perubahan KPI gagal disimpan.",
      );
    }
  }

  // Hapus satu KPI (setelah konfirmasi), hitung ulang subtotal, lalu simpan.
  function hapusKpi(indeksPerspektif: number, indeksBaris: number, item: KpiItem) {
    if (!divisi || !orang) return;
    if (!window.confirm(`Hapus KPI "${item.kpi}"? Tindakan ini tidak bisa dibatalkan.`)) {
      return;
    }

    const perspektif = orang.perspektif.map((itemPerspektif, indeks) => {
      if (indeks !== indeksPerspektif) return itemPerspektif;
      const kpi = itemPerspektif.kpi.filter((_, baris) => baris !== indeksBaris);
      return {
        ...itemPerspektif,
        kpi,
        subtotalBobot: kpi.reduce((total, itemKpi) => total + itemKpi.bobotKpi, 0),
      };
    });
    const orangBaru = {
      ...orang,
      perspektif,
      jumlahKpi: perspektif.reduce((total, itemPerspektif) => total + itemPerspektif.kpi.length, 0),
    };
    const divisiBaru = {
      ...divisi,
      orang: divisi.orang.map((itemOrang) =>
        itemOrang.key === orang.key ? orangBaru : itemOrang,
      ),
    };

    try {
      simpanKpiTersimpan(divisiBaru);
      setDataset((data) => ({
        ...data,
        divisi: data.divisi.map((itemDivisi) =>
          itemDivisi.key === divisiBaru.key ? divisiBaru : itemDivisi,
        ),
      }));
      setErrorSimpanKpi("");
    } catch (err) {
      console.error(err);
      setErrorSimpanKpi(
        err instanceof Error
          ? `KPI gagal dihapus: ${err.message}`
          : "KPI gagal dihapus.",
      );
    }
  }

  return (
    <div className="kpi-page">
      <section className="card kpi-divisi">
        <div className="kpi-divisi__ringkas">
          <div>
            <p className="kpi-divisi__eyebrow">KPI Tahun {dataset.tahun}</p>
            <h3 className="kpi-divisi__judul">
              {divisi ? judulDivisi(divisi.nama) : "Belum ada data divisi"}
            </h3>
            <p className="kpi-divisi__meta">
              {divisi
                ? `${divisi.jumlahOrang} orang · ${totalKpi} KPI · ${divisi.file}`
                : "Impor file KPI per divisi untuk mulai melihat data."}
            </p>
          </div>
          <div className="kpi-divisi__aksi">
            <button
              type="button"
              className="kpi-export"
              onClick={handleEksporStb}
              disabled={mengeksporStb || !orang?.stb}
              title={!orang?.stb ? "Pegawai ini tidak memiliki STB." : undefined}
            >
              {mengeksporStb ? "Menyiapkan…" : "Export STB"}
            </button>
            <button
              type="button"
              className="kpi-export kpi-export--divisi"
              onClick={handleEksporDivisi}
              disabled={mengekspor || !divisi?.orang.length}
            >
              {mengekspor ? "Menyiapkan…" : "Export Divisi"}
            </button>
            <label className="kpi-import">
              <span>{mengimpor ? "Mengimpor…" : "Impor KPI Divisi"}</span>
              <input
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                aria-label="Pilih file Excel KPI untuk diimpor"
                onChange={handleImpor}
                disabled={mengimpor}
              />
            </label>
            <div className="kpi-divisi__stat">
              <span>{DIVISI.length}</span>
              <small>Divisi</small>
            </div>
          </div>
        </div>

        {errorEkspor && (
          <p className="kpi-divisi__error" role="alert">
            {errorEkspor}
          </p>
        )}
        {errorEksporStb && (
          <p className="kpi-divisi__error" role="alert">
            {errorEksporStb}
          </p>
        )}
        {errorImpor && (
          <p className="kpi-divisi__error" role="alert">
            {errorImpor}
          </p>
        )}
        {suksesImpor && (
          <p className="kpi-divisi__success" role="status">
            {suksesImpor}
          </p>
        )}
        {errorSimpanKpi && (
          <p className="kpi-divisi__error" role="alert">
            {errorSimpanKpi}
          </p>
        )}

        <div className="kpi-divisi__tabs" role="tablist" aria-label="Pilih divisi">
          {DIVISI.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={item.key === divisi?.key}
              className={`kpi-divisi__tab${item.key === divisi?.key ? " is-active" : ""}`}
              onClick={() => pilihDivisi(item)}
            >
              <span>{namaPendek(item)}</span>
              <small>{item.jumlahOrang} orang</small>
            </button>
          ))}
        </div>
      </section>

      <div className="kpi-page__grid">
        <aside className="card kpi-orang">
          <div className="card__header kpi-orang__header">
            <span>Pilih Orang</span>
            <span className="kpi-orang__count">{divisi.jumlahOrang} orang</span>
          </div>

          <div className="kpi-orang__body">
            <label className="kpi-cari">
              <span>Cari nama atau STB</span>
              <input
                type="search"
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                placeholder="Contoh: 5333 atau Leli…"
              />
            </label>

            <div className="kpi-orang__list" role="list">
              {hasil.length === 0 ? (
                <p className="kpi-orang__kosong">
                  Tidak ada nama atau STB yang cocok.
                </p>
              ) : (
                hasil.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    role="listitem"
                    className={`kpi-orang__item${item.key === orang?.key ? " is-active" : ""}`}
                    onClick={() => setOrangKey(item.key)}
                  >
                    <span className="kpi-orang__avatar">{inisial(item.nama)}</span>
                    <span className="kpi-orang__identitas">
                      <strong>{item.nama}</strong>
                      <small>
                        {item.stb ? `STB ${item.stb}` : "Tanpa STB"}
                        {posisiRingkas(item) ? ` · ${posisiRingkas(item)}` : ""}
                      </small>
                    </span>
                    <span className="kpi-orang__jumlah">{item.jumlahKpi}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </aside>

        <section className="kpi-detail">
          {!orang ? (
            <div className="card kpi-detail__kosong">
              Pilih satu orang untuk melihat KPI-nya.
            </div>
          ) : (
            <>
              <div className="card kpi-hero">
                <div className="kpi-hero__atas">
                  <span className="kpi-hero__avatar">{inisial(orang.nama)}</span>
                  <div className="kpi-hero__identitas">
                    <p className="kpi-hero__eyebrow">{judulDivisi(divisi.nama)}</p>
                    <h2>{orang.nama}</h2>
                    <p className="kpi-hero__meta">
                      {orang.stb ? (
                        <span className="kpi-hero__stb">STB {orang.stb}</span>
                      ) : (
                        <span className="kpi-hero__stb">Tanpa STB</span>
                      )}
                      {orang.jabatan && <span>{orang.jabatan}</span>}
                      {(orang.bagian || orang.unitKerja) && (
                        <span>{orang.bagian || orang.unitKerja}</span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="kpi-hero__statistik">
                  <div>
                    <strong>{orang.jumlahKpi}</strong>
                    <span>KPI</span>
                  </div>
                  <div>
                    <strong>{orang.jumlahPerspektif}</strong>
                    <span>Perspektif</span>
                  </div>
                  <div>
                    <strong>{formatPersen(orang.totalBobotPerspektif)}</strong>
                    <span>Bobot perspektif</span>
                  </div>
                </div>

                {Math.abs(orang.totalBobotPerspektif - 100) > 0.5 && (
                  <p className="kpi-hero__catatan">
                    Total bobot perspektif pada file sumber{" "}
                    <strong>{formatPersen(orang.totalBobotPerspektif)}</strong>. Data
                    ditampilkan apa adanya tanpa disesuaikan.
                  </p>
                )}
              </div>

              <div className="kpi-perspektif">
                {orang.perspektif.map((perspektif, indeks) => (
                  <PerspektifCard
                    key={`${orang.key}-${perspektif.nama}`}
                    perspektif={perspektif}
                    indeks={indeks}
                    onTambah={() => {
                      setErrorSimpanKpi("");
                      setEditorKpi({
                        indeksPerspektif: indeks,
                        indeksBaris: null,
                        item: {
                          no: String(perspektif.kpi.length + 1),
                          sasaran: "",
                          program: "",
                          kpi: "",
                          formula: "",
                          satuan: "",
                          polaritas: "",
                          target: "",
                          realisasi: "",
                          capaian: "",
                          bobotKpi: 0,
                        },
                      });
                    }}
                    onEdit={(indeksBaris, item) => {
                      setErrorSimpanKpi("");
                      setEditorKpi({
                        indeksPerspektif: indeks,
                        indeksBaris,
                        item,
                      });
                    }}
                    onHapus={(indeksBaris, item) =>
                      hapusKpi(indeks, indeksBaris, item)
                    }
                  />
                ))}
              </div>

              <p className="kpi-sumber">
                Sumber: sheet <em>Original KPI</em> pada {divisi.file}. Bobot
                mengikuti kolom {orang.nama} di file sumber; kolom realisasi dan
                capaian tidak ditampilkan karena bernilai untuk divisi, bukan
                penilaian individual.
              </p>
            </>
          )}
        </section>
      </div>
      {editorKpi && (
        <EditorKpi
          item={editorKpi.item}
          onClose={() => setEditorKpi(null)}
          onSave={simpanPerubahanKpi}
        />
      )}
    </div>
  );
}

// Kartu satu perspektif: judul, bobot, tabel daftar KPI, dan tombol tambah/edit/hapus.
function PerspektifCard({
  perspektif,
  indeks,
  onTambah,
  onEdit,
  onHapus,
}: {
  perspektif: KpiPerspective;
  indeks: number;
  onTambah: () => void;
  onEdit: (indeksBaris: number, item: KpiItem) => void;
  onHapus: (indeksBaris: number, item: KpiItem) => void;
}) {
  const subtotalGanjil = Math.abs(perspektif.subtotalBobot - 100) > 0.5;

  return (
    <section className="card kpi-persp">
      <header className="kpi-persp__header">
        <div className="kpi-persp__judul">
          <span className="kpi-persp__huruf">{String.fromCharCode(65 + indeks)}</span>
          <div>
            <h3>Perspektif {judulDivisi(perspektif.nama)}</h3>
            <p>{perspektif.kpi.length} indikator</p>
          </div>
        </div>

        <div className="kpi-persp__bobot">
          <span>
            Bobot perspektif <strong>{formatPersen(perspektif.bobotPerspektif)}</strong>
          </span>
          <span className={subtotalGanjil ? "is-warning" : undefined}>
            Subtotal KPI <strong>{formatPersen(perspektif.subtotalBobot)}</strong>
            {subtotalGanjil ? " *" : ""}
          </span>
        </div>
        <button type="button" className="kpi-action kpi-action--add" onClick={onTambah}>
          Tambah KPI
        </button>
      </header>

      <div className="kpi-tabel__wrap">
        <table className="kpi-tabel">
          <thead>
            <tr>
              <th scope="col" className="kpi-tabel__no">
                No
              </th>
              <th scope="col">Key Performance Indicator</th>
              <th scope="col">Formula</th>
              <th scope="col">Target</th>
              <th scope="col">Polaritas</th>
              <th scope="col" className="kpi-tabel__angka">
                Bobot
              </th>
              <th scope="col" className="kpi-tabel__aksi">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {perspektif.kpi.map((item, baris) => (
              <tr key={`${item.kpi}-${baris}`}>
                <td className="kpi-tabel__no">{item.no || baris + 1}</td>
                <td>
                  <strong className="kpi-tabel__nama">{item.kpi}</strong>
                  {(item.sasaran || item.program) && (
                    <span className="kpi-tabel__konteks">
                      {[item.sasaran, item.program].filter(Boolean).join(" / ")}
                    </span>
                  )}
                </td>
                <td className="kpi-tabel__kecil">{item.formula || "—"}</td>
                <td className="kpi-tabel__kecil">
                  <span className="kpi-tabel__target">{item.target || "—"}</span>
                  {item.target && item.satuan && (
                    <span className="kpi-tabel__satuan">{item.satuan}</span>
                  )}
                </td>
                <td>
                  {item.polaritas ? (
                    <span
                      className={`kpi-polaritas kpi-polaritas--${item.polaritas.toLowerCase()}`}
                    >
                      {item.polaritas}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="kpi-tabel__angka">
                  <strong>{formatPersen(item.bobotKpi)}</strong>
                </td>
                <td className="kpi-tabel__aksi">
                  <div className="kpi-tabel__aksi-btns">
                    <button
                      type="button"
                      className="kpi-action"
                      onClick={() => onEdit(baris, item)}
                      aria-label={`Edit KPI ${item.kpi}`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="kpi-action kpi-action--delete"
                      onClick={() => onHapus(baris, item)}
                      aria-label={`Hapus KPI ${item.kpi}`}
                    >
                      Hapus
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {subtotalGanjil && (
        <p className="kpi-persp__warning">
          * Subtotal bobot pada file sumber {formatPersen(perspektif.subtotalBobot)},
          bukan 100%. Ditampilkan sesuai aslinya.
        </p>
      )}
    </section>
  );
}

// Modal form untuk menambah atau mengedit satu KPI.
// onSave dipanggil dengan data KPI yang sudah divalidasi.
function EditorKpi({
  item,
  onClose,
  onSave,
}: {
  item: KpiItem;
  onClose: () => void;
  onSave: (item: KpiItem) => void;
}) {
  const [form, setForm] = useState(item);
  const [error, setError] = useState("");

  // Validasi sederhana sebelum menyimpan: nama KPI wajib, bobot 0-100.
  function simpan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.kpi.trim()) {
      setError("Nama KPI wajib diisi.");
      return;
    }
    if (!Number.isFinite(form.bobotKpi) || form.bobotKpi < 0 || form.bobotKpi > 100) {
      setError("Bobot KPI harus berupa angka antara 0 sampai 100.");
      return;
    }
    onSave({ ...form, kpi: form.kpi.trim() });
  }

  // Helper untuk mengubah satu field KPI dari input form.
  function ubah(teks: keyof KpiItem, value: string) {
    setForm((sebelumnya) => ({ ...sebelumnya, [teks]: value }));
  }

  return (
    <div className="kpi-editor" role="dialog" aria-modal="true" aria-labelledby="kpi-editor-title">
      <button
        type="button"
        className="kpi-editor__backdrop"
        onClick={onClose}
        aria-label="Tutup editor KPI"
      />
      <form className="kpi-editor__box" onSubmit={simpan}>
        <header className="kpi-editor__header">
          <h2 id="kpi-editor-title">{item.kpi ? "Edit KPI" : "Tambah KPI"}</h2>
          <button type="button" className="kpi-editor__close" onClick={onClose} aria-label="Tutup">
            ×
          </button>
        </header>
        <div className="kpi-editor__body">
          {error && <p className="kpi-editor__error" role="alert">{error}</p>}
          <label>
            No.
            <input value={form.no} onChange={(event) => ubah("no", event.target.value)} />
          </label>
          <label className="kpi-editor__wide">
            Nama KPI
            <input
              value={form.kpi}
              onChange={(event) => ubah("kpi", event.target.value)}
              required
              autoFocus
            />
          </label>
          <label className="kpi-editor__wide">
            Sasaran
            <input value={form.sasaran} onChange={(event) => ubah("sasaran", event.target.value)} />
          </label>
          <label className="kpi-editor__wide">
            Program
            <input value={form.program} onChange={(event) => ubah("program", event.target.value)} />
          </label>
          <label className="kpi-editor__wide">
            Formula
            <input value={form.formula} onChange={(event) => ubah("formula", event.target.value)} />
          </label>
          <label>
            Target
            <input value={form.target} onChange={(event) => ubah("target", event.target.value)} />
          </label>
          <label>
            Satuan
            <input value={form.satuan} onChange={(event) => ubah("satuan", event.target.value)} />
          </label>
          <label>
            Polaritas
            <select value={form.polaritas} onChange={(event) => ubah("polaritas", event.target.value)}>
              <option value="">Pilih polaritas</option>
              <option value="Max">Max</option>
              <option value="Min">Min</option>
            </select>
          </label>
          <label>
            Bobot KPI (%)
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={Number.isFinite(form.bobotKpi) ? form.bobotKpi : ""}
              onChange={(event) =>
                setForm((sebelumnya) => ({
                  ...sebelumnya,
                  bobotKpi: event.target.value === "" ? Number.NaN : event.target.valueAsNumber,
                }))
              }
              required
            />
          </label>
          <label>
            Realisasi
            <input value={form.realisasi} onChange={(event) => ubah("realisasi", event.target.value)} />
          </label>
          <label>
            Capaian
            <input value={form.capaian} onChange={(event) => ubah("capaian", event.target.value)} />
          </label>
        </div>
        <footer className="kpi-editor__footer">
          <button type="button" className="kpi-action" onClick={onClose}>Batal</button>
          <button type="submit" className="kpi-action kpi-action--add">Simpan</button>
        </footer>
      </form>
    </div>
  );
}
