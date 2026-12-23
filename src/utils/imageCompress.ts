const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB safety limit before resizing
const MAX_DIMENSION = 320;
const TARGET_MAX_DATA_URL_LEN = 120000; // Matches <= ~90 KB binary, well under 160 KB rule cap

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gambar tidak valid atau rusak.'));
    img.src = src;
  });
}

export async function compressLogoImage(file: File): Promise<string> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Format gambar harus JPG, PNG, atau WebP.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Ukuran file terlalu besar (maksimal 10 MB).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const naturalW = img.naturalWidth || 1;
  const naturalH = img.naturalHeight || 1;

  // Attempt decreasing dimensions & JPEG quality until comfortably below limit
  const scales = [MAX_DIMENSION, 256, 200, 160];
  const qualities = [0.86, 0.76, 0.64, 0.52];

  for (const maxDim of scales) {
    const ratio = Math.min(1, maxDim / Math.max(naturalW, naturalH));
    const width = Math.max(32, Math.round(naturalW * ratio));
    const height = Math.max(32, Math.round(naturalH * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.');
    }

    // Fill white background so transparent PNG logos look crisp on receipts and PDFs
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualities) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      if (candidate.length <= TARGET_MAX_DATA_URL_LEN) {
        return candidate;
      }
    }
  }

  throw new Error('Gambar logo gagal dikompres ke ukuran yang aman. Coba gambar lain.');
}
