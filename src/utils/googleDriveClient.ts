export const STUDIO_FOLDER_NAME = 'QM-GP Studio - PT TTRI';
export const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

export class DriveApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
  }
}

export interface DriveStorageQuota {
  limit: number | null;
  usage: number;
  usageInDrive: number;
  usageInDriveTrash: number;
}

export interface DriveAboutInfo {
  quota: DriveStorageQuota;
  userEmail: string;
  userDisplayName: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  parents?: string[];
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: string } };
    if (data?.error?.message) return data.error.message;
  } catch {
    // Ignore non-JSON body
  }
  return `Permintaan ke Google Drive gagal (HTTP ${res.status}).`;
}

async function driveFetch(
  url: string,
  token: string,
  init?: RequestInit
): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    const msg = await parseErrorMessage(res);
    throw new DriveApiError(msg, res.status);
  }
  return res;
}

export async function fetchDriveAbout(token: string): Promise<DriveAboutInfo> {
  const res = await driveFetch(
    'https://www.googleapis.com/drive/v3/about?fields=storageQuota,user(displayName,emailAddress)',
    token
  );
  const data = (await res.json()) as {
    storageQuota?: {
      limit?: string;
      usage?: string;
      usageInDrive?: string;
      usageInDriveTrash?: string;
    };
    user?: {
      displayName?: string;
      emailAddress?: string;
    };
  };
  const q = data.storageQuota ?? {};
  return {
    quota: {
      limit: q.limit !== undefined && Number(q.limit) > 0 ? Number(q.limit) : null,
      usage: Number(q.usage ?? 0),
      usageInDrive: Number(q.usageInDrive ?? 0),
      usageInDriveTrash: Number(q.usageInDriveTrash ?? 0),
    },
    userEmail: data.user?.emailAddress ?? '',
    userDisplayName: data.user?.displayName ?? '',
  };
}

export async function ensureStudioFolder(token: string): Promise<DriveFileItem> {
  const escaped = STUDIO_FOLDER_NAME.replace(/'/g, "\\'");
  const query = `name = '${escaped}' and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`;
  const listRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,mimeType,modifiedTime,webViewLink)&pageSize=5`,
    token
  );
  const listData = (await listRes.json()) as { files?: DriveFileItem[] };
  if (listData.files && listData.files.length > 0) {
    return listData.files[0];
  }

  return createDriveFolder(token, STUDIO_FOLDER_NAME);
}

export async function createDriveFolder(
  token: string,
  name: string,
  parentId?: string
): Promise<DriveFileItem> {
  const metadata: Record<string, unknown> = {
    name: name.trim(),
    mimeType: FOLDER_MIME_TYPE,
  };
  if (parentId) metadata.parents = [parentId];

  const res = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,modifiedTime,webViewLink',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function listDriveFiles(
  token: string,
  options?: { folderId?: string | null; search?: string; pageSize?: number }
): Promise<DriveFileItem[]> {
  const clauses: string[] = ['trashed = false'];
  if (options?.folderId) {
    clauses.push(`'${options.folderId.replace(/'/g, "\\'")}' in parents`);
  }
  if (options?.search && options.search.trim()) {
    const escaped = options.search.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    clauses.push(`name contains '${escaped}'`);
  }

  const q = clauses.join(' and ');
  const pageSize = Math.min(100, Math.max(10, options?.pageSize ?? 50));
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&orderBy=folder,modifiedTime desc&pageSize=${pageSize}&fields=files(id,name,mimeType,size,modifiedTime,webViewLink,parents)`;

  const res = await driveFetch(url, token);
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function uploadBlobToDrive(
  token: string,
  options: {
    name: string;
    blob: Blob;
    mimeType?: string;
    parentId?: string;
    onProgress?: (percent: number) => void;
  }
): Promise<DriveFileItem> {
  const mimeType = options.mimeType || options.blob.type || 'application/octet-stream';
  const metadata: Record<string, unknown> = {
    name: options.name,
    mimeType,
  };
  if (options.parentId) metadata.parents = [options.parentId];

  // For larger files (> 4 MB), use resumable upload so videos upload reliably
  if (options.blob.size > 4 * 1024 * 1024) {
    const initRes = await driveFetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,modifiedTime,webViewLink',
      token,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': mimeType,
          'X-Upload-Content-Length': String(options.blob.size),
        },
        body: JSON.stringify(metadata),
      }
    );
    const uploadUrl = initRes.headers.get('Location');
    if (!uploadUrl) {
      throw new DriveApiError('Sesi unggah Google Drive tidak dapat dibuat.', 500);
    }

    return new Promise<DriveFileItem>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl);
      xhr.setRequestHeader('Content-Type', mimeType);
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && options.onProgress) {
          options.onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            options.onProgress?.(100);
            resolve(JSON.parse(xhr.responseText) as DriveFileItem);
          } catch {
            reject(new DriveApiError('Respons Google Drive tidak valid.', 500));
          }
        } else {
          reject(new DriveApiError(`Gagal mengunggah file (HTTP ${xhr.status}).`, xhr.status));
        }
      };
      xhr.onerror = () => {
        reject(new DriveApiError('Koneksi unggah ke Google Drive terputus.', 0));
      };
      xhr.send(options.blob);
    });
  }

  // Standard multipart upload for small/medium files
  const boundary = `qmgp_${Date.now().toString(36)}`;
  const delimiter = `--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;
  const metaPart =
    `${delimiter}Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `${delimiter}Content-Type: ${mimeType}\r\n\r\n`;

  const multipartBlob = new Blob([metaPart, options.blob, closeDelimiter], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink',
    token,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBlob,
    }
  );
  options.onProgress?.(100);
  return (await res.json()) as DriveFileItem;
}

export async function renameDriveFile(
  token: string,
  fileId: string,
  newName: string
): Promise<DriveFileItem> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    token,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim() }),
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function deleteDriveFile(token: string, fileId: string): Promise<void> {
  await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    token,
    { method: 'DELETE' }
  );
}

export async function downloadDriveFile(
  token: string,
  file: DriveFileItem
): Promise<void> {
  let url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`;
  let downloadName = file.name;

  if (file.mimeType === 'application/vnd.google-apps.document') {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      file.id
    )}/export?mimeType=application/vnd.openxmlformats-officedocument.wordprocessingml.document`;
    if (!downloadName.endsWith('.docx')) downloadName += '.docx';
  } else if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      file.id
    )}/export?mimeType=application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`;
    if (!downloadName.endsWith('.xlsx')) downloadName += '.xlsx';
  } else if (file.mimeType === 'application/vnd.google-apps.presentation') {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      file.id
    )}/export?mimeType=application/vnd.openxmlformats-officedocument.presentationml.presentation`;
    if (!downloadName.endsWith('.pptx')) downloadName += '.pptx';
  }

  const res = await driveFetch(url, token);
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = downloadName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
