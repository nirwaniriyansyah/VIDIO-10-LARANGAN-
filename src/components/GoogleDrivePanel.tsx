import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  File as FileIcon,
  FileImage,
  FileText,
  FileVideo,
  Folder,
  FolderPlus,
  HardDrive,
  Loader2,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DriveApiError,
  type DriveAboutInfo,
  type DriveFileItem,
  FOLDER_MIME_TYPE,
  STUDIO_FOLDER_NAME,
  createDriveFolder,
  deleteDriveFile,
  downloadDriveFile,
  ensureStudioFolder,
  fetchDriveAbout,
  listDriveFiles,
  renameDriveFile,
  uploadBlobToDrive,
} from '../utils/googleDriveClient';

const READY_VIDEO_ASSETS = [
  {
    id: 'larangan',
    label: '10 Larangan QM-GP (.mp4)',
    filename: 'PT_TTRI_10_Larangan_QM_GP.mp4',
    path: '/videos/PT_TTRI_10_Larangan_QM_GP.mp4',
  },
  {
    id: 'shisa-kanko',
    label: 'Shisa Kanko QM-GP (.mp4)',
    filename: 'PT_TTRI_Shisa_Kanko_QM_GP.mp4',
    path: '/videos/PT_TTRI_Shisa_Kanko_QM_GP.mp4',
  },
] as const;

interface GoogleDrivePanelProps {
  user: User | null;
  token: string | null;
  isCheckingAuth: boolean;
  needsAuth: boolean;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onAuthExpired: (message: string) => void;
  buildProjectBackupBlob: () => { filename: string; blob: Blob };
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 100 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function FileTypeIcon({ mimeType }: { mimeType: string }) {
  if (mimeType === FOLDER_MIME_TYPE) {
    return <Folder className="h-4 w-4 text-amber-400" />;
  }
  if (mimeType.startsWith('video/')) {
    return <FileVideo className="h-4 w-4 text-teal-400" />;
  }
  if (mimeType.startsWith('image/')) {
    return <FileImage className="h-4 w-4 text-sky-400" />;
  }
  if (
    mimeType.includes('pdf') ||
    mimeType.includes('document') ||
    mimeType.includes('presentation') ||
    mimeType.includes('spreadsheet') ||
    mimeType.startsWith('text/') ||
    mimeType.includes('json')
  ) {
    return <FileText className="h-4 w-4 text-emerald-400" />;
  }
  return <FileIcon className="h-4 w-4 text-slate-400" />;
}

export function GoogleSignInButton({
  onClick,
  disabled,
  label = 'Sign in with Google',
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-11 items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-900 shadow-sm transition-colors hover:bg-slate-100 disabled:opacity-60"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="h-5 w-5 shrink-0"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      <span>{disabled ? 'Menghubungkan…' : label}</span>
    </button>
  );
}

export function GoogleDrivePanel({
  user,
  token,
  isCheckingAuth,
  needsAuth,
  isSigningIn,
  authNotice,
  onSignIn,
  onSignOut,
  onAuthExpired,
  buildProjectBackupBlob,
}: GoogleDrivePanelProps) {
  const [about, setAbout] = useState<DriveAboutInfo | null>(null);
  const [studioFolder, setStudioFolder] = useState<DriveFileItem | null>(null);
  const [scope, setScope] = useState<'studio' | 'all'>('studio');
  const [searchQuery, setSearchQuery] = useState('');
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadLabel, setUploadLabel] = useState('');
  const [uploadPercent, setUploadPercent] = useState(0);

  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isMutating, setIsMutating] = useState(false);

  const [fileToRename, setFileToRename] = useState<DriveFileItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [fileToDelete, setFileToDelete] = useState<DriveFileItem | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleApiFailure = useCallback(
    (err: unknown) => {
      if (err instanceof DriveApiError && err.status === 401) {
        onAuthExpired('Sesi akses Google Drive berakhir. Silakan masuk kembali.');
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal mengakses Google Drive.');
    },
    [onAuthExpired]
  );

  const refreshDrive = useCallback(
    async (opts?: { targetScope?: 'studio' | 'all'; targetSearch?: string }) => {
      if (!token) return;
      setIsLoading(true);
      setError(null);
      try {
        const activeScope = opts?.targetScope ?? scope;
        const activeSearch = opts?.targetSearch ?? searchQuery;

        const [aboutInfo, folder] = await Promise.all([
          fetchDriveAbout(token),
          ensureStudioFolder(token),
        ]);
        setAbout(aboutInfo);
        setStudioFolder(folder);

        const items = await listDriveFiles(token, {
          folderId: activeScope === 'studio' && !activeSearch.trim() ? folder.id : null,
          search: activeSearch,
          pageSize: 60,
        });
        setFiles(items);
      } catch (err) {
        handleApiFailure(err);
      } finally {
        setIsLoading(false);
      }
    },
    [token, scope, searchQuery, handleApiFailure]
  );

  useEffect(() => {
    if (token && !needsAuth) {
      refreshDrive();
    } else {
      setAbout(null);
      setStudioFolder(null);
      setFiles([]);
    }
  }, [token, needsAuth]); // eslint-disable-line react-hooks/exhaustive-deps

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    window.setTimeout(() => {
      setSuccessMsg((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleScopeChange = (next: 'studio' | 'all') => {
    setScope(next);
    refreshDrive({ targetScope: next });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    refreshDrive({ targetSearch: searchQuery });
  };

  const handleUploadSelectedFiles = async (fileList: FileList | null) => {
    if (!token || !fileList || fileList.length === 0) return;
    setError(null);
    setIsUploading(true);
    try {
      const folder = studioFolder ?? (await ensureStudioFolder(token));
      setStudioFolder(folder);
      const selected = Array.from(fileList);
      for (let i = 0; i < selected.length; i++) {
        const f = selected[i];
        setUploadLabel(`Mengunggah (${i + 1}/${selected.length}): ${f.name}`);
        setUploadPercent(0);
        await uploadBlobToDrive(token, {
          name: f.name,
          blob: f,
          mimeType: f.type || 'application/octet-stream',
          parentId: folder.id,
          onProgress: setUploadPercent,
        });
      }
      showSuccess(`${selected.length} file berhasil disimpan ke folder "${STUDIO_FOLDER_NAME}".`);
      await refreshDrive({ targetScope: 'studio', targetSearch: '' });
      setSearchQuery('');
      setScope('studio');
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setIsUploading(false);
      setUploadLabel('');
      setUploadPercent(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleBackupProject = async () => {
    if (!token) return;
    setError(null);
    setIsUploading(true);
    try {
      const folder = studioFolder ?? (await ensureStudioFolder(token));
      setStudioFolder(folder);
      const { filename, blob } = buildProjectBackupBlob();
      setUploadLabel(`Menyimpan cadangan proyek: ${filename}`);
      setUploadPercent(30);
      await uploadBlobToDrive(token, {
        name: filename,
        blob,
        mimeType: 'application/json',
        parentId: folder.id,
        onProgress: setUploadPercent,
      });
      showSuccess(`Cadangan proyek "${filename}" tersimpan di Google Drive.`);
      await refreshDrive({ targetScope: 'studio', targetSearch: '' });
      setSearchQuery('');
      setScope('studio');
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setIsUploading(false);
      setUploadLabel('');
      setUploadPercent(0);
    }
  };

  const handleSaveReadyVideoToDrive = async (asset: (typeof READY_VIDEO_ASSETS)[number]) => {
    if (!token) return;
    setError(null);
    setIsUploading(true);
    setUploadLabel(`Menyiapkan ${asset.filename}…`);
    setUploadPercent(5);
    try {
      const resp = await fetch(asset.path);
      if (!resp.ok) {
        throw new Error(`Video ${asset.filename} belum tersedia di server.`);
      }
      const videoBlob = await resp.blob();
      const folder = studioFolder ?? (await ensureStudioFolder(token));
      setStudioFolder(folder);
      setUploadLabel(`Mengunggah ke Google Drive: ${asset.filename}`);
      await uploadBlobToDrive(token, {
        name: asset.filename,
        blob: videoBlob,
        mimeType: 'video/mp4',
        parentId: folder.id,
        onProgress: setUploadPercent,
      });
      showSuccess(`Video "${asset.filename}" berhasil disimpan ke Google Drive.`);
      await refreshDrive({ targetScope: 'studio', targetSearch: '' });
      setSearchQuery('');
      setScope('studio');
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setIsUploading(false);
      setUploadLabel('');
      setUploadPercent(0);
    }
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newFolderName.trim()) return;
    setIsMutating(true);
    setError(null);
    try {
      const parent = scope === 'studio' ? studioFolder?.id : undefined;
      const created = await createDriveFolder(token, newFolderName.trim(), parent);
      setShowNewFolderModal(false);
      setNewFolderName('');
      showSuccess(`Folder "${created.name}" berhasil dibuat di Google Drive.`);
      await refreshDrive();
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !fileToRename || !renameValue.trim()) return;
    setIsMutating(true);
    setError(null);
    try {
      await renameDriveFile(token, fileToRename.id, renameValue.trim());
      showSuccess(`Nama file diubah menjadi "${renameValue.trim()}".`);
      setFileToRename(null);
      setRenameValue('');
      await refreshDrive();
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !fileToDelete) return;
    setIsMutating(true);
    setError(null);
    try {
      await deleteDriveFile(token, fileToDelete.id);
      const deletedName = fileToDelete.name;
      setFileToDelete(null);
      showSuccess(`"${deletedName}" telah dihapus dari Google Drive.`);
      await refreshDrive();
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setIsMutating(false);
    }
  };

  const handleDownload = async (file: DriveFileItem) => {
    if (!token) return;
    setError(null);
    try {
      await downloadDriveFile(token, file);
    } catch (err) {
      handleApiFailure(err);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-300">
          <Loader2 className="h-7 w-7 animate-spin text-teal-400" />
          <p className="text-sm">Memeriksa koneksi Google Drive…</p>
        </div>
      </div>
    );
  }

  if (needsAuth || !token) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center justify-center px-6 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-teal-500/35 bg-teal-500/10">
          <HardDrive className="h-7 w-7 text-teal-400" />
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-white">
          Penyimpanan Cloud Google Drive
        </h1>
        <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-slate-400">
          Hubungkan akun Google Anda untuk mengakses penyimpanan penuh di <strong className="text-slate-200">Google Drive</strong>. Anda dapat menyimpan video MP4 hasil render, cadangan naskah &amp; prosedur 6 Admin AI, slide presentasi, serta mengelola dan mengunduh seluruh arsip QM-GP Studio tanpa terbatas memori lokal.
        </p>

        <div className="mt-7">
          <GoogleSignInButton onClick={onSignIn} disabled={isSigningIn} />
        </div>

        {authNotice && (
          <div className="mt-5 w-full rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            {authNotice}
          </div>
        )}

        <div className="mt-10 grid w-full gap-3 border-t border-slate-800 pt-6 text-left sm:grid-cols-3">
          <div className="rounded-lg border border-slate-800 bg-[#0E151D] p-3.5">
            <Cloud className="h-4 w-4 text-teal-400" />
            <p className="mt-2 text-xs font-semibold text-white">Akses Penuh File</p>
            <p className="mt-1 text-[11px] text-slate-400">
              Unggah, lihat, buat folder, ubah nama, unduh, dan kelola file langsung.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0E151D] p-3.5">
            <FileVideo className="h-4 w-4 text-emerald-400" />
            <p className="mt-2 text-xs font-semibold text-white">Arsip Video Besar</p>
            <p className="mt-1 text-[11px] text-slate-400">
              Mendukung unggah bertahap agar video MP4 HD tersimpan stabil di Drive.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0E151D] p-3.5">
            <Archive className="h-4 w-4 text-sky-400" />
            <p className="mt-2 text-xs font-semibold text-white">Cadangan Proyek</p>
            <p className="mt-1 text-[11px] text-slate-400">
              Simpan naskah &amp; keputusan 6 Admin AI ke folder QM-GP Studio - PT TTRI.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const quotaLimit = about?.quota.limit ?? null;
  const quotaUsage = about?.quota.usage ?? 0;
  const quotaPct =
    quotaLimit && quotaLimit > 0 ? Math.min(100, (quotaUsage / quotaLimit) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-5 lg:p-7">
      {/* Hidden multi-file picker */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => handleUploadSelectedFiles(e.target.files)}
      />

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <p className="text-xs font-semibold text-teal-400">
            QM-GP Studio · Penyimpanan Cloud Google Drive
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Manajemen File &amp; Arsip Google Drive
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Terhubung sebagai{' '}
            <span className="font-medium text-slate-200">
              {about?.userEmail || user?.email || 'Akun Google'}
            </span>
            {studioFolder ? ` · Folder utama: ${studioFolder.name}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => refreshDrive()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Putuskan</span>
          </button>
        </div>
      </div>

      {/* Real Quota Card & Quick Studio Actions */}
      <section className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="rounded-xl border border-slate-800 bg-[#0E151D] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Kapasitas Google Drive</span>
            <HardDrive className="h-4 w-4 text-teal-400" />
          </div>
          {about ? (
            <>
              <div className="mt-3 text-lg font-bold text-white tabular-nums">
                {formatBytes(quotaUsage)}
                <span className="ml-1.5 text-xs font-normal text-slate-400">
                  {quotaLimit ? `/ ${formatBytes(quotaLimit)}` : '(Tanpa batas)'}
                </span>
              </div>
              {quotaLimit && (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      quotaPct > 90 ? 'bg-red-400' : quotaPct > 75 ? 'bg-amber-400' : 'bg-teal-400'
                    }`}
                    style={{ width: `${quotaPct}%` }}
                  />
                </div>
              )}
              <p className="mt-2 text-[11px] text-slate-400 tabular-nums">
                {quotaLimit
                  ? `Tersedia sekitar ${formatBytes(Math.max(0, quotaLimit - quotaUsage))} · Drive aktif ${formatBytes(about.quota.usageInDrive)}`
                  : `Digunakan di Drive: ${formatBytes(about.quota.usageInDrive)}`}
              </p>
            </>
          ) : (
            <div className="mt-3 space-y-2">
              <div className="h-5 w-36 animate-pulse rounded bg-slate-800" />
              <div className="h-2 w-full animate-pulse rounded bg-slate-800" />
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0E151D] p-4">
          <p className="text-xs font-semibold text-slate-300">Tindakan Cepat Penyimpanan</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-teal-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Unggah File ke Drive</span>
            </button>
            <button
              type="button"
              disabled={isUploading}
              onClick={handleBackupProject}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Archive className="h-3.5 w-3.5 text-sky-400" />
              <span>Cadangkan Proyek (JSON)</span>
            </button>
            <button
              type="button"
              disabled={isUploading}
              onClick={() => setShowNewFolderModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
            >
              <FolderPlus className="h-3.5 w-3.5 text-amber-400" />
              <span>Buat Folder Baru</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
            <span className="text-[11px] text-slate-400">Simpan video jadi ke Drive:</span>
            {READY_VIDEO_ASSETS.map((asset) => (
              <button
                key={asset.id}
                type="button"
                disabled={isUploading}
                onClick={() => handleSaveReadyVideoToDrive(asset)}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50 whitespace-nowrap"
              >
                <FileVideo className="h-3 w-3" />
                <span>{asset.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Progress / Alerts */}
      {isUploading && (
        <div className="space-y-2 rounded-xl border border-teal-500/35 bg-[#0E151D] p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-teal-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {uploadLabel || 'Mengunggah ke Google Drive…'}
            </span>
            <span className="font-mono text-teal-300 tabular-nums">{uploadPercent}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-teal-400 transition-[width] duration-200"
              style={{ width: `${uploadPercent}%` }}
            />
          </div>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => refreshDrive()}
            className="shrink-0 rounded border border-red-400/40 px-2.5 py-1 font-semibold hover:bg-red-500/20"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* File Browser */}
      <section className="rounded-xl border border-slate-800 bg-[#0E151D]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4">
          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B1117] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleScopeChange('studio')}
              className={`rounded-md px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                scope === 'studio' ? 'bg-teal-500/20 text-teal-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              Folder QM-GP Studio
            </button>
            <button
              type="button"
              onClick={() => handleScopeChange('all')}
              className={`rounded-md px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                scope === 'all' ? 'bg-teal-500/20 text-teal-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              Semua File Drive
            </button>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari file di Drive…"
                className="w-56 rounded-lg border border-slate-700 bg-[#0B1117] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              Cari
            </button>
          </form>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-5">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-11 animate-pulse rounded-lg bg-slate-800/70" />
            ))}
          </div>
        ) : files.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
            <Folder className="h-8 w-8 text-slate-600" />
            <p className="text-sm font-semibold text-slate-200">
              {searchQuery.trim()
                ? 'Tidak ada file yang cocok dengan pencarian'
                : scope === 'studio'
                  ? `Folder "${STUDIO_FOLDER_NAME}" masih kosong`
                  : 'Belum ada file di Google Drive'}
            </p>
            <p className="max-w-md text-xs text-slate-400">
              Unggah file dari perangkat, simpan video jadi, atau cadangkan proyek QM-GP Studio agar tersimpan aman di Google Drive.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3 font-semibold">Nama File</th>
                  <th className="px-4 py-3 font-semibold">Ukuran</th>
                  <th className="px-4 py-3 font-semibold">Diperbarui</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {files.map((file) => {
                  const isFolder = file.mimeType === FOLDER_MIME_TYPE;
                  return (
                    <tr key={file.id} className="transition-colors hover:bg-slate-800/35">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <FileTypeIcon mimeType={file.mimeType} />
                          <span className="font-medium text-slate-100">{file.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-400 tabular-nums whitespace-nowrap">
                        {isFolder ? 'Folder' : file.size ? formatBytes(Number(file.size)) : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-400 tabular-nums whitespace-nowrap">
                        {formatDate(file.modifiedTime)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {!isFolder && (
                            <button
                              type="button"
                              onClick={() => handleDownload(file)}
                              title="Unduh file"
                              aria-label={`Unduh ${file.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-700 hover:text-white"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Buka di Google Drive"
                              aria-label={`Buka ${file.name} di Google Drive`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-700 hover:text-white"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setFileToRename(file);
                              setRenameValue(file.name);
                            }}
                            title="Ubah nama"
                            aria-label={`Ubah nama ${file.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-700 hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setFileToDelete(file)}
                            title="Hapus file"
                            aria-label={`Hapus ${file.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-400 hover:bg-red-500/15 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create Folder Modal */}
      {showNewFolderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreateFolderSubmit}
            className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0E151D] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Buat Folder Baru</h3>
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Folder akan dibuat di{' '}
              {scope === 'studio' && studioFolder
                ? `dalam "${studioFolder.name}"`
                : 'direktori utama Google Drive Anda'}
              .
            </p>
            <input
              type="text"
              autoFocus
              required
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Contoh: Revisi Video K3 2026"
              className="mt-4 w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3.5 py-2 text-sm text-white focus:border-teal-400 focus:outline-none"
            />
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isMutating || !newFolderName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-teal-400 disabled:opacity-50"
              >
                {isMutating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Buat Folder</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Rename Confirmation Modal */}
      {fileToRename && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleConfirmRename}
            className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0E151D] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Konfirmasi Ubah Nama File</h3>
              <button
                type="button"
                onClick={() => setFileToRename(null)}
                className="text-slate-400 hover:text-white"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Ubah nama file <strong className="text-slate-200">"{fileToRename.name}"</strong> di Google Drive?
            </p>
            <input
              type="text"
              autoFocus
              required
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="mt-4 w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3.5 py-2 text-sm text-white focus:border-teal-400 focus:outline-none"
            />
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFileToRename(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isMutating || !renameValue.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-teal-400 disabled:opacity-50"
              >
                {isMutating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Simpan Nama Baru</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Delete Confirmation Modal */}
      {fileToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-red-500/40 bg-[#0E151D] p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
              <div>
                <h3 className="text-base font-bold text-white">Hapus dari Google Drive?</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  Apakah Anda yakin ingin menghapus permanen{' '}
                  <strong className="text-white">"{fileToDelete.name}"</strong> dari Google Drive? Tindakan ini tidak dapat dibatalkan.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFileToDelete(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-4 py-2 text-xs font-bold text-white hover:bg-red-400 disabled:opacity-50"
              >
                {isMutating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Hapus Permanen</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
