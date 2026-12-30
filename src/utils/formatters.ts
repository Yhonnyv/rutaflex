import { ShipmentStatus, ShippingType } from '../types/logistics';

export function formatARS(amount: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatTimeOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function buildGoogleMapsUrl(address: string, locality: string, postalCode?: string): string {
  const query = [address, locality, postalCode, 'Buenos Aires, Argentina']
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export interface StatusStyleToken {
  bg: string;
  text: string;
  border: string;
  label: string;
}

export const STATUS_STYLES: Record<ShipmentStatus, StatusStyleToken> = {
  'Sin asignar': {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-200',
    label: 'Sin asignar',
  },
  Colectado: {
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-200',
    label: 'Colectado (Depósito)',
  },
  Asignado: {
    bg: 'bg-blue-50',
    text: 'text-blue-800',
    border: 'border-blue-200',
    label: 'Asignado',
  },
  'En camino': {
    bg: 'bg-indigo-50',
    text: 'text-indigo-800',
    border: 'border-indigo-200',
    label: 'En camino',
  },
  Entregado: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    label: 'Entregado',
  },
  'Visitado / Ausente': {
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    label: 'Visitado / Ausente',
  },
  Reprogramado: {
    bg: 'bg-violet-50',
    text: 'text-violet-800',
    border: 'border-violet-200',
    label: 'Reprogramado',
  },
  Cancelado: {
    bg: 'bg-rose-50',
    text: 'text-rose-800',
    border: 'border-rose-200',
    label: 'Cancelado',
  },
};

export const SHIPPING_TYPE_STYLES: Record<ShippingType, string> = {
  Flex: 'text-amber-800 bg-amber-50 border-amber-200',
  'E-commerce': 'text-indigo-800 bg-indigo-50 border-indigo-200',
  Particular: 'text-slate-700 bg-slate-100 border-slate-200',
};

export function isProblemStatus(status: ShipmentStatus): boolean {
  return (
    status === 'Visitado / Ausente' ||
    status === 'Reprogramado' ||
    status === 'Cancelado'
  );
}

export function isPendingStatus(status: ShipmentStatus): boolean {
  return status === 'Asignado' || status === 'En camino';
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function compressImageFile(file: File, maxDimension = 820, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no soportado.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Extrae un código limpio de QR o código de barras.
 * Soporta QR planos, URLs con parámetro y etiquetas MercadoLibre Flex en formato JSON
 * (ej: {"id":"43219876543","sender_id":12345,"hash_code":"..."}).
 */
export function parseScannedBarcodePayload(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const candidate =
        parsed.id ??
        parsed.shipment_id ??
        parsed.tracking_number ??
        parsed.trackingCode ??
        parsed.code;
      if (candidate !== undefined && candidate !== null && String(candidate).trim()) {
        return String(candidate).trim().toUpperCase();
      }
    } catch {
      // No era JSON válido, continuar con texto plano
    }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const paramKeys = [
        'id',
        'shipment_id',
        'tracking',
        'tracking_number',
        'trackingCode',
        'code',
        'codigo',
        'envio',
        'guia',
      ];
      for (const key of paramKeys) {
        const val = url.searchParams.get(key);
        if (val && val.trim()) {
          return val.trim().slice(0, 64).toUpperCase();
        }
      }
      const segments = url.pathname.split('/').filter(Boolean);
      const lastSegment = segments[segments.length - 1];
      if (lastSegment && /^[A-Za-z0-9_-]{4,64}$/.test(lastSegment)) {
        return lastSegment.toUpperCase();
      }
    } catch {
      // URL inválida, continuar con texto plano
    }
  }

  return trimmed.slice(0, 64).toUpperCase();
}

export function playScanFeedback(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(70);
    }
  } catch {
    // Ignorar en navegadores sin vibración (iOS Safari)
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046, ctx.currentTime);
    osc.frequency.setValueAtTime(1318, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.17);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 260);
  } catch {
    // Audio bloqueado hasta interacción del usuario
  }
}
