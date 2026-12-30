import { ShippingType } from '../types/logistics';

const GEMINI_KEY_STORAGE = 'rutaflex_gemini_api_key';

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

export function getSavedGeminiApiKey(): string {
  try {
    return window.localStorage.getItem(GEMINI_KEY_STORAGE)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(key: string): void {
  try {
    const clean = key.trim();
    if (clean) {
      window.localStorage.setItem(GEMINI_KEY_STORAGE, clean);
    } else {
      window.localStorage.removeItem(GEMINI_KEY_STORAGE);
    }
  } catch {
    // Ignorar si localStorage está bloqueado
  }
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

const LABEL_EXTRACTION_PROMPT = `Sos un extractor OCR preciso de etiquetas de envío de logística en Argentina (especialmente Mercado Envíos Flex, e-commerce y paquetería).

Analizá la imagen de la etiqueta y devolvé ÚNICAMENTE un objeto JSON válido con estas claves exactas:
{
  "trackingCode": "",
  "recipientName": "",
  "recipientPhone": "",
  "address": "",
  "locality": "",
  "postalCode": "",
  "shippingType": "",
  "senderName": "",
  "notes": ""
}

REGLAS ESTRICTAS:
1. Extraé SOLO datos que estén claramente impresos y legibles en la etiqueta. NUNCA inventes, supongas ni rellenes con datos de ejemplo. Si un campo no aparece, devolvé "".
2. "trackingCode": número de envío / tracking / guía (por ejemplo en Mercado Envíos Flex suele ser un número de 11 dígitos como "43219876543" junto a "Envío:", "Venta:" o debajo del código de barras).
3. "recipientName": nombre y apellido de quien RECIBE (destinatario), NO el remitente ni la tienda.
4. "recipientPhone": teléfono del destinatario solo si está impreso en la etiqueta.
5. "address": dirección de entrega completa (calle, número/altura, piso y depto si figuran).
6. "locality": barrio, localidad, partido o ciudad de entrega (ej: "Palermo, CABA" o "Vicente López").
7. "postalCode": código postal de entrega (ej: "C1414", "1414", "B1638").
8. "shippingType": devolvé "Flex" si la etiqueta menciona Flex / Mercado Envíos Flex / Llega hoy; "E-commerce" si es otra tienda/correo e-commerce; "Particular" si es particular; si no se distingue, "".
9. "senderName": nombre del remitente / vendedor / tienda si aparece impreso.
10. "notes": referencias útiles impresas en la etiqueta (entre calles, timbre, portería, horario, comentarios del comprador).`;

function sanitizeShippingType(val: unknown): ShippingType | '' {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'flex') return 'Flex';
  if (s === 'e-commerce' || s === 'ecommerce') return 'E-commerce';
  if (s === 'particular') return 'Particular';
  return '';
}

function cleanField(val: unknown): string {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (s.toLowerCase() === 'null' || s.toLowerCase() === 'n/a' || s === '—') {
    return '';
  }
  return s;
}

const MODELS_TO_TRY = ['gemini-2.5-flash', 'gemini-2.0-flash'];

export async function extractShippingLabelWithGemini(
  imageBase64: string,
  mimeType: string,
  apiKey: string
): Promise<ExtractedLabelData> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error(
      'Configurá primero tu API Key gratuita de Google Gemini para leer etiquetas con IA.'
    );
  }

  let lastErrorMessage = 'No se pudo conectar con Gemini.';

  for (const model of MODELS_TO_TRY) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cleanKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: imageBase64,
                  },
                },
                { text: LABEL_EXTRACTION_PROMPT },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
          },
        }),
      });
    } catch {
      throw new Error(
        'Sin conexión a internet para consultar Gemini. Verificá tu señal e intentá de nuevo.'
      );
    }

    if (!response.ok) {
      let detail = '';
      try {
        const errJson = (await response.json()) as {
          error?: { message?: string };
        };
        detail = errJson.error?.message ?? '';
      } catch {
        // Ignorar cuerpo no JSON
      }

      if (response.status === 400 || response.status === 401 || response.status === 403) {
        throw new Error(
          'La API Key de Gemini es inválida o no tiene permisos. Revisala en aistudio.google.com/apikey.'
        );
      }
      if (response.status === 429) {
        throw new Error(
          'Se alcanzó el límite temporal de consultas gratuitas de Gemini. Esperá unos segundos e intentá de nuevo.'
        );
      }
      if (response.status === 404 || response.status === 503) {
        lastErrorMessage = detail || `Modelo ${model} no disponible (${response.status})`;
        continue;
      }
      throw new Error(detail || `Error de Gemini (HTTP ${response.status}).`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = payload.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!rawText) {
      throw new Error(
        'No se pudo leer texto legible en la etiqueta. Acercá la cámara y sacá una foto con buena luz.'
      );
    }

    const cleanedJson = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(cleanedJson) as Record<string, unknown>;
    } catch {
      throw new Error('La respuesta de IA no tuvo formato válido. Intentá sacar la foto de nuevo.');
    }

    return {
      trackingCode: cleanField(parsed.trackingCode).toUpperCase(),
      recipientName: cleanField(parsed.recipientName),
      recipientPhone: cleanField(parsed.recipientPhone),
      address: cleanField(parsed.address),
      locality: cleanField(parsed.locality),
      postalCode: cleanField(parsed.postalCode).toUpperCase(),
      shippingType: sanitizeShippingType(parsed.shippingType),
      senderName: cleanField(parsed.senderName),
      notes: cleanField(parsed.notes),
    };
  }

  throw new Error(lastErrorMessage);
}
