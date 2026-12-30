import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HTMLCanvasElementLuminanceSource,
  HybridBinarizer,
  MultiFormatReader,
} from '@zxing/library';
import jsQRModule from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Flashlight,
  Image as ImageIcon,
  Sparkles,
  SwitchCamera,
} from 'lucide-react';
import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import { parseScannedBarcodePayload, playScanFeedback } from '../../utils/formatters';
import { videoFrameToBase64Jpeg } from '../../utils/labelAiReader';

interface QrCameraScannerProps {
  active: boolean;
  continuous: boolean;
  onDetected: (code: string) => void;
  onClose: () => void;
  onCaptureLabelFrame?: (frame: { base64: string; mimeType: 'image/jpeg' }) => void;
  aiDecoding?: boolean;
  statusHint?: string;
}

type JsQRDecoder = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options?: {
    inversionAttempts?: 'dontInvert' | 'onlyInvert' | 'attemptBoth' | 'invertFirst';
  }
) => { data: string } | null;

interface DetectedBarcodeLike {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<DetectedBarcodeLike[]>;
}

interface BarcodeDetectorConstructorLike {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

// Vite 8 (Rolldown) puede envolver paquetes CommonJS como jsqr en { default: fn }
function resolveJsQR(mod: unknown): JsQRDecoder | null {
  if (typeof mod === 'function') return mod as JsQRDecoder;
  if (mod && typeof mod === 'object') {
    const rec = mod as Record<string, unknown>;
    if (typeof rec.default === 'function') return rec.default as JsQRDecoder;
    if (rec.default && typeof rec.default === 'object') {
      const nested = rec.default as Record<string, unknown>;
      if (typeof nested.default === 'function') return nested.default as JsQRDecoder;
    }
  }
  return null;
}

const jsQRDecoder = resolveJsQR(jsQRModule);

function isExpectedDecodeMiss(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    name?: string;
    constructor?: { name?: string; kind?: string };
  };
  const label = `${e.name ?? ''} ${e.constructor?.kind ?? ''} ${e.constructor?.name ?? ''}`;
  return (
    label.includes('NotFound') ||
    label.includes('Checksum') ||
    label.includes('Format')
  );
}

const PREFERRED_NATIVE_FORMATS = [
  'qr_code',
  'code_128',
  'ean_13',
  'code_39',
  'itf',
  'data_matrix',
];

async function createNativeBarcodeDetector(): Promise<BarcodeDetectorLike | null> {
  if (typeof window === 'undefined') return null;
  const Ctor = (
    window as unknown as { BarcodeDetector?: BarcodeDetectorConstructorLike }
  ).BarcodeDetector;
  if (!Ctor) return null;

  try {
    if (typeof Ctor.getSupportedFormats === 'function') {
      const supported = await Ctor.getSupportedFormats();
      const formats = PREFERRED_NATIVE_FORMATS.filter((f) =>
        supported.includes(f)
      );
      if (formats.length > 0) {
        return new Ctor({ formats });
      }
    }
    return new Ctor({ formats: ['qr_code'] });
  } catch {
    try {
      return new Ctor();
    } catch {
      return null;
    }
  }
}

function describeCameraError(err: unknown): string {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name ?? '')
      : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Permiso de cámara denegado. Habilitá el acceso a la cámara para este sitio en los ajustes del navegador o usá "Leer QR desde foto".';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No se encontró ninguna cámara disponible en este dispositivo. Podés usar "Leer QR desde foto".';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'La cámara está siendo usada por otra app o pestaña. Cerrala e intentá de nuevo.';
  }
  if (name === 'SecurityError') {
    return 'El navegador exige HTTPS para abrir la cámara en este dominio. Usá una URL segura (https://) o "Leer QR desde foto".';
  }
  return 'No se pudo abrir la cámara (verificá el permiso en Ajustes > Cámara). También podés usar "Leer QR desde foto".';
}

export function QrCameraScanner({
  active,
  continuous,
  onDetected,
  onClose,
  onCaptureLabelFrame,
  aiDecoding = false,
  statusHint,
}: QrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const zxingReaderRef = useRef<MultiFormatReader | null>(null);
  const nativeDetectorRef = useRef<BarcodeDetectorLike | null | undefined>(
    undefined
  );
  const lastDecodeAtRef = useRef<number>(0);
  const frameCountRef = useRef<number>(0);
  const decodingRef = useRef<boolean>(false);
  const jsQrErrorLoggedRef = useRef<boolean>(false);
  const lastDetectedRef = useRef<{ code: string; time: number }>({
    code: '',
    time: 0,
  });
  const onDetectedRef = useRef(onDetected);
  const continuousRef = useRef(continuous);
  const onCloseRef = useRef(onClose);

  const [cameraError, setCameraError] = useState('');
  const [starting, setStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    'environment'
  );
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [lastFlashCode, setLastFlashCode] = useState<string | null>(null);
  const [photoDecoding, setPhotoDecoding] = useState(false);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    continuousRef.current = continuous;
  }, [continuous]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const getZxingReader = useCallback(() => {
    if (!zxingReaderRef.current) {
      const reader = new MultiFormatReader();
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.QR_CODE,
        BarcodeFormat.CODE_128,
        BarcodeFormat.EAN_13,
        BarcodeFormat.CODE_39,
        BarcodeFormat.ITF,
        BarcodeFormat.DATA_MATRIX,
      ]);
      hints.set(DecodeHintType.TRY_HARDER, true);
      reader.setHints(hints);
      zxingReaderRef.current = reader;
    }
    return zxingReaderRef.current;
  }, []);

  const getNativeDetector = useCallback(async () => {
    if (nativeDetectorRef.current === undefined) {
      nativeDetectorRef.current = await createNativeBarcodeDetector();
    }
    return nativeDetectorRef.current;
  }, []);

  const stopStream = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    decodingRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const decodeFromCanvas = useCallback(
    (canvas: HTMLCanvasElement, tryZxing: boolean): string | null => {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      const { width, height } = canvas;
      if (width === 0 || height === 0) return null;

      // 1. Motor jsQR (rápido y preciso en iOS Safari y navegadores sin BarcodeDetector)
      if (jsQRDecoder) {
        try {
          const imageData = ctx.getImageData(0, 0, width, height);
          const qrResult = jsQRDecoder(imageData.data, width, height, {
            inversionAttempts: 'attemptBoth',
          });
          if (qrResult?.data) {
            return parseScannedBarcodePayload(qrResult.data);
          }
        } catch (err) {
          if (!jsQrErrorLoggedRef.current) {
            jsQrErrorLoggedRef.current = true;
            console.warn('[QrCameraScanner] Error en jsQR:', err);
          }
        }
      }

      // 2. Decodificador secundario ZXing (QR complejos y códigos de barras 1D Code128/EAN13)
      if (tryZxing || !jsQRDecoder) {
        const reader = getZxingReader();
        try {
          const source = new HTMLCanvasElementLuminanceSource(canvas);
          const bitmap = new BinaryBitmap(new HybridBinarizer(source));
          // decodeWithState preserva los hints (POSSIBLE_FORMATS + TRY_HARDER)
          const result = reader.decodeWithState(bitmap);
          const text = result.getText();
          if (text) {
            return parseScannedBarcodePayload(text);
          }
        } catch (err) {
          if (!isExpectedDecodeMiss(err)) {
            console.warn('[QrCameraScanner] Error en ZXing:', err);
          }
        } finally {
          reader.reset();
        }
      }

      return null;
    },
    [getZxingReader]
  );

  const emitCode = useCallback((code: string) => {
    if (!code) return;
    const now = Date.now();
    // Evitar lecturas repetidas del mismo paquete durante 2.2 segundos
    if (
      lastDetectedRef.current.code === code &&
      now - lastDetectedRef.current.time < 2200
    ) {
      return;
    }

    lastDetectedRef.current = { code, time: now };
    playScanFeedback();
    setLastFlashCode(code);
    window.setTimeout(() => {
      setLastFlashCode((prev) => (prev === code ? null : prev));
    }, 1200);

    onDetectedRef.current(code);

    if (!continuousRef.current) {
      window.setTimeout(() => {
        onCloseRef.current();
      }, 280);
    }
  }, []);

  useEffect(() => {
    if (!active) {
      stopStream();
      setCameraError('');
      return;
    }

    let cancelled = false;
    lastDecodeAtRef.current = 0;
    frameCountRef.current = 0;
    decodingRef.current = false;

    const startCamera = async () => {
      setStarting(true);
      setCameraError('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Tu navegador no expone acceso a cámara aquí (requiere HTTPS en celular). Usá "Leer QR desde foto", el campo manual o "Simular QR".'
        );
        setStarting(false);
        return;
      }

      const constraintCandidates: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        },
        {
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        {
          video: { facingMode },
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

      let stream: MediaStream | null = null;
      let lastError: unknown = null;
      for (const constraints of constraintCandidates) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastError = err;
          // Si el usuario denegó el permiso, no insistir con más constraints
          const errName =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name?: unknown }).name ?? '')
              : '';
          if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
            break;
          }
        }
      }

      if (cancelled) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      if (!stream) {
        setCameraError(describeCameraError(lastError));
        setStarting(false);
        return;
      }

      streamRef.current = stream;

      // Verificar capacidades (linterna y enfoque continuo)
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
        try {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
            focusMode?: string[];
          };
          setTorchSupported(Boolean(caps.torch));

          if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            videoTrack
              .applyConstraints({
                advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
              })
              .catch(() => {});
          }
        } catch {
          setTorchSupported(false);
        }
      }

      const video = videoRef.current;
      if (!video) {
        setStarting(false);
        return;
      }

      // Atributos clave para reproducción inline en iPhone Safari
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.muted = true;
      video.srcObject = stream;

      try {
        await video.play();
      } catch {
        // En algunos casos Safari inicia automáticamente al tener metadata
      }

      const nativeDetector = await getNativeDetector();
      if (cancelled) return;
      setStarting(false);

      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }

      const processVideoFrame = async (v: HTMLVideoElement) => {
        if (decodingRef.current || cancelled) return;
        decodingRef.current = true;

        try {
          // 1) Motor nativo acelerado por hardware (Chrome Android / Edge / macOS) directo sobre el video completo
          if (nativeDetector) {
            try {
              const detected = await nativeDetector.detect(v);
              const firstRaw = detected.find((b) => b.rawValue)?.rawValue;
              if (firstRaw) {
                const parsed = parseScannedBarcodePayload(firstRaw);
                if (parsed) {
                  emitCode(parsed);
                  return;
                }
              }
            } catch {
              // Si falla el detector nativo en este cuadro, continuar con canvas
            }
          }

          if (cancelled) return;

          const canvas = canvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;

          const vw = v.videoWidth;
          const vh = v.videoHeight;
          if (vw === 0 || vh === 0) return;

          frameCountRef.current += 1;
          const useFullFrame = frameCountRef.current % 3 === 0;

          if (useFullFrame) {
            // Cada 3 cuadros: escanear el cuadro completo (útil para QR alejados o barras 1D anchas)
            const maxDim = 1080;
            const scale = Math.min(1, maxDim / Math.max(vw, vh));
            const targetW = Math.round(vw * scale);
            const targetH = Math.round(vh * scale);

            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }
            ctx.drawImage(v, 0, 0, targetW, targetH);
          } else {
            // En la mayoría de los cuadros: recortar el área central del visor (ROI) a máxima nitidez
            const cropSize = Math.round(Math.min(vw, vh) * 0.72);
            const sx = Math.round((vw - cropSize) / 2);
            const sy = Math.round((vh - cropSize) / 2);
            const targetSize = Math.min(cropSize, 900);

            if (canvas.width !== targetSize || canvas.height !== targetSize) {
              canvas.width = targetSize;
              canvas.height = targetSize;
            }
            ctx.drawImage(
              v,
              sx,
              sy,
              cropSize,
              cropSize,
              0,
              0,
              targetSize,
              targetSize
            );
          }

          const code = decodeFromCanvas(canvas, frameCountRef.current % 2 === 0);
          if (code && !cancelled) {
            emitCode(code);
          }
        } finally {
          decodingRef.current = false;
        }
      };

      const scanLoop = (timestamp: number) => {
        if (cancelled) return;

        // Procesar ~10 cuadros por segundo para respuesta rápida en iPhone y Android
        if (
          !decodingRef.current &&
          timestamp - lastDecodeAtRef.current >= 100
        ) {
          lastDecodeAtRef.current = timestamp;
          const v = videoRef.current;
          if (v && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
            void processVideoFrame(v);
          }
        }

        rafRef.current = window.requestAnimationFrame(scanLoop);
      };

      rafRef.current = window.requestAnimationFrame(scanLoop);
    };

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [active, facingMode, decodeFromCanvas, emitCode, getNativeDetector, stopStream]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  // Alternativa confiable si se saca una foto a la etiqueta QR
  const handleDecodeFromPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoDecoding(true);
    setCameraError('');

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('No se pudo leer la imagen capturada.'));
        image.src = objectUrl;
      });

      // 1) Intentar primero con BarcodeDetector nativo a resolución original
      const nativeDetector = await getNativeDetector();
      if (nativeDetector) {
        try {
          const detected = await nativeDetector.detect(img);
          const firstRaw = detected.find((b) => b.rawValue)?.rawValue;
          if (firstRaw) {
            const parsed = parseScannedBarcodePayload(firstRaw);
            if (parsed) {
              emitCode(parsed);
              return;
            }
          }
        } catch {
          // Continuar con canvas
        }
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        setCameraError('No se pudo procesar la imagen en este navegador.');
        return;
      }

      // 2) Foto completa hasta 1600px
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      let decoded = decodeFromCanvas(canvas, true);

      // 3) Si no se detectó en foto completa, intentar recorte central al 65% a alta nitidez
      if (!decoded) {
        const cropSize = Math.round(Math.min(img.width, img.height) * 0.65);
        const sx = Math.round((img.width - cropSize) / 2);
        const sy = Math.round((img.height - cropSize) / 2);
        const targetSize = Math.min(cropSize, 1200);
        canvas.width = targetSize;
        canvas.height = targetSize;
        ctx.drawImage(
          img,
          sx,
          sy,
          cropSize,
          cropSize,
          0,
          0,
          targetSize,
          targetSize
        );
        decoded = decodeFromCanvas(canvas, true);
      }

      if (decoded) {
        emitCode(decoded);
      } else {
        setCameraError(
          'No se detectó ningún QR o código de barras nítido en la foto. Acercá un poco más la etiqueta e intentá de nuevo.'
        );
      }
    } catch {
      setCameraError('No se pudo leer la imagen capturada.');
    } finally {
      URL.revokeObjectURL(objectUrl);
      setPhotoDecoding(false);
    }
  };

  if (!active) return null;

  return (
    <div className="space-y-2.5">
      <div className="relative overflow-hidden rounded-2xl bg-slate-950 border border-slate-800">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-64 sm:h-72 w-full object-cover"
        />

        {/* Marco de encuadre y estado visual */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4">
          <div
            className={`h-44 w-44 sm:h-48 sm:w-48 rounded-2xl border-2 transition-colors duration-150 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)] ${
              lastFlashCode
                ? 'border-emerald-400 bg-emerald-500/15'
                : 'border-white/85'
            }`}
          />

          <div className="mt-3 rounded-lg bg-slate-950/85 px-3 py-1.5 text-center">
            {lastFlashCode ? (
              <p className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Leído: {lastFlashCode}
              </p>
            ) : starting ? (
              <p className="text-xs font-medium text-slate-200">
                Iniciando cámara...
              </p>
            ) : (
              <p className="text-xs font-medium text-white">
                {statusHint ||
                  'Centrá el código QR o de barras dentro del recuadro'}
              </p>
            )}
          </div>
        </div>

        {/* Controles superiores sobre el visor */}
        <div className="absolute top-2.5 right-2.5 left-2.5 flex items-center justify-between gap-2">
          <span className="rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
            {continuous ? 'Escaneo continuo' : 'Escaneo individual'} · iOS/Android
          </span>
          <div className="flex items-center gap-1.5">
            {torchSupported && (
              <button
                type="button"
                onClick={handleToggleTorch}
                aria-label="Activar o desactivar linterna"
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                  torchOn
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-950/80 text-white hover:bg-slate-900'
                }`}
              >
                <Flashlight className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) =>
                  prev === 'environment' ? 'user' : 'environment'
                )
              }
              aria-label="Cambiar cámara"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950/80 text-white hover:bg-slate-900"
            >
              <SwitchCamera className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar cámara"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-600/90 text-white hover:bg-rose-700"
            >
              <CameraOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Respaldo rápido por foto + captura directa de etiqueta con IA */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
        <span className="text-[11px] text-slate-600">
          ¿Querés leer la dirección impresa o el QR desde foto?
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {onCaptureLabelFrame && (
            <button
              type="button"
              disabled={aiDecoding || starting}
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                const frame = videoFrameToBase64Jpeg(v);
                if (frame) {
                  onCaptureLabelFrame(frame);
                } else {
                  setCameraError('Esperá un segundo a que cargue el video antes de capturar la etiqueta.');
                }
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-indigo-700 px-2.5 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiDecoding ? 'Leyendo etiqueta...' : 'Capturar etiqueta (IA)'}
            </button>
          )}
          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap">
            <ImageIcon className="h-3.5 w-3.5 text-indigo-700" />
            {photoDecoding ? 'Leyendo...' : 'Leer QR desde foto'}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleDecodeFromPhoto}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {cameraError && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{cameraError}</span>
        </div>
      )}
    </div>
  );
}

export function QrCameraTriggerButton({
  active,
  onToggle,
}: {
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
        active
          ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
          : 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
      }`}
    >
      {active ? (
        <>
          <CameraOff className="h-4 w-4" />
          Cerrar cámara
        </>
      ) : (
        <>
          <Camera className="h-4 w-4" />
          Escanear QR
        </>
      )}
    </button>
  );
}
