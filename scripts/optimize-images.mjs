import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const PUBLIC_DIR = path.resolve('public');
const ORIGINALS_DIR = path.resolve('assets-originals');

const TARGET_IMAGES = [
  'app-bg.jpg',
  'bg-wave.png',
  'fl.jpg',
  'in.jpg',
  'invoice-bg.png',
  'qr-code.jpeg',
  'new-sec/1.jpg',
  'new-sec/2.jpg',
  'new-sec/3.jpg',
  'new-sec/4.jpg',
];

const RESPONSIVE_WIDTHS = [480, 768, 1280, 1920];

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function formatKB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function optimizeImage(relPath) {
  const publicFile = path.join(PUBLIC_DIR, relPath);
  const originalBackup = path.join(ORIGINALS_DIR, relPath);

  ensureDir(path.dirname(originalBackup));

  // Preserve original untouched file on first run
  if (!fs.existsSync(originalBackup)) {
    if (!fs.existsSync(publicFile)) {
      console.warn(`Skipping missing file: ${relPath}`);
      return null;
    }
    fs.copyFileSync(publicFile, originalBackup);
  }

  const origStat = fs.statSync(originalBackup);
  const metadata = await sharp(originalBackup).metadata();
  const origWidth = metadata.width || 1920;
  const ext = path.extname(relPath).toLowerCase();
  const baseNoExt = relPath.slice(0, -ext.length);

  // 1. Write optimized fallback in original format (never upscale)
  const fallbackMaxW = relPath === 'qr-code.jpeg' ? 600 : Math.min(origWidth, 1920);
  const pipeline = sharp(originalBackup)
    .rotate()
    .resize({ width: fallbackMaxW, withoutEnlargement: true });

  if (ext === '.png') {
    await pipeline
      .png({ compressionLevel: 9, palette: !metadata.hasAlpha, quality: 85, effort: 8 })
      .toFile(publicFile);
  } else {
    await pipeline
      .jpeg({ quality: 82, progressive: true, mozjpeg: true })
      .toFile(publicFile);
  }

  // 2. Generate base WebP & AVIF (for CSS image-set and fallback <source>)
  const webpBase = path.join(PUBLIC_DIR, `${baseNoExt}.webp`);
  const avifBase = path.join(PUBLIC_DIR, `${baseNoExt}.avif`);

  await sharp(originalBackup)
    .rotate()
    .resize({ width: fallbackMaxW, withoutEnlargement: true })
    .webp({ quality: 82, effort: 5 })
    .toFile(webpBase);

  await sharp(originalBackup)
    .rotate()
    .resize({ width: fallbackMaxW, withoutEnlargement: true })
    .avif({ quality: 62, effort: 4 })
    .toFile(avifBase);

  // 3. Generate responsive width variants for <picture> srcset
  const variants = [];
  for (const w of RESPONSIVE_WIDTHS) {
    if (w >= origWidth && w !== RESPONSIVE_WIDTHS[0]) continue;
    const targetW = Math.min(w, origWidth);
    const webpVar = path.join(PUBLIC_DIR, `${baseNoExt}-${w}w.webp`);
    const avifVar = path.join(PUBLIC_DIR, `${baseNoExt}-${w}w.avif`);

    await sharp(originalBackup)
      .rotate()
      .resize({ width: targetW, withoutEnlargement: true })
      .webp({ quality: 80, effort: 5 })
      .toFile(webpVar);

    await sharp(originalBackup)
      .rotate()
      .resize({ width: targetW, withoutEnlargement: true })
      .avif({ quality: 60, effort: 4 })
      .toFile(avifVar);

    variants.push(w);
  }

  const optFallbackSize = fs.statSync(publicFile).size;
  const optWebpSize = fs.statSync(webpBase).size;
  const optAvifSize = fs.statSync(avifBase).size;

  return {
    file: relPath,
    dimensions: `${origWidth}x${metadata.height}`,
    originalBytes: origStat.size,
    fallbackBytes: optFallbackSize,
    webpBytes: optWebpSize,
    avifBytes: optAvifSize,
    variants,
  };
}

async function main() {
  console.log('Optimizing raster images with Sharp...\n');
  const results = [];
  for (const relPath of TARGET_IMAGES) {
    const res = await optimizeImage(relPath);
    if (res) results.push(res);
  }

  let totalOrig = 0;
  let totalFallback = 0;
  let totalWebp = 0;
  let totalAvif = 0;

  console.log('File | Dimensions | Original | Optimized Fallback | WebP | AVIF');
  console.log('--- | --- | --- | --- | --- | ---');
  for (const r of results) {
    totalOrig += r.originalBytes;
    totalFallback += r.fallbackBytes;
    totalWebp += r.webpBytes;
    totalAvif += r.avifBytes;
    console.log(
      `${r.file} | ${r.dimensions} | ${formatKB(r.originalBytes)} | ${formatKB(r.fallbackBytes)} | ${formatKB(r.webpBytes)} | ${formatKB(r.avifBytes)}`
    );
  }

  console.log('\nSummary:');
  console.log(`Total Original Size:  ${(totalOrig / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Total Fallback Size:  ${(totalFallback / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Total WebP Size:      ${(totalWebp / 1024 / 1024).toFixed(2)} MB (${(((totalOrig - totalWebp) / totalOrig) * 100).toFixed(1)}% saved)`);
  console.log(`Total AVIF Size:      ${(totalAvif / 1024 / 1024).toFixed(2)} MB (${(((totalOrig - totalAvif) / totalOrig) * 100).toFixed(1)}% saved)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
