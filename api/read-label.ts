interface MinimalRequest {
  method?: string;
  body?: unknown;
}

interface MinimalResponse {
  setHeader(name: string, value: string): void;
  status(code: number): MinimalResponse;
  json(body: unknown): void;
  end(): void;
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

const MODELS_TO_TRY = ['gemini-2.5-flash', 'gemini-2.0-flash'];

function getEnvVar(name: string): string {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return proc?.env?.[name]?.trim() ?? '';
}

function cleanField(val: unknown): string {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (s.toLowerCase() === 'null' || s.toLowerCase() === 'n/a' || s === '—') {
    return '';
  }
  return s;
}

function sanitizeShippingType(val: unknown): 'Flex' | 'E-commerce' | 'Particular' | '' {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'flex') return 'Flex';
  if (s === 'e-commerce' || s === 'ecommerce') return 'E-commerce';
  if (s === 'particular') return 'Particular';
  return '';
}

export default async function handler(req: MinimalRequest, res: MinimalResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const apiKey = getEnvVar('GEMINI_API_KEY');

  if (req.method === 'GET') {
    res.status(200).json({ ok: true, configured: Boolean(apiKey) });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Método no permitido.' });
    return;
  }

  if (!apiKey) {
    res.status(503).json({
      ok: false,
      error:
        'El servidor todavía no tiene configurada la variable GEMINI_API_KEY en Vercel.',
    });
    return;
  }

  let parsedBody: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      parsedBody = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ ok: false, error: 'Cuerpo JSON inválido.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    parsedBody = req.body as Record<string, unknown>;
  }

  const imageBase64 = cleanField(parsedBody.imageBase64);
  const mimeType = cleanField(parsedBody.mimeType) || 'image/jpeg';

  if (!imageBase64) {
    res.status(400).json({ ok: false, error: 'Falta la imagen en base64.' });
    return;
  }

  let lastError = 'No se pudo procesar la etiqueta con Gemini.';

  for (const model of MODELS_TO_TRY) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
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
      res.status(502).json({
        ok: false,
        error: 'Error de red al comunicarse con Gemini.',
      });
      return;
    }

    if (!response.ok) {
      let detail = '';
      try {
        const errJson = (await response.json()) as {
          error?: { message?: string };
        };
        detail = errJson.error?.message ?? '';
      } catch {
        // Ignorar
      }

      if (response.status === 400 || response.status === 401 || response.status === 403) {
        res.status(502).json({
          ok: false,
          error:
            'La GEMINI_API_KEY configurada en Vercel es inválida o no tiene permisos.',
        });
        return;
      }
      if (response.status === 429) {
        res.status(429).json({
          ok: false,
          error:
            'Límite temporal de lecturas IA alcanzado. Esperá unos segundos e intentá de nuevo.',
        });
        return;
      }
      if (response.status === 404 || response.status === 503) {
        lastError = detail || `Modelo ${model} no disponible (${response.status})`;
        continue;
      }

      res.status(502).json({
        ok: false,
        error: detail || `Error de Gemini (HTTP ${response.status}).`,
      });
      return;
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
      res.status(422).json({
        ok: false,
        error:
          'No se detectó texto legible en la foto. Acercá más la etiqueta con buena luz.',
      });
      return;
    }

    const cleanedJson = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    try {
      const parsed = JSON.parse(cleanedJson) as Record<string, unknown>;
      res.status(200).json({
        ok: true,
        data: {
          trackingCode: cleanField(parsed.trackingCode).toUpperCase(),
          recipientName: cleanField(parsed.recipientName),
          recipientPhone: cleanField(parsed.recipientPhone),
          address: cleanField(parsed.address),
          locality: cleanField(parsed.locality),
          postalCode: cleanField(parsed.postalCode).toUpperCase(),
          shippingType: sanitizeShippingType(parsed.shippingType),
          senderName: cleanField(parsed.senderName),
          notes: cleanField(parsed.notes),
        },
      });
      return;
    } catch {
      res.status(502).json({
        ok: false,
        error: 'La IA devolvió un formato inesperado. Intentá sacar la foto de nuevo.',
      });
      return;
    }
  }

  res.status(503).json({ ok: false, error: lastError });
}
