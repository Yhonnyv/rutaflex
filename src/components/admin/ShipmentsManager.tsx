import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Image as ImageIcon,
  MapPin,
  Plus,
  Search,
  Store as StoreIcon,
  Truck,
  X,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import {
  Driver,
  Shipment,
  ShipmentStatus,
  ShippingType,
  Store,
} from '../../types/logistics';
import {
  buildGoogleMapsUrl,
  formatDateTime,
  formatShortDate,
  getTodayISO,
  SHIPPING_TYPE_STYLES,
  STATUS_STYLES,
} from '../../utils/formatters';
import { StoreSearchSelect } from '../StoreSearchSelect';

export interface CreateShipmentValues {
  trackingCode: string;
  storeId: string;
  driverId: string | null;
  recipientName: string;
  recipientPhone: string;
  address: string;
  locality: string;
  postalCode: string;
  shippingType: ShippingType;
  scheduledDate: string;
}

interface ShipmentsManagerProps {
  stores: Store[];
  drivers: Driver[];
  shipments: Shipment[];
  onCreateShipment: (values: CreateShipmentValues) => { ok: boolean; error?: string };
  onImportSampleBatch: () => void;
  onReassignDriver: (shipmentId: string, newDriverId: string | null) => void;
}

const ALL_STATUSES: ShipmentStatus[] = [
  'Sin asignar',
  'Colectado',
  'Asignado',
  'En camino',
  'Entregado',
  'Visitado / Ausente',
  'Reprogramado',
  'Cancelado',
];

export function ShipmentsManager({
  stores,
  drivers,
  shipments,
  onCreateShipment,
  onImportSampleBatch,
  onReassignDriver,
}: ShipmentsManagerProps) {
  const [search, setSearch] = useState('');
  const [storeFilter, setStoreFilter] = useState('all');
  const [driverFilter, setDriverFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState('');

  const [detailShipmentId, setDetailShipmentId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  // Modal de creación manual
  const [createOpen, setCreateOpen] = useState(false);
  const [trackingCode, setTrackingCode] = useState('');
  const [storeId, setStoreId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [address, setAddress] = useState('');
  const [locality, setLocality] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [shippingType, setShippingType] = useState<ShippingType>('Flex');
  const [scheduledDate, setScheduledDate] = useState(getTodayISO());
  const [formError, setFormError] = useState('');

  const filteredShipments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shipments
      .filter((s) => {
        if (storeFilter !== 'all' && s.storeId !== storeFilter) return false;
        if (driverFilter === 'unassigned' && s.driverId !== null) return false;
        if (
          driverFilter !== 'all' &&
          driverFilter !== 'unassigned' &&
          s.driverId !== driverFilter
        ) {
          return false;
        }
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (dateFilter && s.scheduledDate !== dateFilter) return false;
        if (q) {
          const storeName =
            stores.find((st) => st.id === s.storeId)?.name.toLowerCase() ?? '';
          const driverName =
            drivers.find((d) => d.id === s.driverId)?.name.toLowerCase() ?? '';
          const hay = [
            s.trackingCode,
            s.recipientName,
            s.address,
            s.locality,
            s.postalCode,
            storeName,
            driverName,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [
    shipments,
    search,
    storeFilter,
    driverFilter,
    statusFilter,
    dateFilter,
    stores,
    drivers,
  ]);

  const detailShipment = useMemo(
    () => shipments.find((s) => s.id === detailShipmentId) ?? null,
    [shipments, detailShipmentId]
  );

  const openCreateModal = () => {
    const randomNum = Math.floor(100000 + Math.random() * 899999);
    setTrackingCode(`FLX-${randomNum}`);
    setStoreId(stores.find((s) => s.active)?.id ?? '');
    setDriverId('');
    setRecipientName('');
    setRecipientPhone('');
    setAddress('');
    setLocality('');
    setPostalCode('');
    setShippingType('Flex');
    setScheduledDate(getTodayISO());
    setFormError('');
    setCreateOpen(true);
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!storeId) {
      setFormError('Debés seleccionar la tienda remitente del envío.');
      return;
    }
    if (!trackingCode.trim()) {
      setFormError('Ingresá un código de seguimiento.');
      return;
    }
    if (!recipientName.trim() || !address.trim() || !locality.trim()) {
      setFormError('Completá destinatario, dirección y localidad.');
      return;
    }

    const res = onCreateShipment({
      trackingCode: trackingCode.trim().toUpperCase(),
      storeId,
      driverId: driverId || null,
      recipientName: recipientName.trim(),
      recipientPhone: recipientPhone.trim(),
      address: address.trim(),
      locality: locality.trim(),
      postalCode: postalCode.trim().toUpperCase(),
      shippingType,
      scheduledDate: scheduledDate || getTodayISO(),
    });

    if (!res.ok) {
      setFormError(res.error ?? 'No se pudo crear el envío.');
      return;
    }
    setCreateOpen(false);
  };

  const hasFilters =
    Boolean(search) ||
    storeFilter !== 'all' ||
    driverFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(dateFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            Monitoreo, reasignaciones, carga masiva e historial fotográfico
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Gestión de Envíos
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onImportSampleBatch}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            Importar lote ejemplo (Excel)
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-indigo-700 px-4 text-xs font-bold text-white hover:bg-indigo-800 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Cargar paquete
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código, destinatario, dirección o CP..."
              className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filtrar por tienda"
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
          >
            <option value="all">Todas las tiendas</option>
            {stores.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por chofer"
            value={driverFilter}
            onChange={(e) => setDriverFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
          >
            <option value="all">Todos los choferes</option>
            <option value="unassigned">Sin chofer asignado</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filtrar por estado"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              <option value="all">Todos los estados</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <label htmlFor="date-filter" className="text-xs font-semibold text-slate-600">
              Fecha:
            </label>
            <input
              id="date-filter"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-mono text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
            />
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStoreFilter('all');
                  setDriverFilter('all');
                  setStatusFilter('all');
                  setDateFilter('');
                }}
                className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 ml-1"
              >
                Limpiar filtros
              </button>
            )}
          </div>
          <p className="font-mono text-xs text-slate-500 tabular-nums">
            Mostrando <strong className="text-slate-900">{filteredShipments.length}</strong> de{' '}
            {shipments.length} envíos
          </p>
        </div>
      </div>

      {/* Tabla principal */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <th className="py-3 pl-5 pr-3">Código / Tipo</th>
                <th className="px-3 py-3">Tienda</th>
                <th className="px-3 py-3">Destino / Destinatario</th>
                <th className="px-3 py-3">Chofer asignado</th>
                <th className="px-3 py-3">Estado</th>
                <th className="px-3 py-3">Fecha</th>
                <th className="py-3 pl-3 pr-5 text-right">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {filteredShipments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">
                    No hay envíos que coincidan con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredShipments.map((s) => {
                  const store = stores.find((st) => st.id === s.storeId);
                  const statusToken = STATUS_STYLES[s.status];

                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-bold text-slate-900">
                          {s.trackingCode}
                        </p>
                        <span
                          className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${SHIPPING_TYPE_STYLES[s.shippingType]}`}
                        >
                          {s.shippingType}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-950">
                          <StoreIcon className="h-3 w-3 text-indigo-700" />
                          {store?.name ?? 'Sin tienda'}
                        </span>
                      </td>
                      <td className="px-3 py-3 max-w-xs">
                        <p className="truncate font-semibold text-slate-900">
                          {s.address || 'Sin dirección cargada'}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {[
                            s.locality,
                            s.postalCode ? `(${s.postalCode})` : '',
                            s.recipientName,
                          ]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </p>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <select
                          aria-label={`Reasignar chofer para ${s.trackingCode}`}
                          value={s.driverId ?? ''}
                          onChange={(e) =>
                            onReassignDriver(s.id, e.target.value || null)
                          }
                          className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:border-slate-300 focus:border-indigo-600 focus:outline-none"
                        >
                          <option value="">Sin asignar</option>
                          {drivers.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-bold ${statusToken.bg} ${statusToken.text} ${statusToken.border}`}
                          >
                            {statusToken.label}
                          </span>
                          {s.proof?.photoDataUrl && (
                            <span
                              title="Tiene foto de comprobante"
                              className="text-emerald-700"
                            >
                              <ImageIcon className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap font-mono text-xs text-slate-500 tabular-nums">
                        {formatShortDate(s.scheduledDate)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailShipmentId(s.id)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Ver
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Detalle de Envío (Historial + Foto + Reasignación) */}
      {detailShipment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shipment-detail-title"
        >
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    id="shipment-detail-title"
                    className="font-mono text-base font-bold text-slate-900"
                  >
                    {detailShipment.trackingCode}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-bold ${STATUS_STYLES[detailShipment.status].bg} ${STATUS_STYLES[detailShipment.status].text} ${STATUS_STYLES[detailShipment.status].border}`}
                  >
                    {detailShipment.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Tienda:{' '}
                  <strong className="text-slate-900">
                    {stores.find((st) => st.id === detailShipment.storeId)?.name ?? 'Sin tienda'}
                  </strong>{' '}
                  · {detailShipment.shippingType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailShipmentId(null)}
                aria-label="Cerrar detalle"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {/* Destino y destinatario */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                <p className="text-sm font-bold text-slate-900">
                  {detailShipment.address || 'Sin dirección cargada'}
                </p>
                {(detailShipment.locality || detailShipment.postalCode) && (
                  <p className="text-xs text-slate-600">
                    {[
                      detailShipment.locality,
                      detailShipment.postalCode ? `CP ${detailShipment.postalCode}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                {(detailShipment.recipientName || detailShipment.recipientPhone) && (
                  <p className="text-xs text-slate-700">
                    Destinatario:{' '}
                    <strong>{detailShipment.recipientName || 'Sin nombre'}</strong>
                    {detailShipment.recipientPhone && (
                      <>
                        {' · '}
                        <span className="font-mono">{detailShipment.recipientPhone}</span>
                      </>
                    )}
                  </p>
                )}
                {detailShipment.address && (
                  <a
                    href={buildGoogleMapsUrl(
                      detailShipment.address,
                      detailShipment.locality,
                      detailShipment.postalCode
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 hover:text-indigo-900"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Abrir ubicación en Google Maps
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              {/* Reasignación rápida de chofer */}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Truck className="h-3.5 w-3.5 text-indigo-700" />
                  Chofer asignado (podés reasignar aquí)
                </label>
                <select
                  value={detailShipment.driverId ?? ''}
                  onChange={(e) =>
                    onReassignDriver(detailShipment.id, e.target.value || null)
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none"
                >
                  <option value="">Sin asignar</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.zone})
                    </option>
                  ))}
                </select>
              </div>

              {/* Comprobante / Evidencia de entrega */}
              {detailShipment.proof && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-bold text-slate-800">
                    Registro de entrega / visita
                  </p>
                  {detailShipment.proof.receiverName && (
                    <p className="text-xs text-slate-700">
                      Recibió: <strong>{detailShipment.proof.receiverName}</strong>
                      {detailShipment.proof.receiverDni
                        ? ` · DNI ${detailShipment.proof.receiverDni}`
                        : ''}
                    </p>
                  )}
                  {detailShipment.proof.absentReason && (
                    <p className="text-xs font-semibold text-amber-800">
                      Motivo ausencia: {detailShipment.proof.absentReason}
                    </p>
                  )}
                  {detailShipment.proof.notes && (
                    <p className="text-xs text-slate-600">
                      Obs.: {detailShipment.proof.notes}
                    </p>
                  )}
                  {detailShipment.proof.photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxPhoto(detailShipment.proof!.photoDataUrl!)}
                      className="group relative block w-full overflow-hidden rounded-xl border border-slate-200"
                    >
                      <img
                        src={detailShipment.proof.photoDataUrl}
                        alt={`Comprobante de ${detailShipment.trackingCode}`}
                        referrerPolicy="no-referrer"
                        className="max-h-48 w-full object-cover transition-transform group-hover:scale-[1.02]"
                      />
                      <span className="absolute right-2 bottom-2 rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-white">
                        Ampliar foto
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Historial de movimientos */}
              <div>
                <h3 className="mb-3 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  Historial de movimientos ({detailShipment.history.length})
                </h3>
                <ol className="space-y-3 border-l border-slate-200 pl-4 ml-1.5">
                  {[...detailShipment.history].reverse().map((ev) => (
                    <li key={ev.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-600" />
                      <p className="text-xs font-bold text-slate-900">{ev.action}</p>
                      <p className="text-[11px] text-slate-500">
                        {ev.actor} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatDateTime(ev.timestamp)}
                        </span>
                      </p>
                      {ev.note && (
                        <p className="mt-0.5 text-xs text-slate-600">{ev.note}</p>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-5 py-3.5 text-right">
              <button
                type="button"
                onClick={() => setDetailShipmentId(null)}
                className="min-h-[40px] rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox de foto */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="relative max-w-3xl overflow-hidden rounded-2xl bg-white p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Cerrar foto"
              className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/80 text-white hover:bg-slate-950"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxPhoto}
              alt="Foto comprobante ampliada"
              referrerPolicy="no-referrer"
              className="max-h-[82vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Modal Carga Manual de Paquete */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-shipment-title"
        >
          <div className="animate-sheet-up flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 id="create-shipment-title" className="text-base font-bold text-slate-900">
                Cargar nuevo paquete
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Cerrar"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="flex-1 space-y-3.5 overflow-y-auto p-5">
              <StoreSearchSelect
                stores={stores}
                value={storeId}
                onChange={(id) => {
                  setStoreId(id);
                  setFormError('');
                }}
                label="Tienda remitente"
                required
                showRate
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Código de envío <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={trackingCode}
                    onChange={(e) => setTrackingCode(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 font-mono text-sm uppercase text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tipo de envío
                  </label>
                  <select
                    value={shippingType}
                    onChange={(e) => setShippingType(e.target.value as ShippingType)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  >
                    <option value="Flex">Flex</option>
                    <option value="E-commerce">E-commerce</option>
                    <option value="Particular">Particular</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Destinatario <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Nombre y apellido"
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Teléfono
                  </label>
                  <input
                    type="tel"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="11 5555-0000"
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Dirección <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ej: Av. Santa Fe 2910, Piso 3 B"
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Localidad / Barrio <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    placeholder="Palermo, CABA"
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    CP
                  </label>
                  <input
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="C1425"
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 font-mono text-sm uppercase text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Chofer (opcional)
                  </label>
                  <select
                    value={driverId}
                    onChange={(e) => setDriverId(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  >
                    <option value="">Dejar sin asignar</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Fecha programada
                  </label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              {formError && (
                <p className="text-xs font-semibold text-rose-600" role="alert">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-indigo-700 px-4 text-sm font-bold text-white hover:bg-indigo-800"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Guardar envío
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
