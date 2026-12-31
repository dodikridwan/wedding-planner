import React from 'react';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { RESTORE_CONFIRMATION_PHRASE } from '../utils/workspaceMode';

interface RestoreDefaultDialogProps {
  open: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const RestoreDefaultDialog: React.FC<RestoreDefaultDialogProps> = ({
  open,
  onConfirm,
  onCancel,
}) => {
  return (
    <ConfirmDialog
      open={open}
      title="Reset data ke awal?"
      description="Seluruh data Anda (profil, anggaran, seserahan, tamu, berkas KUA, vendor, mahar, tugas, dan jadwal persiapan) akan dihapus permanen. Tindakan ini tidak dapat dibatalkan."
      confirmLabel="Hapus Data & Mulai Ulang"
      cancelLabel="Batal"
      destructive
      requiredConfirmText={RESTORE_CONFIRMATION_PHRASE}
      onConfirm={() => void onConfirm()}
      onCancel={onCancel}
    />
  );
};
