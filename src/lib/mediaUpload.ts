const MAX_IMAGE_DIM = 1080;
const MAX_UPLOAD_VIDEO_BYTES = 40 * 1024 * 1024; // 40 MB

async function fileToCompressedDataUrl(file: File): Promise<string> {
  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
    throw new Error('Faqat JPG, PNG yoki WEBP rasm tanlang.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Rasmni o‘qishda xatolik.'));
      el.src = objectUrl;
    });
    const ratio = Math.min(1, MAX_IMAGE_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * ratio));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Rasmni tayyorlab bo‘lmadi.');
    ctx.fillStyle = '#0B1220';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadProductImage(file: File): Promise<string> {
  const dataUrl = await fileToCompressedDataUrl(file);
  const res = await fetch('/api/uploads/image', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'BotUsta',
    },
    body: JSON.stringify({ dataUrl, filename: file.name }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; error?: string };
  if (!res.ok || !data.ok || !data.url) {
    throw new Error(data.error || 'Rasmni yuklab bo‘lmadi.');
  }
  return data.url;
}

export function uploadMovieVideo(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const isMp4 = file.type === 'video/mp4' || ext === 'mp4';
    const isWebm = file.type === 'video/webm' || ext === 'webm';
    if (!isMp4 && !isWebm) {
      reject(new Error('Faqat MP4 yoki WebM formatdagi video yuklash mumkin.'));
      return;
    }
    if (file.size <= 0 || file.size > MAX_UPLOAD_VIDEO_BYTES) {
      reject(new Error('Video hajmi 40 MB dan oshmasligi kerak. Katta kinolar uchun Telegram kanal yoki havola joylang!'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads/video');
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', isWebm ? 'video/webm' : 'video/mp4');
    xhr.setRequestHeader('X-Requested-With', 'BotUsta');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}') as { ok?: boolean; url?: string; error?: string };
        if (xhr.status >= 200 && xhr.status < 300 && data.ok && data.url) {
          onProgress?.(100);
          resolve(data.url);
        } else {
          reject(new Error(data.error || 'Videoni yuklab bo‘lmadi.'));
        }
      } catch {
        reject(new Error('Server javobini o‘qib bo‘lmadi.'));
      }
    };
    xhr.onerror = () => reject(new Error('Tarmoq xatoligi — videoni yuklab bo‘lmadi.'));
    xhr.send(file);
  });
}

export function isSafeVideoUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const t = url.trim();
  if (/^[A-Za-z0-9_-]{20,1000}$/.test(t)) return true; // Telegram Bot API file_id
  if (/^\/api\/uploads\/[a-f0-9-]{36}\.(mp4|webm)$/.test(t)) return true;
  try {
    const parsed = new URL(t);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isDirectVideoFileUrl(url?: string): boolean {
  if (!isSafeVideoUrl(url)) return false;
  const t = url!.trim();
  if (/^\/api\/uploads\/[a-f0-9-]{36}\.(mp4|webm)$/.test(t)) return true;
  try {
    const parsed = new URL(t);
    return /\.(mp4|webm|m3u8)$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function getYouTubeEmbedUrl(url?: string): string | null {
  if (!url || !isSafeVideoUrl(url)) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let id = '';
    if (host === 'youtu.be') {
      id = parsed.pathname.slice(1).split('/')[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname.startsWith('/embed/')) {
        id = parsed.pathname.split('/')[2] || '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        id = parsed.pathname.split('/')[2] || '';
      } else {
        id = parsed.searchParams.get('v') || '';
      }
    }
    if (/^[A-Za-z0-9_-]{11}$/.test(id)) {
      return `https://www.youtube-nocookie.com/embed/${id}`;
    }
  } catch {
    return null;
  }
  return null;
}
