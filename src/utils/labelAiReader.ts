import { ShippingType } from '../types/logistics';

export interface ExtractedLabelData {
  trackingCode: string;
  recipientName: string;
  recipientPhone: string;
  address: string;
  locality: string;
  postalCode: string;
  shippingType: ShippingType | '';
  senderName: string;
  notes: string;
}

export function imageFileToBase64Jpeg(
  file: File,
  maxDimension = 1400,
  quality = 0.86
): Promise<{ base64: string; mimeType: 'image/jpeg' }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la foto seleccionada.'));
    };
    img.onload = () => {
      try {
        let { width, height } = img;
        const scale = Math.min(1, maxDimension / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('El navegador no pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] ?? '';
        resolve({ base64, mimeType: 'image/jpeg' });
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.src = objectUrl;
  });
}

export function videoFrameToBase64Jpeg(
  video: HTMLVideoElement,
  maxDimension = 1400,
  quality = 0.88
): { base64: string; mimeType: 'image/jpeg' } | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const scale = Math.min(1, maxDimension / Math.max(vw, vh));
  const width = Math.max(1, Math.round(vw * scale));
  const height = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = dataUrl.split(',')[1] ?? '';
  if (!base64) return null;
  return { base64, mimeType: 'image/jpeg' };
}

/**
 * Envía la foto comprimida de la etiqueta al backend privado (/api/read-label),
 * donde vive GEMINI_API_KEY de forma segura para todos los choferes.
 */
export async function extractShippingLabelWithServer(
  imageBase64: string,
  mimeType: string
): Promise<ExtractedLabelData> {
  let response: Response;
  try {
    response = await fetch('/api/read-label', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, mimeType }),
    });
  } catch {
    throw new Error(
      'Sin conexión con el servidor para leer la etiqueta. Verificá tu señal e intentá de nuevo.'
    );
  }

  let payload: { ok?: boolean; data?: ExtractedLabelData; error?: string } | null =
    null;
  try {
    payload = (await response.json()) as {
      ok?: boolean;
      data?: ExtractedLabelData;
      error?: string;
    };
  } catch {
    // Respuesta no JSON (por ejemplo 404 en hosting estático sin backend)
  }

  if (response.status === 404) {
    throw new Error(
      'Esta URL no tiene backend activo. Abrí la app desde tu enlace de Vercel para leer etiquetas con IA sin configurar claves.'
    );
  }

  if (!response.ok || !payload?.ok || !payload.data) {
    throw new Error(
      payload?.error || `No se pudo leer la etiqueta (HTTP ${response.status}).`
    );
  }

  return payload.data;
}
