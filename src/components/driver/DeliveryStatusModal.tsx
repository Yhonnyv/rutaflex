import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  MapPin,
  Phone,
  Store as StoreIcon,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useState } from 'react';
import { buildSampleProofPhoto } from '../../data/seedData';
import { DeliveryProof, Shipment, ShipmentStatus, Store } from '../../types/logistics';
import {
  buildGoogleMapsUrl,
  compressImageFile,
  STATUS_STYLES,
} from '../../utils/formatters';

interface DeliveryStatusModalProps {
  shipment: Shipment;
  store: Store | undefined;
  onClose: () => void;
  onUpdateStatus: (
    shipmentId: string,
    status: ShipmentStatus,
    proof?: DeliveryProof
  ) => void;
  onUnassign: (shipmentId: string) => void;
}

const DRIVER_UPDATABLE_STATUSES: ShipmentStatus[] = [
  'En camino',
  'Entregado',
  'Visitado / Ausente',
  'Reprogramado',
  'Cancelado',
];

const ABSENT_REASONS = [
  'Nadie respondió al timbre ni al teléfono',
  'Dirección incorrecta o incompleta',
  'Local o edificio cerrado',
  'Destinatario rechazó el paquete',
  'Zona o calle inaccesible',
  'Otro motivo',
];

export function DeliveryStatusModal({
  shipment,
  store,
  onClose,
  onUpdateStatus,
  onUnassign,
}: DeliveryStatusModalProps) {
  const initialStatus: ShipmentStatus =
    shipment.status === 'Asignado' ||
    shipment.status === 'Sin asignar' ||
    shipment.status === 'Colectado'
      ? 'En camino'
      : shipment.status;

  const [status, setStatus] = useState<ShipmentStatus>(initialStatus);
  const [receiverName, setReceiverName] = useState(
    shipment.proof?.receiverName ?? shipment.recipientName
  );
  const [receiverDni, setReceiverDni] = useState(shipment.proof?.receiverDni ?? '');
  const [absentReason, setAbsentReason] = useState(
    shipment.proof?.absentReason ?? ''
  );
  const [notes, setNotes] = useState(shipment.proof?.notes ?? '');
  const [rescheduleDate, setRescheduleDate] = useState(
    shipment.proof?.rescheduleDate ?? ''
  );
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    shipment.proof?.photoDataUrl
  );
  const [photoLoading, setPhotoLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmUnassign, setConfirmUnassign] = useState(false);

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoLoading(true);
    setFormError('');
    try {
      const compressed = await compressImageFile(file);
      setPhotoDataUrl(compressed);
    } catch {
      setFormError('No se pudo procesar la imagen seleccionada. Probá con otro archivo.');
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleGenerateSamplePhoto = () => {
    const sample = buildSampleProofPhoto(
      shipment.trackingCode,
      store?.name ?? 'Tienda',
      shipment.recipientName,
      shipment.locality
    );
    setPhotoDataUrl(sample);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (status === 'Entregado' && !receiverName.trim()) {
      setFormError('Ingresá el nombre de la persona que recibió el paquete.');
      return;
    }

    if (status === 'Visitado / Ausente' && !absentReason.trim()) {
      setFormError('Seleccioná obligatoriamente un motivo de visita fallida / ausencia.');
      return;
    }

    const proof: DeliveryProof | undefined =
      status === 'En camino'
        ? undefined
        : {
            photoDataUrl,
            receiverName: status === 'Entregado' ? receiverName.trim() : undefined,
            receiverDni: status === 'Entregado' ? receiverDni.trim() || undefined : undefined,
            absentReason: status === 'Visitado / Ausente' ? absentReason.trim() : undefined,
            rescheduleDate: status === 'Reprogramado' ? rescheduleDate || undefined : undefined,
            notes: notes.trim() || undefined,
            recordedAt: new Date().toISOString(),
          };

    onUpdateStatus(shipment.id, status, proof);
    onClose();
  };

  const hasAddress = Boolean(shipment.address.trim());
  const mapsUrl = hasAddress
    ? buildGoogleMapsUrl(
        shipment.address,
        shipment.locality,
        shipment.postalCode
      )
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delivery-modal-title"
    >
      <div className="animate-sheet-up flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-xl sm:rounded-2xl">
        {/* Drag handle en mobile */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1.5 w-10 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-900">
                {shipment.trackingCode}
              </span>
              {store && (
                <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-900">
                  <StoreIcon className="h-3 w-3" />
                  {store.name}
                </span>
              )}
            </div>
            <h2
              id="delivery-modal-title"
              className="mt-1 truncate text-base font-bold text-slate-900"
            >
              {shipment.address || 'Sin dirección cargada'}
            </h2>
            <p className="text-xs text-slate-500">
              {[
                shipment.locality,
                shipment.postalCode ? `CP ${shipment.postalCode}` : '',
                shipment.recipientName,
              ]
                .filter(Boolean)
                .join(' · ') || 'Sin datos de destinatario'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Acciones rápidas de contacto y mapa */}
        {(mapsUrl || shipment.recipientPhone) && (
          <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-5 py-2.5">
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <MapPin className="h-3.5 w-3.5 text-indigo-700" />
                Abrir en Google Maps
                <ExternalLink className="h-3 w-3 text-slate-400" />
              </a>
            )}
            {shipment.recipientPhone && (
              <a
                href={`tel:${shipment.recipientPhone.replace(/\s+/g, '')}`}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <Phone className="h-3.5 w-3.5 text-slate-600" />
                {shipment.recipientPhone}
              </a>
            )}
          </div>
        )}

        {/* Cuerpo scrollable */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {/* Selector de Estado */}
            <div>
              <p className="mb-2 text-xs font-bold tracking-wide text-slate-700">
                Nuevo estado de entrega
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {DRIVER_UPDATABLE_STATUSES.map((st) => {
                  const selected = status === st;
                  const token = STATUS_STYLES[st];
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setStatus(st);
                        setFormError('');
                      }}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition-all text-center ${
                        selected
                          ? 'border-indigo-700 bg-indigo-700 text-white shadow-sm'
                          : `${token.bg} ${token.text} ${token.border} hover:brightness-95`
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Campos específicos según estado */}
            {status === 'Entregado' && (
              <div className="space-y-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                  <UserCheck className="h-4 w-4 text-emerald-700" />
                  Datos de recepción y comprobante
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nombre de quien recibe <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={receiverName}
                      onChange={(e) => setReceiverName(e.target.value)}
                      placeholder="Nombre y apellido"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      DNI de quien recibe
                    </label>
                    <input
                      type="text"
                      value={receiverDni}
                      onChange={(e) => setReceiverDni(e.target.value)}
                      placeholder="Ej: 35.812.409"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                    />
                  </div>
                </div>

                {/* Foto de comprobante */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Foto de comprobante de entrega
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors">
                      <Camera className="h-4 w-4 text-indigo-700" />
                      {photoLoading ? 'Procesando...' : 'Tomar / adjuntar foto'}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handlePhotoChange}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleGenerateSamplePhoto}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 transition-colors"
                    >
                      <ImagePlus className="h-4 w-4" />
                      Usar foto de prueba
                    </button>
                  </div>

                  {photoDataUrl && (
                    <div className="relative mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                      <img
                        src={photoDataUrl}
                        alt="Comprobante de entrega"
                        referrerPolicy="no-referrer"
                        className="max-h-44 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotoDataUrl(undefined)}
                        className="absolute top-2 right-2 rounded-lg bg-slate-900/80 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-900"
                      >
                        Quitar foto
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {status === 'Visitado / Ausente' && (
              <div className="space-y-3.5 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-800">
                    Motivo de visita fallida <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={absentReason}
                    onChange={(e) => {
                      setAbsentReason(e.target.value);
                      setFormError('');
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                  >
                    <option value="">Seleccioná un motivo...</option>
                    {ABSENT_REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Foto del frente / timbre (opcional)
                  </label>
                  <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                    <Camera className="h-4 w-4 text-amber-700" />
                    {photoLoading ? 'Procesando...' : 'Adjuntar foto opcional'}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoChange}
                      className="sr-only"
                    />
                  </label>
                  {photoDataUrl && (
                    <div className="relative mt-2.5 overflow-hidden rounded-xl border border-slate-200">
                      <img
                        src={photoDataUrl}
                        alt="Evidencia de visita"
                        referrerPolicy="no-referrer"
                        className="max-h-36 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotoDataUrl(undefined)}
                        className="absolute top-2 right-2 rounded-lg bg-slate-900/80 px-2 py-1 text-xs font-semibold text-white"
                      >
                        Quitar
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {status === 'Reprogramado' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nueva fecha sugerida (opcional)
                </label>
                <input
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
            )}

            {status !== 'En camino' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Observaciones
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Anotá detalles útiles (portería, horario acordado, motivo, etc.)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                />
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                {formError}
              </div>
            )}

            {/* Desasignación por escaneo erróneo */}
            <div className="border-t border-slate-100 pt-4">
              {!confirmUnassign ? (
                <button
                  type="button"
                  onClick={() => setConfirmUnassign(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:text-rose-900"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ¿Escaneaste este paquete por error? Liberar / desasignar
                </button>
              ) : (
                <div className="flex flex-col gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs font-semibold text-rose-900">
                    El paquete volverá a &ldquo;Sin asignar&rdquo; y quedará registrado en el historial.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmUnassign(false)}
                      className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUnassign(shipment.id);
                        onClose();
                      }}
                      className="min-h-[36px] rounded-lg bg-rose-700 px-3 text-xs font-bold text-white hover:bg-rose-800"
                    >
                      Sí, desasignar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer CTA */}
          <div className="flex items-center gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 text-sm font-bold text-white hover:bg-indigo-800 transition-colors"
            >
              <CheckCircle2 className="h-4 w-4" />
              Guardar estado ({status})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
