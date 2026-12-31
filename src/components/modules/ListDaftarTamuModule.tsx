import React, { useMemo, useState } from 'react';
import { CheckCircle2, Mail, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import {
  GuestItem,
  GuestRelation,
  GuestSide,
  InvitationStatus,
  InvitationType,
  RsvpStatus,
} from '../../types/planner';
import { computeGuestSummary, formatGuestSideLabel } from '../../utils/calculations';
import { DonutChart } from '../ui/DonutChart';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { OptionManagerModal } from '../ui/OptionManagerModal';
import { Select } from '../ui/Select';
import { ActionButtons, EmptyState } from '../ui/SharedPrimitives';

const RSVP_OPTIONS: RsvpStatus[] = ['Menunggu', 'Hadir', 'Berhalangan'];

interface GuestFormState {
  nama: string;
  tamuDari: GuestSide;
  hubungan: GuestRelation;
  jenisUndangan: InvitationType;
  jumlahTamu: number;
  status: InvitationStatus;
  rsvpStatus: RsvpStatus;
  keterangan: string;
}

const emptyGuest = (defaultRelation: GuestRelation = 'Keluarga'): GuestFormState => ({
  nama: '',
  tamuDari: 'CPW',
  hubungan: defaultRelation,
  jenisUndangan: 'Digital',
  jumlahTamu: 1,
  status: 'Belum',
  rsvpStatus: 'Menunggu',
  keterangan: '',
});

export const ListDaftarTamuModule: React.FC = () => {
  const {
    state,
    addGuestRelation,
    deleteGuestRelation,
    addGuest,
    updateGuest,
    deleteGuest,
    showToast,
  } = usePlanner();

  const [search, setSearch] = useState('');
  const [sideFilter, setSideFilter] = useState<'Semua' | GuestSide>('Semua');
  const [typeFilter, setTypeFilter] = useState<'Semua' | InvitationType>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | InvitationStatus>('Semua');
  const [sortBy, setSortBy] = useState<'order' | 'nama' | 'jumlah-desc'>('order');

  const [modalOpen, setModalOpen] = useState(false);
  const [manageRelOpen, setManageRelOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<GuestFormState>(
    emptyGuest(state.guestRelations[0] ?? 'Keluarga')
  );
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<GuestItem | null>(null);

  const relationChoices = useMemo(() => {
    const set = new Set(state.guestRelations);
    if (form.hubungan && !set.has(form.hubungan)) {
      set.add(form.hubungan);
    }
    if (set.size === 0) {
      set.add('Keluarga');
    }
    return Array.from(set);
  }, [state.guestRelations, form.hubungan]);

  const summary = useMemo(() => computeGuestSummary(state.guests), [state.guests]);

  const filteredGuests = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = state.guests.filter((g) => {
      const matchText =
        !q ||
        g.nama.toLowerCase().includes(q) ||
        g.hubungan.toLowerCase().includes(q) ||
        g.keterangan.toLowerCase().includes(q);
      const matchSide = sideFilter === 'Semua' || g.tamuDari === sideFilter;
      const matchType = typeFilter === 'Semua' || g.jenisUndangan === typeFilter;
      const matchStatus = statusFilter === 'Semua' || g.status === statusFilter;
      return matchText && matchSide && matchType && matchStatus;
    });

    if (sortBy === 'nama') {
      return [...list].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    }
    if (sortBy === 'jumlah-desc') {
      return [...list].sort((a, b) => b.jumlahTamu - a.jumlahTamu);
    }
    return list;
  }, [state.guests, search, sideFilter, typeFilter, statusFilter, sortBy]);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyGuest(state.guestRelations[0] ?? 'Keluarga'));
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (guest: GuestItem) => {
    setEditingId(guest.id);
    setForm({
      nama: guest.nama,
      tamuDari: guest.tamuDari,
      hubungan: guest.hubungan,
      jenisUndangan: guest.jenisUndangan,
      jumlahTamu: guest.jumlahTamu,
      status: guest.status,
      rsvpStatus: guest.rsvpStatus,
      keterangan: guest.keterangan,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nama.trim()) {
      setFormError('Nama tamu wajib diisi.');
      return;
    }
    if (!Number.isFinite(form.jumlahTamu) || form.jumlahTamu < 1 || form.jumlahTamu > 50) {
      setFormError('Jumlah tamu harus antara 1 sampai 50 orang.');
      return;
    }
    const payload = {
      ...form,
      nama: form.nama.trim(),
      keterangan: form.keterangan.trim(),
    };
    if (editingId) {
      await updateGuest(editingId, payload);
      showToast(`Tamu "${payload.nama}" diperbarui.`);
    } else {
      await addGuest(payload);
      showToast(`"${payload.nama}" ditambahkan ke daftar tamu.`);
    }
    setModalOpen(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteGuest(deleteTarget.id);
    showToast(`Tamu "${deleteTarget.nama}" dihapus.`);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <section aria-label="Ringkasan tamu dan kursi" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 surface-card p-5">
          <h3 className="text-xs font-semibold text-[var(--ink-muted)] mb-4">Informasi Tamu</h3>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
              <dt className="text-[var(--ink-muted)]">Total Undangan</dt>
              <dd data-testid="guests-total-entries" className="idr-num font-semibold text-[var(--ink)]">
                {summary.totalTamuEntries}
              </dd>
            </div>
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
              <dt className="text-[var(--ink-muted)]">Pihak Wanita / Pria</dt>
              <dd className="idr-num text-xs font-medium text-[var(--ink)]">
                {summary.cpwEntries} / {summary.cppEntries}
              </dd>
            </div>
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
              <dt className="text-[var(--ink-muted)]">Cetak</dt>
              <dd data-testid="guests-cetak-count" className="idr-num font-semibold text-[var(--ink)]">
                {summary.undanganCetak}
              </dd>
            </div>
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
              <dt className="text-[var(--ink-muted)]">Digital</dt>
              <dd data-testid="guests-digital-count" className="idr-num font-semibold text-[var(--ink)]">
                {summary.undanganDigital}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[var(--ink-muted)]">Terkirim</dt>
              <dd
                data-testid="guests-sent-count"
                className="idr-num font-semibold text-[var(--status-success)]"
              >
                {summary.terkirim}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[var(--ink-muted)]">Belum Kirim</dt>
              <dd
                data-testid="guests-unsent-count"
                className="idr-num font-semibold text-[var(--status-warning)]"
              >
                {summary.belumTerkirim}
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-3 surface-card p-5 flex flex-col justify-between">
          <span className="text-xs font-medium text-[var(--ink-muted)]">Kebutuhan Kursi</span>
          <p
            data-testid="guests-seats-needed"
            className="text-3xl font-semibold idr-num text-[var(--accent)] mt-3"
          >
            {summary.kursiDibutuhkan} kursi
          </p>
          <p className="text-xs text-[var(--ink-muted)] mt-3 leading-relaxed">
            Pihak Wanita {summary.cpwSeats} · Pihak Pria {summary.cppSeats} · Konfirmasi hadir{' '}
            {summary.rsvpHadirSeats} orang
          </p>
        </div>

        <div className="lg:col-span-4 surface-card p-5 flex flex-col justify-center">
          <h3 className="text-xs font-semibold text-[var(--ink-muted)] mb-3">Status Pengiriman</h3>
          <DonutChart
            slices={[
              { label: 'Terkirim', value: summary.terkirim, color: 'var(--status-success)' },
              { label: 'Belum Kirim', value: summary.belumTerkirim, color: 'var(--border-strong)' },
            ]}
            size={104}
            thickness={18}
            centerLabel={`${summary.terkirimPercent}%`}
            centerSublabel="terkirim"
            ariaLabel="Grafik status pengiriman undangan"
          />
        </div>
      </section>

      <section className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[220px] sm:max-w-sm">
            <Search
              className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama tamu, hubungan, catatan..."
              aria-label="Cari tamu"
              className="field-input pl-9"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:flex-wrap">
            <Select
              ariaLabel="Filter tamu dari Pihak Wanita atau Pihak Pria"
              value={sideFilter}
              onChange={(val) => setSideFilter(val as 'Semua' | GuestSide)}
              className="w-full sm:w-auto text-xs font-medium min-w-0 sm:min-w-[126px]"
              menuMinWidth={150}
              options={[
                { value: 'Semua', label: 'Semua pihak' },
                { value: 'CPW', label: 'Pihak Wanita' },
                { value: 'CPP', label: 'Pihak Pria' },
              ]}
            />

            <Select
              ariaLabel="Filter jenis undangan"
              value={typeFilter}
              onChange={(val) => setTypeFilter(val as 'Semua' | InvitationType)}
              className="w-full sm:w-auto text-xs font-medium min-w-0 sm:min-w-[126px]"
              menuMinWidth={150}
              options={[
                { value: 'Semua', label: 'Semua jenis' },
                { value: 'Cetak', label: 'Cetak' },
                { value: 'Digital', label: 'Digital' },
              ]}
            />

            <Select
              ariaLabel="Filter status undangan"
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as 'Semua' | InvitationStatus)}
              className="w-full sm:w-auto text-xs font-medium min-w-0 sm:min-w-[132px]"
              menuMinWidth={155}
              options={[
                { value: 'Semua', label: 'Semua status' },
                { value: 'Terkirim', label: 'Terkirim' },
                { value: 'Belum', label: 'Belum kirim' },
              ]}
            />

            <Select
              ariaLabel="Urutkan daftar tamu"
              value={sortBy}
              onChange={(val) => setSortBy(val as 'order' | 'nama' | 'jumlah-desc')}
              className="w-full sm:w-auto text-xs font-medium min-w-0 sm:min-w-[138px]"
              menuMinWidth={170}
              options={[
                { value: 'order', label: 'Urutan awal' },
                { value: 'nama', label: 'Nama (A–Z)' },
                { value: 'jumlah-desc', label: 'Tamu terbanyak' },
              ]}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => setManageRelOpen(true)}
            className="btn-secondary flex-1 sm:flex-none shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            Kelola Hubungan
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="btn-primary flex-1 sm:flex-none shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Tambah Tamu
          </button>
        </div>
      </section>

      {filteredGuests.length === 0 ? (
        <EmptyState
          title={
            state.guests.length === 0 ? 'Daftar tamu masih kosong' : 'Tidak ada tamu yang cocok'
          }
          description={
            state.guests.length === 0
              ? 'Catat tamu undangan Pihak Wanita dan Pihak Pria untuk menghitung jumlah cetak, digital, serta kebutuhan kursi.'
              : 'Ubah kata kunci pencarian atau filter untuk melihat tamu lainnya.'
          }
          actionLabel={state.guests.length === 0 ? 'Tambah Tamu' : 'Atur Ulang Filter'}
          onAction={
            state.guests.length === 0
              ? openAdd
              : () => {
                  setSearch('');
                  setSideFilter('Semua');
                  setTypeFilter('Semua');
                  setStatusFilter('Semua');
                }
          }
        />
      ) : (
        <section className="surface-card overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border)] text-xs font-semibold text-[var(--ink-muted)]">
                  <th className="py-3 px-4 w-12">No</th>
                  <th className="py-3 px-3">Nama</th>
                  <th className="py-3 px-3">Pihak</th>
                  <th className="py-3 px-3">Hubungan</th>
                  <th className="py-3 px-3">Undangan</th>
                  <th className="py-3 px-3 text-right">Kursi</th>
                  <th className="py-3 px-3">Pengiriman</th>
                  <th className="py-3 px-3">Kehadiran</th>
                  <th className="py-3 px-3">Keterangan</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-sm">
                {filteredGuests.map((guest, idx) => (
                  <tr
                    key={guest.id}
                    className="hover:bg-[var(--surface-subtle)] transition-colors"
                  >
                    <td className="py-3 px-4 idr-num text-xs text-[var(--ink-muted)]">{idx + 1}</td>
                    <td className="py-3 px-3 font-medium text-[var(--ink)]">{guest.nama}</td>
                    <td className="py-3 px-3 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          guest.tamuDari === 'CPW'
                            ? 'text-[var(--accent)]'
                            : 'text-[var(--ink-muted)]'
                        }
                      >
                        {formatGuestSideLabel(guest.tamuDari)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--ink-muted)]">{guest.hubungan}</td>
                    <td className="py-3 px-3 text-xs text-[var(--ink)]">{guest.jenisUndangan}</td>
                    <td className="py-3 px-3 text-right idr-num text-xs font-semibold text-[var(--ink)]">
                      {guest.jumlahTamu}
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() =>
                          void updateGuest(guest.id, {
                            status: guest.status === 'Terkirim' ? 'Belum' : 'Terkirim',
                          })
                        }
                        aria-label={`Ubah status undangan ${guest.nama}`}
                        className={`inline-flex items-center gap-1.5 text-xs font-medium hover:underline ${
                          guest.status === 'Terkirim'
                            ? 'text-[var(--status-success)]'
                            : 'text-[var(--status-warning)]'
                        }`}
                      >
                        {guest.status === 'Terkirim' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {guest.status}
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <Select
                        ariaLabel={`Kehadiran ${guest.nama}`}
                        value={guest.rsvpStatus}
                        onChange={(val) => void updateGuest(guest.id, { rsvpStatus: val })}
                        size="sm"
                        className="font-medium min-w-[116px]"
                        menuMinWidth={140}
                        options={RSVP_OPTIONS.map((r) => ({ value: r, label: r }))}
                      />
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--ink-muted)] max-w-[160px] truncate">
                      {guest.keterangan || '-'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <ActionButtons
                        itemLabel={guest.nama}
                        onEdit={() => openEdit(guest)}
                        onDelete={() => setDeleteTarget(guest)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[var(--border)]">
            {filteredGuests.map((guest) => (
              <div key={guest.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--ink)]">{guest.nama}</p>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      {formatGuestSideLabel(guest.tamuDari)} · {guest.hubungan} · {guest.jenisUndangan} ·{' '}
                      <span className="idr-num font-medium text-[var(--ink)]">
                        {guest.jumlahTamu} kursi
                      </span>
                    </p>
                  </div>
                  <ActionButtons
                    itemLabel={guest.nama}
                    onEdit={() => openEdit(guest)}
                    onDelete={() => setDeleteTarget(guest)}
                  />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      void updateGuest(guest.id, {
                        status: guest.status === 'Terkirim' ? 'Belum' : 'Terkirim',
                      })
                    }
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      guest.status === 'Terkirim'
                        ? 'text-[var(--status-success)]'
                        : 'text-[var(--status-warning)]'
                    }`}
                  >
                    {guest.status === 'Terkirim' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {guest.status}
                  </button>
                  <span className="text-[var(--ink-muted)]">Kehadiran: {guest.rsvpStatus}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Ubah Data Tamu' : 'Tambah Tamu'}
        subtitle="Kebutuhan kursi dihitung otomatis dari jumlah tamu."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <p
              role="alert"
              className="text-xs text-[var(--status-danger)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-lg px-3 py-2"
            >
              {formError}
            </p>
          )}

          <div>
            <label htmlFor="gs-nama" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Nama Tamu <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="gs-nama"
              type="text"
              required
              maxLength={160}
              value={form.nama}
              onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
              placeholder="Nama tamu atau keluarga"
              className="field-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="gs-dari"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Tamu Pihak
              </label>
              <Select
                id="gs-dari"
                ariaLabel="Tamu Pihak"
                value={form.tamuDari}
                onChange={(val) => setForm((f) => ({ ...f, tamuDari: val }))}
                className="w-full"
                options={[
                  { value: 'CPW', label: 'Pihak Wanita' },
                  { value: 'CPP', label: 'Pihak Pria' },
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="gs-hubungan"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Hubungan
              </label>
              <Select
                id="gs-hubungan"
                ariaLabel="Hubungan"
                value={form.hubungan}
                onChange={(val) => setForm((f) => ({ ...f, hubungan: val }))}
                className="w-full"
                options={relationChoices.map((rel) => ({ value: rel, label: rel }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="gs-jenis"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Jenis Undangan
              </label>
              <Select
                id="gs-jenis"
                ariaLabel="Jenis Undangan"
                value={form.jenisUndangan}
                onChange={(val) => setForm((f) => ({ ...f, jenisUndangan: val }))}
                className="w-full"
                options={[
                  { value: 'Cetak', label: 'Cetak' },
                  { value: 'Digital', label: 'Digital' },
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="gs-jumlah"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Jumlah Kursi
              </label>
              <input
                id="gs-jumlah"
                type="number"
                min={1}
                max={50}
                required
                value={form.jumlahTamu}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    jumlahTamu: Math.max(1, parseInt(e.target.value, 10) || 1),
                  }))
                }
                className="field-input idr-num"
              />
            </div>

            <div>
              <label
                htmlFor="gs-status"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Pengiriman
              </label>
              <Select
                id="gs-status"
                ariaLabel="Pengiriman"
                value={form.status}
                onChange={(val) => setForm((f) => ({ ...f, status: val }))}
                className="w-full"
                options={[
                  { value: 'Belum', label: 'Belum' },
                  { value: 'Terkirim', label: 'Terkirim' },
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="gs-rsvp"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Konfirmasi Kehadiran
              </label>
              <Select
                id="gs-rsvp"
                ariaLabel="Konfirmasi Kehadiran"
                value={form.rsvpStatus}
                onChange={(val) => setForm((f) => ({ ...f, rsvpStatus: val }))}
                className="w-full"
                options={RSVP_OPTIONS.map((r) => ({ value: r, label: r }))}
              />
            </div>

            <div>
              <label htmlFor="gs-ket" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Keterangan
              </label>
              <input
                id="gs-ket"
                type="text"
                maxLength={300}
                value={form.keterangan}
                onChange={(e) => setForm((f) => ({ ...f, keterangan: e.target.value }))}
                placeholder="Nomor meja, VIP, atau catatan"
                className="field-input"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" className="btn-primary">
              {editingId ? 'Simpan' : 'Tambah'}
            </button>
          </div>
        </form>
      </Modal>

      <OptionManagerModal
        open={manageRelOpen}
        onClose={() => setManageRelOpen(false)}
        title="Kelola Pilihan Hubungan Tamu"
        subtitle="Hapus pilihan yang tidak dipakai atau tambahkan kategori hubungan tamu baru."
        inputLabel="Tambah Hubungan Baru"
        inputPlaceholder="Misal: Teman Kuliah, Komunitas, VIP"
        items={state.guestRelations.map((rel) => ({ id: rel, label: rel }))}
        emptyMessage="Belum ada pilihan hubungan. Tambahkan pilihan baru di atas."
        onAdd={async (label) => {
          const res = await addGuestRelation(label);
          if (res.ok) {
            showToast(`Hubungan "${res.added ?? ''}" ditambahkan.`);
          }
          return res;
        }}
        onDelete={async (item) => {
          await deleteGuestRelation(item.id);
          showToast(`Hubungan "${item.label}" dihapus.`);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus tamu?"
        description={`"${deleteTarget?.nama ?? ''}" akan dihapus dari daftar tamu.`}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
