import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';

const UPLOAD_FILENAME_REGEX = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png|webp|mp4|webm)$/;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_VIDEO_BYTES = 40 * 1024 * 1024; // 40 MB
const MAX_UPLOADS_PER_WINDOW = 40;
const UPLOAD_WINDOW_MS = 10 * 60 * 1000;

const uploadHits = new Map<string, number[]>();

function checkUploadRateLimit(key: string): boolean {
  const now = Date.now();
  const hits = (uploadHits.get(key) || []).filter((t) => now - t < UPLOAD_WINDOW_MS);
  if (hits.length >= MAX_UPLOADS_PER_WINDOW) return false;
  hits.push(now);
  uploadHits.set(key, hits);
  return true;
}

function detectImageExtension(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WEBP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function detectVideoExtension(buf: Buffer): 'mp4' | 'webm' | null {
  if (buf.length < 16) return null;
  // MP4 / MOV ISO BMFF: bytes 4..8 == 'ftyp'
  if (buf.toString('ascii', 4, 8) === 'ftyp') return 'mp4';
  // WebM / Matroska EBML header: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'webm';
  return null;
}

const MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

export function registerUploadRoutes(
  app: Express,
  rootDir: string,
  helpers: {
    verifySameOrigin: (req: Request) => boolean;
  },
) {
  const uploadDir = path.resolve(rootDir, 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });

  // Upload product photo or movie poster (base64 dataUrl in JSON)
  app.post(
    '/api/uploads/image',
    express.json({ limit: '6mb' }),
    (req: Request, res: Response) => {
      if (!helpers.verifySameOrigin(req)) {
        res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
        return;
      }
      const clientKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').split(',')[0].trim();
      if (!checkUploadRateLimit(clientKey)) {
        res.status(429).json({ ok: false, error: 'Juda ko‘p fayl yuklandi. Birozdan keyin urinib ko‘ring.' });
        return;
      }
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
      const match = dataUrl.match(/^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/);
      if (!match) {
        res.status(400).json({ ok: false, error: 'Faqat JPG, PNG yoki WEBP rasm yuklash mumkin.' });
        return;
      }
      const buf = Buffer.from(match[1].replace(/\s+/g, ''), 'base64');
      if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) {
        res.status(413).json({ ok: false, error: 'Rasm hajmi 4 MB dan oshmasligi kerak.' });
        return;
      }
      const ext = detectImageExtension(buf);
      if (!ext) {
        res.status(400).json({ ok: false, error: 'Rasm fayli buzilgan yoki qo‘llab-quvvatlanmaydi.' });
        return;
      }
      const filename = `${crypto.randomUUID()}.${ext}`;
      const resolved = path.resolve(uploadDir, filename);
      if (!resolved.startsWith(uploadDir + path.sep)) {
        res.status(400).json({ ok: false, error: 'Noto‘g‘ri fayl nomi.' });
        return;
      }
      fs.writeFileSync(resolved, buf);
      res.json({ ok: true, url: `/api/uploads/${filename}`, bytes: buf.length });
    },
  );

  // Upload movie / trailer video (raw binary body, max 40 MB)
  app.post(
    '/api/uploads/video',
    express.raw({ type: ['video/mp4', 'video/webm', 'application/octet-stream'], limit: '40mb' }),
    (req: Request, res: Response) => {
      if (!helpers.verifySameOrigin(req)) {
        res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
        return;
      }
      const clientKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').split(',')[0].trim();
      if (!checkUploadRateLimit(clientKey)) {
        res.status(429).json({ ok: false, error: 'Juda ko‘p fayl yuklandi. Birozdan keyin urinib ko‘ring.' });
        return;
      }
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length === 0) {
        res.status(400).json({ ok: false, error: 'Video fayl bo‘sh yoki noto‘g‘ri yuborildi.' });
        return;
      }
      if (buf.length > MAX_VIDEO_BYTES) {
        res.status(413).json({ ok: false, error: 'Video hajmi 40 MB dan oshmasligi kerak.' });
        return;
      }
      const ext = detectVideoExtension(buf);
      if (!ext) {
        res.status(400).json({ ok: false, error: 'Faqat MP4 yoki WebM video fayl qabul qilinadi.' });
        return;
      }
      const filename = `${crypto.randomUUID()}.${ext}`;
      const resolved = path.resolve(uploadDir, filename);
      if (!resolved.startsWith(uploadDir + path.sep)) {
        res.status(400).json({ ok: false, error: 'Noto‘g‘ri fayl nomi.' });
        return;
      }
      fs.writeFileSync(resolved, buf);
      res.json({ ok: true, url: `/api/uploads/${filename}`, bytes: buf.length });
    },
  );

  // Serve validated uploaded images & videos with strict headers and Range support
  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!UPLOAD_FILENAME_REGEX.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolved = path.resolve(uploadDir, filename);
    if (!resolved.startsWith(uploadDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    const ext = filename.split('.').pop() || 'jpg';
    const mime = MIME_MAP[ext] || 'application/octet-stream';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Type', mime);
    res.sendFile(resolved);
  });
}
