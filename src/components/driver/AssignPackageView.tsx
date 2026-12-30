import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  PackageCheck,
  PackagePlus,
  QrCode,
  RefreshCw,
  ScanLine,
  Sparkles,
  Store as StoreIcon,
  Truck,
  Unlock,
  Warehouse,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useMemo, useRef, useState } from 'react';
import { SIMULATED_SCAN_POOL } from '../../data/seedData';
import {
  Driver,
  ScanOperationMode,
  Shipment,
  ShippingType,
  Store,
} from '../../types/logistics';
import { formatTimeOnly, playScanFeedback, STATUS_STYLES } from '../../utils/formatters';
import {
  ExtractedLabelData,
  extractShippingLabelWithGemini,
  getSavedGeminiApiKey,
  imageFileToBase64Jpeg,
  saveGeminiApiKey,
} from '../../utils/labelAiReader';
import { StoreSearchSelect } from '../StoreSearchSelect';
import { QrCameraScanner, QrCameraTriggerButton } from './QrCameraScanner';

export interface ScanPackagePayload {
  mode: ScanOperationMode;
  autoAssignOnCollect: boolean;
  trackingCode: string;
  storeId: string;
  recipientName: string;
  recipientPhone: string;
  address: string;
  locality: string;
  postalCode: string;
  shippingType: ShippingType;
}

interface AssignPackageViewProps {
  driver: Driver;
  drivers: Driver[];
  stores: Store[];
  shipments: Shipment[];
  onProcessScannedPackage: (
    payload: ScanPackagePayload
  ) => { ok: boolean; error?: string; shipment?: Shipment };
  onGoToRoute: () => void;
}

export function AssignPackageView({
  driver,
  drivers,
  stores,
  shipments,
  onProcessScannedPackage,
  onGoToRoute,
}: AssignPackageViewProps) {
  // Modo de operación: Colectar (en tienda) vs Asignarme (retiro en depósito)
  const [operationMode, setOperationMode] = useState<ScanOperationMode>('collect');
  // Opción solicitada dentro de Colectar: asignar automáticamente a mi hoja de ruta
  const [autoAssignOnCollect, setAutoAssignOnCollect] = useState<boolean>(false);

  const [trackingCode, setTrackingCode] = useState('');
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [lockStoreForBatch, setLockStoreForBatch] = useState(false);
  const [storeError, setStoreError] = useState('');
  const [codeError, setCodeError] = useState('');

  // Campos del paquete
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [address, setAddress] = useState('');
  const [locality, setLocality] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [shippingType, setShippingType] = useState<ShippingType>('Flex');
  const [matchedExisting, setMatchedExisting] = useState<Shipment | null>(null);

  // Estado de cámara QR compatible con iPhone
  const [cameraActive, setCameraActive] = useState(false);
  const simIndexRef = useRef(0);

  // Estado de lectura de etiqueta impresa con IA (Gemini Vision)
  const [geminiApiKey, setGeminiApiKey] = useState<string>(() => getSavedGeminiApiKey());
  const [keyDraft, setKeyDraft] = useState<string>(() => getSavedGeminiApiKey());
  const [showKeyConfig, setShowKeyConfig] = useState<boolean>(false);
  const [aiReading, setAiReading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string>('');
  const [aiNotice, setAiNotice] = useState<string>('');
  const [qrNeedsLabelHint, setQrNeedsLabelHint] = useState<string>('');

  // Historial de esta sesión de escaneo
  const [sessionEntries, setSessionEntries] = useState<
    Array<{ shipmentId: string; actionLabel: string; mode: ScanOperationMode }>
  >([]);

  const selectedStore = useMemo(
    () => stores.find((s) => s.id === selectedStoreId) ?? null,
    [stores, selectedStoreId]
  );

  // Paquetes en depósito (Colectados + Sin asignar) listos para asignar o colectar
  const depotShipments = useMemo(() => {
    return shipments
      .filter((s) => s.status === 'Colectado' || s.status === 'Sin asignar' || !s.driverId)
      .sort((a, b) => {
        // Priorizar Colectados cuando el chofer está en modo "Asignarme del depósito"
        if (operationMode === 'assign') {
          const aCol = a.status === 'Colectado' ? 0 : 1;
          const bCol = b.status === 'Colectado' ? 0 : 1;
          if (aCol !== bCol) return aCol - bCol;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [shipments, operationMode]);

  const sessionItems = useMemo(() => {
    return sessionEntries
      .map((entry) => {
        const shipment = shipments.find((s) => s.id === entry.shipmentId);
        return shipment ? { ...entry, shipment } : null;
      })
      .filter(
        (
          item
        ): item is {
          shipmentId: string;
          actionLabel: string;
          mode: ScanOperationMode;
          shipment: Shipment;
        } => Boolean(item)
      );
  }, [sessionEntries, shipments]);

  const executeRegistration = useCallback(
    (
      code: string,
      storeIdToUse: string,
      overrides?: {
        recipientName?: string;
        recipientPhone?: string;
        address?: string;
        locality?: string;
        postalCode?: string;
        shippingType?: ShippingType;
      }
    ) => {
      const result = onProcessScannedPackage({
        mode: operationMode,
        autoAssignOnCollect,
        trackingCode: code,
        storeId: storeIdToUse,
        recipientName: (overrides?.recipientName ?? recipientName).trim(),
        recipientPhone: (overrides?.recipientPhone ?? recipientPhone).trim(),
        address: (overrides?.address ?? address).trim(),
        locality: (overrides?.locality ?? locality).trim(),
        postalCode: (overrides?.postalCode ?? postalCode).trim().toUpperCase(),
        shippingType: overrides?.shippingType ?? shippingType,
      });

      if (result.ok && result.shipment) {
        const actionLabel =
          operationMode === 'collect'
            ? autoAssignOnCollect
              ? 'Colectado y asignado'
              : 'Colectado (Depósito)'
            : 'Asignado a tu ruta';

        setSessionEntries((prev) => [
          {
            shipmentId: result.shipment!.id,
            actionLabel,
            mode: operationMode,
          },
          ...prev.filter((item) => item.shipmentId !== result.shipment!.id),
        ]);

        setTrackingCode('');
        setRecipientName('');
        setRecipientPhone('');
        setAddress('');
        setLocality('');
        setPostalCode('');
        setMatchedExisting(null);
        setCodeError('');
        setStoreError('');
        setAiNotice('');
        setAiError('');
        setQrNeedsLabelHint('');

        // Si NO está fijada la tienda para escaneo en lote, limpiar tienda para exigir selección consciente
        if (!lockStoreForBatch) {
          setSelectedStoreId('');
        }
      }

      return result;
    },
    [
      onProcessScannedPackage,
      operationMode,
      autoAssignOnCollect,
      recipientName,
      recipientPhone,
      address,
      locality,
      postalCode,
      shippingType,
      lockStoreForBatch,
    ]
  );

  const loadCodeIntoForm = useCallback(
    (rawCode: string, fromLiveCamera = false) => {
      const normalized = rawCode.trim().toUpperCase();
      setTrackingCode(normalized);
      setCodeError('');

      const existing = shipments.find(
        (s) => s.trackingCode.toUpperCase() === normalized
      );

      let effectiveStoreId = selectedStoreId;

      if (existing) {
        setMatchedExisting(existing);
        setRecipientName(existing.recipientName);
        setRecipientPhone(existing.recipientPhone);
        setAddress(existing.address);
        setLocality(existing.locality);
        setPostalCode(existing.postalCode);
        setShippingType(existing.shippingType);
        setQrNeedsLabelHint('');

        // Si estamos en modo "Asignarme del depósito" y el paquete ya fue colectado con tienda,
        // precargamos su tienda automáticamente (salvo que haya otra tienda fijada en lote)
        if (
          operationMode === 'assign' &&
          !lockStoreForBatch &&
          !effectiveStoreId &&
          existing.storeId
        ) {
          effectiveStoreId = existing.storeId;
          setSelectedStoreId(existing.storeId);
          setStoreError('');
        }
      } else {
        setMatchedExisting(null);
      }

      // Flujo al escanear con la cámara:
      // - Si el paquete YA existe en sistema (tiene datos reales), se puede auto-registrar en lote.
      // - Si es NUEVO en modo "Solo colecta (Depósito)" con tienda fijada, se registra el código sin inventar datos.
      // - Si es NUEVO y va a la Hoja de Ruta, NO inventamos datos: pedimos leer la etiqueta con IA o completar dirección.
      if (fromLiveCamera) {
        if (!effectiveStoreId) {
          setStoreError(
            `QR leído (${normalized}). Seleccioná la tienda remitente para continuar.`
          );
          if (!existing) {
            setQrNeedsLabelHint(
              `QR leído (${normalized}). El QR de Flex solo trae el ID: tocá "Leer etiqueta (IA)" para sacar foto a la etiqueta y completar dirección y destinatario reales.`
            );
          }
          return;
        }

        const isDepotOnlyCollect =
          operationMode === 'collect' && !autoAssignOnCollect;

        const shouldAutoSubmit =
          (Boolean(existing) &&
            ((operationMode === 'collect' &&
              (autoAssignOnCollect || lockStoreForBatch)) ||
              operationMode === 'assign')) ||
          (isDepotOnlyCollect && lockStoreForBatch);

        if (shouldAutoSubmit) {
          executeRegistration(
            normalized,
            effectiveStoreId,
            existing
              ? {
                  recipientName: existing.recipientName,
                  recipientPhone: existing.recipientPhone,
                  address: existing.address,
                  locality: existing.locality,
                  postalCode: existing.postalCode,
                  shippingType: existing.shippingType,
                }
              : {
                  recipientName: '',
                  recipientPhone: '',
                  address: '',
                  locality: '',
                  postalCode: '',
                  shippingType,
                }
          );
        } else if (!existing) {
          setQrNeedsLabelHint(
            `QR leído (${normalized}). Este envío es nuevo y el QR no incluye dirección: tocá "Leer etiqueta (IA)" para extraer los datos reales de la etiqueta impresa.`
          );
        }
      }
    },
    [
      shipments,
      selectedStoreId,
      operationMode,
      lockStoreForBatch,
      autoAssignOnCollect,
      executeRegistration,
      shippingType,
    ]
  );

  const applyExtractedLabelData = useCallback(
    (data: ExtractedLabelData) => {
      // Si ya teníamos un código leído por QR, lo conservamos salvo que esté vacío
      if (!trackingCode.trim() && data.trackingCode) {
        const existing = shipments.find(
          (s) => s.trackingCode.toUpperCase() === data.trackingCode.toUpperCase()
        );
        setTrackingCode(data.trackingCode);
        setMatchedExisting(existing ?? null);
        setCodeError('');
      }

      if (data.recipientName) setRecipientName(data.recipientName);
      if (data.recipientPhone) setRecipientPhone(data.recipientPhone);

      if (data.address) {
        const fullAddress =
          data.notes && !data.address.toLowerCase().includes(data.notes.toLowerCase())
            ? `${data.address} (${data.notes})`
            : data.address;
        setAddress(fullAddress);
      }
      if (data.locality) setLocality(data.locality);
      if (data.postalCode) setPostalCode(data.postalCode);
      if (data.shippingType) setShippingType(data.shippingType);

      // Si el remitente impreso coincide con alguna tienda activa y no hay tienda seleccionada/fijada, preseleccionarla
      let matchedStoreName = '';
      if (data.senderName && !selectedStoreId && !lockStoreForBatch) {
        const senderLower = data.senderName.toLowerCase();
        const foundStore = stores.find(
          (st) =>
            st.active &&
            (st.name.toLowerCase().includes(senderLower) ||
              senderLower.includes(st.name.toLowerCase()))
        );
        if (foundStore) {
          setSelectedStoreId(foundStore.id);
          setStoreError('');
          matchedStoreName = foundStore.name;
        }
      }

      const extractedParts = [
        data.trackingCode && `ID ${data.trackingCode}`,
        data.address && data.address,
        data.locality && data.locality,
        data.recipientName && data.recipientName,
      ].filter(Boolean);

      setQrNeedsLabelHint('');
      setAiError('');
      playScanFeedback();

      if (extractedParts.length === 0) {
        setAiError(
          'La IA no pudo leer texto claro en la foto. Acercá la cámara a la etiqueta con buena luz e intentá de nuevo.'
        );
        setAiNotice('');
      } else {
        setAiNotice(
          `Etiqueta leída con IA${matchedStoreName ? ` · Tienda detectada: ${matchedStoreName}` : ''}. Revisá los datos reales abajo y confirmá.`
        );
      }
    },
    [trackingCode, shipments, selectedStoreId, lockStoreForBatch, stores]
  );

  const runGeminiExtraction = useCallback(
    async (base64: string, mimeType: string) => {
      const activeKey = geminiApiKey.trim();
      if (!activeKey) {
        setShowKeyConfig(true);
        setAiError(
          'Pegá tu API Key gratuita de Google Gemini abajo (se guarda solo en este teléfono) y volvé a sacar la foto.'
        );
        return;
      }

      setAiReading(true);
      setAiError('');
      setAiNotice('');
      try {
        const extracted = await extractShippingLabelWithGemini(
          base64,
          mimeType,
          activeKey
        );
        applyExtractedLabelData(extracted);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'No se pudo leer la etiqueta con IA.';
        setAiError(msg);
        if (msg.toLowerCase().includes('api key')) {
          setShowKeyConfig(true);
        }
      } finally {
        setAiReading(false);
      }
    },
    [geminiApiKey, applyExtractedLabelData]
  );

  const handleReadLabelFromPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!geminiApiKey.trim()) {
      setShowKeyConfig(true);
      setAiError(
        'Primero guardá tu API Key gratuita de Google Gemini para leer etiquetas impresas con IA.'
      );
      return;
    }

    setAiReading(true);
    setAiError('');
    try {
      const { base64, mimeType } = await imageFileToBase64Jpeg(file);
      await runGeminiExtraction(base64, mimeType);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'No se pudo procesar la foto de la etiqueta.'
      );
      setAiReading(false);
    }
  };

  const handleSaveGeminiKey = () => {
    const clean = keyDraft.trim();
    saveGeminiApiKey(clean);
    setGeminiApiKey(clean);
    setAiError('');
    if (clean) {
      setShowKeyConfig(false);
      setAiNotice('API Key de Gemini guardada en este dispositivo. Ya podés usar "Leer etiqueta (IA)".');
    } else {
      setAiNotice('');
    }
  };

  const handleSimulateQrScan = () => {
    setCodeError('');
    // En modo Asignar del depósito, priorizar paquetes ya Colectados o Sin asignar
    if (operationMode === 'assign') {
      const nextDepot = depotShipments.find(
        (s) => s.trackingCode.toUpperCase() !== trackingCode.toUpperCase()
      );
      if (nextDepot) {
        loadCodeIntoForm(nextDepot.trackingCode, false);
        return;
      }
    }

    // Generar desde el pool realista de AMBA
    const template =
      SIMULATED_SCAN_POOL[simIndexRef.current % SIMULATED_SCAN_POOL.length];
    simIndexRef.current += 1;
    const randomSuffix = Math.floor(100 + Math.random() * 899);
    const uniqueCode = `${template.trackingCode.slice(0, 7)}${randomSuffix}`;

    setMatchedExisting(null);
    setTrackingCode(uniqueCode);
    setRecipientName(template.recipientName);
    setRecipientPhone(template.recipientPhone);
    setAddress(template.address);
    setLocality(template.locality);
    setPostalCode(template.postalCode);
    setShippingType(template.shippingType);
  };

  const handleToggleLockStore = () => {
    if (!lockStoreForBatch && !selectedStoreId) {
      setStoreError(
        'Seleccioná primero una tienda antes de fijarla para escaneo en lote.'
      );
      return;
    }
    setLockStoreForBatch((prev) => !prev);
    setStoreError('');
  };

  const handleUnlockAndChangeStore = () => {
    setLockStoreForBatch(false);
    setSelectedStoreId('');
    setStoreError('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    let hasError = false;

    if (!selectedStoreId) {
      setStoreError(
        operationMode === 'collect'
          ? 'Debés seleccionar obligatoriamente la tienda donde estás colectando.'
          : 'Debés seleccionar obligatoriamente la tienda remitente antes de asignar el paquete.'
      );
      hasError = true;
    } else {
      setStoreError('');
    }

    const cleanCode = trackingCode.trim().toUpperCase();
    if (!cleanCode) {
      setCodeError('Escaneá o ingresá un código QR / de barras válido.');
      hasError = true;
    } else {
      setCodeError('');
    }

    if (hasError) return;
    executeRegistration(cleanCode, selectedStoreId);
  };

  const continuousScanEnabled =
    Boolean(selectedStoreId) &&
    ((operationMode === 'collect' && (autoAssignOnCollect || lockStoreForBatch)) ||
      (operationMode === 'assign' && lockStoreForBatch));

  const submitButtonLabel = (() => {
    if (operationMode === 'collect') {
      if (autoAssignOnCollect) {
        return selectedStore
          ? `Colectar y asignarme (${selectedStore.name})`
          : 'Colectar y asignar a mi ruta';
      }
      return selectedStore
        ? `Registrar colecta para depósito (${selectedStore.name})`
        : 'Registrar colecta (solo depósito)';
    }
    return selectedStore
      ? `Asignar a mi ruta (${selectedStore.name})`
      : 'Confirmar y asignar a mi ruta';
  })();

  return (
    <div className="space-y-5">
      {/* Selector de Operación: COLECTAR vs ASIGNARME DEL DEPÓSITO */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            setOperationMode('collect');
            setStoreError('');
          }}
          className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
            operationMode === 'collect'
              ? 'border-indigo-700 bg-indigo-50/70 ring-1 ring-indigo-700/20'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              operationMode === 'collect'
                ? 'bg-indigo-700 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <PackageCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-slate-900">
              Colectar paquetes
            </p>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
              Para choferes que retiran en tiendas. Elegí si van a depósito o se te asignan automáticamente.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setOperationMode('assign');
            setStoreError('');
          }}
          className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
            operationMode === 'assign'
              ? 'border-indigo-700 bg-indigo-50/70 ring-1 ring-indigo-700/20'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              operationMode === 'assign'
                ? 'bg-indigo-700 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Warehouse className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-slate-900">
              Asignarme del depósito
            </p>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
              Para choferes de reparto que escanean paquetes que ya llegaron o fueron colectados en depósito.
            </p>
          </div>
        </button>
      </div>

      {/* Banner visible de Tienda Fijada en Lote */}
      {lockStoreForBatch && selectedStore && (
        <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-950 px-4 py-3.5 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-800/80 text-indigo-200">
              <Lock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-indigo-200">
                Tienda fijada para escaneo en lote ·{' '}
                {operationMode === 'collect'
                  ? autoAssignOnCollect
                    ? 'Colecta + Autoasignación'
                    : 'Solo colecta (Depósito)'
                  : 'Asignación desde depósito'}
              </p>
              <p className="truncate text-base font-bold text-white">
                {selectedStore.name}
                <span className="ml-2 text-xs font-normal text-indigo-300">
                  ({selectedStore.modality})
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleUnlockAndChangeStore}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Cambiar tienda
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Columna izquierda: Configuración + Escáner QR iOS/Android + Formulario */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 space-y-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {operationMode === 'collect'
                  ? 'Escáner de Colecta en Tienda'
                  : 'Asignación desde Depósito'}
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                {operationMode === 'collect'
                  ? 'Seleccioná la tienda donde retirás y escaneá cada QR.'
                  : 'Escaneá paquetes colectados o recibidos en depósito para sumarlos a tu ruta.'}
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
              Chofer: <span className="text-slate-900">{driver.name}</span>
            </span>
          </div>

          {/* PASO 1: SELECCIÓN OBLIGATORIA DE TIENDA + OPCIONES DE COLECTA */}
          <div className="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold tracking-wide text-indigo-900">
                1. Tienda remitente (Obligatorio)
              </span>
              {selectedStore && (
                <span className="text-xs font-semibold text-emerald-700">
                  Lista para escanear
                </span>
              )}
            </div>

            <StoreSearchSelect
              stores={stores}
              value={selectedStoreId}
              onChange={(id) => {
                setSelectedStoreId(id);
                setStoreError('');
                if (!id) setLockStoreForBatch(false);
              }}
              error={storeError}
              disabled={lockStoreForBatch}
              required
              placeholder="Buscá por nombre (ej. Tienda Norte, TechStore AR)..."
            />

            {/* Interruptor Fijar tienda para escaneo en lote */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-800">
                  Fijar tienda para escaneo en lote
                </p>
                <p className="text-xs text-slate-500">
                  Mantiene la tienda activa y permite escanear varios QR seguidos sin cerrar la cámara.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={lockStoreForBatch}
                onClick={handleToggleLockStore}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
                  lockStoreForBatch ? 'bg-indigo-700' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    lockStoreForBatch ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Opción específica del modo Colectar: Asignarme automáticamente */}
            {operationMode === 'collect' && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 pt-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    Asignármelos automáticamente al colectar
                  </p>
                  <p className="text-xs text-slate-600">
                    {autoAssignOnCollect
                      ? 'Activado: cada paquete colectado entra directo a tu Hoja de Ruta para repartir.'
                      : 'Desactivado (Solo colecta): quedan como "Colectado (Depósito)" para que otro chofer los reparta.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoAssignOnCollect}
                  onClick={() => setAutoAssignOnCollect((prev) => !prev)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${
                    autoAssignOnCollect ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      autoAssignOnCollect ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            )}
          </div>

          {/* PASO 2: ESCANEO QR + LECTURA DE ETIQUETA CON IA */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold tracking-wide text-slate-700">
                2. Escaneo QR y lectura de etiqueta real
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <QrCameraTriggerButton
                  active={cameraActive}
                  onToggle={() => setCameraActive((prev) => !prev)}
                />
                <label
                  className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                    aiReading
                      ? 'border-indigo-300 bg-indigo-100 text-indigo-800 pointer-events-none'
                      : 'border-indigo-700 bg-indigo-700 text-white hover:bg-indigo-800'
                  }`}
                >
                  {aiReading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {aiReading ? 'Leyendo etiqueta...' : 'Leer etiqueta (IA)'}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleReadLabelFromPhoto}
                    className="sr-only"
                    disabled={aiReading}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setShowKeyConfig((prev) => !prev)}
                  title="Configurar API Key de Gemini"
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    geminiApiKey
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {geminiApiKey ? 'IA lista' : 'Configurar IA'}
                </button>
                <button
                  type="button"
                  onClick={handleSimulateQrScan}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-100 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition-colors whitespace-nowrap"
                >
                  <QrCode className="h-4 w-4" />
                  Demo
                </button>
              </div>
            </div>

            {/* Panel liviano para guardar la API Key de Gemini SOLO en el dispositivo */}
            {(showKeyConfig || !geminiApiKey) && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-indigo-700" />
                    Lectura real de etiquetas con Google Gemini (gratis)
                  </p>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 underline hover:text-indigo-900"
                  >
                    Obtener API Key gratis
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  El QR de Mercado Libre Flex solo trae el ID del envío. Con tu API Key de Gemini (guardada solo en este teléfono), al sacar foto a la etiqueta impresa se completan dirección, CP y destinatario reales automáticamente.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="password"
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                    placeholder="Pegá acá tu API Key (empieza con AIza...)"
                    className="min-h-[40px] flex-1 rounded-lg border border-indigo-200 bg-white px-3 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSaveGeminiKey}
                      className="min-h-[40px] rounded-lg bg-indigo-700 px-3.5 text-xs font-bold text-white hover:bg-indigo-800 whitespace-nowrap"
                    >
                      Guardar clave
                    </button>
                    {geminiApiKey && (
                      <button
                        type="button"
                        onClick={() => setShowKeyConfig(false)}
                        className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Ocultar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <QrCameraScanner
              active={cameraActive}
              continuous={continuousScanEnabled}
              onDetected={(code) => loadCodeIntoForm(code, true)}
              onClose={() => setCameraActive(false)}
              onCaptureLabelFrame={({ base64, mimeType }) => {
                void runGeminiExtraction(base64, mimeType);
              }}
              aiDecoding={aiReading}
              statusHint={
                !selectedStoreId
                  ? 'Escaneá el QR o capturá la etiqueta completa con IA'
                  : operationMode === 'collect'
                    ? autoAssignOnCollect
                      ? `Colecta + Autoasignación (${selectedStore?.name})`
                      : `Solo Colecta para depósito (${selectedStore?.name})`
                    : `Asignando a tu ruta (${selectedStore?.name})`
              }
            />

            {aiNotice && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{aiNotice}</span>
              </div>
            )}

            {qrNeedsLabelHint && (
              <div className="flex items-start gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-semibold text-indigo-900">
                <Sparkles className="h-4 w-4 shrink-0 mt-0.5 text-indigo-600" />
                <span>{qrNeedsLabelHint}</span>
              </div>
            )}

            {aiError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{aiError}</span>
              </div>
            )}

            <div>
              <label htmlFor="tracking-input" className="sr-only">
                Código QR o de barras
              </label>
              <div className="relative">
                <ScanLine className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="tracking-input"
                  type="text"
                  value={trackingCode}
                  onChange={(e) => loadCodeIntoForm(e.target.value, false)}
                  placeholder="Ej: FLX-483201 o código leído por cámara"
                  className={`min-h-[48px] w-full rounded-xl border bg-white pl-10 pr-4 font-mono text-sm font-semibold uppercase text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    codeError
                      ? 'border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-indigo-600 focus:ring-indigo-600/15'
                  }`}
                />
              </div>
              {codeError && (
                <p className="mt-1.5 text-xs font-semibold text-rose-600" role="alert">
                  {codeError}
                </p>
              )}
              {matchedExisting && (
                <p className="mt-1.5 text-xs font-medium text-indigo-700">
                  Paquete encontrado ({matchedExisting.status}): datos de entrega pre-cargados automáticamente.
                </p>
              )}
            </div>
          </div>

          {/* PASO 3: DATOS DEL ENVÍO */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <span className="block text-xs font-bold tracking-wide text-slate-700">
              3. Datos reales del destinatario y entrega (completados por IA o manual)
            </span>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Destinatario
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Nombre y apellido"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Teléfono
                </label>
                <input
                  type="tel"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="11 5555-0000"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Dirección de entrega
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle, altura, piso/depto"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Localidad / Barrio
                </label>
                <input
                  type="text"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  placeholder="Palermo, CABA"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Código Postal
                </label>
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="C1414"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm uppercase text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Tipo de envío
                </label>
                <select
                  value={shippingType}
                  onChange={(e) => setShippingType(e.target.value as ShippingType)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                >
                  <option value="Flex">Flex</option>
                  <option value="E-commerce">E-commerce</option>
                  <option value="Particular">Particular</option>
                </select>
              </div>
            </div>
          </div>

          {/* Alerta clara si falta la tienda */}
          {!selectedStoreId && (
            <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>
                Seleccioná una tienda remitente obligatoria para confirmar este paquete.
              </span>
            </div>
          )}

          {/* CTA Confirmar */}
          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
            <button
              type="submit"
              className={`flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-colors whitespace-nowrap ${
                selectedStoreId
                  ? operationMode === 'collect' && !autoAssignOnCollect
                    ? 'bg-sky-700 text-white hover:bg-sky-800 active:scale-[0.99]'
                    : 'bg-indigo-700 text-white hover:bg-indigo-800 active:scale-[0.99]'
                  : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
              }`}
            >
              {operationMode === 'collect' ? (
                <PackageCheck className="h-4 w-4" />
              ) : (
                <PackagePlus className="h-4 w-4" />
              )}
              {submitButtonLabel}
            </button>
            <button
              type="button"
              onClick={onGoToRoute}
              className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Ver mi Hoja de Ruta
            </button>
          </div>
        </form>

        {/* Columna derecha: Paquetes en depósito (Colectados / Sin asignar) + Escaneados en esta sesión */}
        <div className="lg:col-span-5 space-y-5">
          {/* Paquetes en depósito */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {operationMode === 'assign'
                    ? 'Llegados al depósito (listos para asignar)'
                    : 'Pre-cargados y colectados en depósito'}
                </h3>
                <p className="text-xs text-slate-500">
                  Tocá &ldquo;Cargar QR&rdquo; para probar sin cámara física.
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-indigo-800 tabular-nums">
                {depotShipments.length} disp.
              </span>
            </div>

            {depotShipments.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500">
                No hay paquetes en depósito pendientes. Usá la cámara o &ldquo;Simular QR&rdquo; para cargar un nuevo código.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {depotShipments.slice(0, 6).map((item) => {
                  const store = stores.find((s) => s.id === item.storeId);
                  const collector = item.collectedByDriverId
                    ? drivers.find((d) => d.id === item.collectedByDriverId)
                    : null;
                  const statusStyle = STATUS_STYLES[item.status];
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {item.trackingCode}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
                          >
                            {item.status === 'Colectado' ? 'Colectado' : 'Sin asignar'}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-600">
                          {[item.address, item.locality].filter(Boolean).join(' · ') ||
                            'Sin dirección cargada (solo colecta QR)'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Tienda: <strong className="text-slate-700">{store?.name ?? 'Sin tienda'}</strong>
                          {collector ? ` · Colectó ${collector.name}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => loadCodeIntoForm(item.trackingCode, false)}
                        className="min-h-[38px] shrink-0 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 transition-colors whitespace-nowrap"
                      >
                        Cargar QR
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Movimientos registrados en esta sesión */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Escaneados en esta sesión
                </h3>
              </div>
              <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                {sessionItems.length}
              </span>
            </div>

            {sessionItems.length === 0 ? (
              <div className="py-6 text-center">
                <Truck className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-xs text-slate-500">
                  Los paquetes que colectes o asignes aparecerán aquí al instante con su tienda y estado.
                </p>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {sessionItems.map(({ shipment: s, actionLabel }) => {
                  const store = stores.find((st) => st.id === s.storeId);
                  return (
                    <div key={s.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {s.trackingCode}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {formatTimeOnly(s.assignedAt ?? s.collectedAt)}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-900 border border-indigo-200/80">
                          <StoreIcon className="h-3 w-3" />
                          {store?.name ?? 'Tienda'}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-600">
                          {actionLabel}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {lockStoreForBatch && selectedStore && (
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span className="flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-indigo-700" />
                  Lote activo:{' '}
                  <strong className="text-slate-900">{selectedStore.name}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleUnlockAndChangeStore}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:text-indigo-900"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Liberar
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
