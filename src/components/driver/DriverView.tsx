import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  MapPin,
  Package,
  Phone,
  QrCode,
  Route,
  Store as StoreIcon,
  Truck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DeliveryProof,
  Driver,
  Shipment,
  ShipmentStatus,
  Store,
} from '../../types/logistics';
import {
  buildGoogleMapsUrl,
  isPendingStatus,
  isProblemStatus,
  SHIPPING_TYPE_STYLES,
  STATUS_STYLES,
} from '../../utils/formatters';
import { ScanPackagePayload, AssignPackageView } from './AssignPackageView';
import { DeliveryStatusModal } from './DeliveryStatusModal';

type DriverTab = 'route' | 'assign';
type QuickFilter = 'all' | 'pending' | 'delivered' | 'problem';

interface DriverViewProps {
  driver: Driver;
  drivers: Driver[];
  stores: Store[];
  shipments: Shipment[];
  onProcessScannedPackage: (
    payload: ScanPackagePayload
  ) => { ok: boolean; error?: string; shipment?: Shipment };
  onUpdateStatus: (
    shipmentId: string,
    status: ShipmentStatus,
    proof?: DeliveryProof
  ) => void;
  onUnassign: (shipmentId: string) => void;
  onReorderRoute: (driverId: string, orderedShipmentIds: string[]) => void;
  onOptimizeByPostalCode: (driverId: string) => void;
}

export function DriverView({
  driver,
  drivers,
  stores,
  shipments,
  onProcessScannedPackage,
  onUpdateStatus,
  onUnassign,
  onReorderRoute,
  onOptimizeByPostalCode,
}: DriverViewProps) {
  const [activeTab, setActiveTab] = useState<DriverTab>('route');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [activeShipmentId, setActiveShipmentId] = useState<string | null>(null);

  const driverShipments = useMemo(() => {
    return shipments
      .filter((s) => s.driverId === driver.id)
      .sort((a, b) => a.routeOrder - b.routeOrder);
  }, [shipments, driver.id]);

  const stats = useMemo(() => {
    const total = driverShipments.length;
    const delivered = driverShipments.filter((s) => s.status === 'Entregado').length;
    const pending = driverShipments.filter((s) => isPendingStatus(s.status)).length;
    const problem = driverShipments.filter((s) => isProblemStatus(s.status)).length;
    return { total, delivered, pending, problem };
  }, [driverShipments]);

  const storesInRoute = useMemo(() => {
    const ids = new Set(driverShipments.map((s) => s.storeId).filter(Boolean));
    return stores.filter((st) => ids.has(st.id));
  }, [driverShipments, stores]);

  const filteredShipments = useMemo(() => {
    return driverShipments.filter((s) => {
      if (storeFilter !== 'all' && s.storeId !== storeFilter) return false;
      if (quickFilter === 'pending') return isPendingStatus(s.status);
      if (quickFilter === 'delivered') return s.status === 'Entregado';
      if (quickFilter === 'problem') return isProblemStatus(s.status);
      return true;
    });
  }, [driverShipments, storeFilter, quickFilter]);

  const activeShipment = useMemo(
    () => shipments.find((s) => s.id === activeShipmentId) ?? null,
    [shipments, activeShipmentId]
  );

  const handleMoveStop = (shipmentId: string, direction: -1 | 1) => {
    const ids = driverShipments.map((s) => s.id);
    const currentIndex = ids.indexOf(shipmentId);
    const targetIndex = currentIndex + direction;
    if (currentIndex === -1 || targetIndex < 0 || targetIndex >= ids.length) return;
    const nextIds = [...ids];
    const [moved] = nextIds.splice(currentIndex, 1);
    nextIds.splice(targetIndex, 0, moved);
    onReorderRoute(driver.id, nextIds);
  };

  return (
    <div className="mx-auto max-w-6xl px-3 pt-4 pb-24 sm:px-6 sm:pt-6 md:pb-10">
      {/* Encabezado Chofer + Tabs de escritorio */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            {driver.vehicle} · {driver.plate} · {driver.zone}
          </p>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            {activeTab === 'route' ? 'Hoja de Ruta del Día' : 'Colecta y Asignación QR'}
          </h1>
        </div>

        {/* Switch de sub-vistas en desktop/tablet */}
        <div className="hidden md:flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setActiveTab('route')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'route'
                ? 'bg-indigo-700 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Route className="h-4 w-4" />
            Hoja de Ruta
            <span
              className={`font-mono text-xs tabular-nums ${
                activeTab === 'route' ? 'text-indigo-200' : 'text-slate-400'
              }`}
            >
              ({stats.total})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('assign')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'assign'
                ? 'bg-indigo-700 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <QrCode className="h-4 w-4" />
            Colectar / Asignar
          </button>
        </div>
      </div>

      {/* Resumen Diario del Chofer (siempre visible y usable como filtro rápido) */}
      <div className="mb-5 grid grid-cols-4 gap-2 sm:gap-3">
        {(
          [
            {
              key: 'all' as QuickFilter,
              label: 'Asignados',
              value: stats.total,
              tone: 'text-slate-900',
              activeBorder: 'border-indigo-600 bg-indigo-50/50',
            },
            {
              key: 'delivered' as QuickFilter,
              label: 'Entregados',
              value: stats.delivered,
              tone: 'text-emerald-700',
              activeBorder: 'border-emerald-600 bg-emerald-50/50',
            },
            {
              key: 'pending' as QuickFilter,
              label: 'Pendientes',
              value: stats.pending,
              tone: 'text-indigo-700',
              activeBorder: 'border-indigo-600 bg-indigo-50/50',
            },
            {
              key: 'problem' as QuickFilter,
              label: 'No entreg.',
              value: stats.problem,
              tone: 'text-amber-700',
              activeBorder: 'border-amber-600 bg-amber-50/50',
            },
          ]
        ).map((item) => {
          const isActive = activeTab === 'route' && quickFilter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setActiveTab('route');
                setQuickFilter(item.key);
              }}
              className={`flex flex-col items-start rounded-2xl border p-3 text-left transition-all sm:px-4 sm:py-3.5 ${
                isActive
                  ? `${item.activeBorder} ring-1 ring-indigo-600/15`
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <span className="text-[11px] font-semibold text-slate-500 sm:text-xs">
                {item.label}
              </span>
              <span
                className={`mt-1 font-mono text-2xl font-bold tabular-nums sm:text-3xl ${item.tone}`}
              >
                {item.value}
              </span>
            </button>
          );
        })}
      </div>

      {activeTab === 'assign' ? (
        <AssignPackageView
          driver={driver}
          drivers={drivers}
          stores={stores}
          shipments={shipments}
          onProcessScannedPackage={onProcessScannedPackage}
          onGoToRoute={() => setActiveTab('route')}
        />
      ) : (
        <div className="space-y-4">
          {/* Barra de herramientas: Filtro por Tienda + Optimizar Ruta + Acción rápida Escanear */}
          <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
                <StoreIcon className="h-4 w-4 shrink-0 text-slate-400" />
                <select
                  aria-label="Filtrar por tienda"
                  value={storeFilter}
                  onChange={(e) => setStoreFilter(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none sm:w-52"
                >
                  <option value="all">Todas las tiendas ({storesInRoute.length})</option>
                  {storesInRoute.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>

              {(quickFilter !== 'all' || storeFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickFilter('all');
                    setStoreFilter('all');
                  }}
                  className="min-h-[42px] rounded-xl px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 whitespace-nowrap"
                >
                  Ver todos
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOptimizeByPostalCode(driver.id)}
                disabled={driverShipments.length < 2}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-45 sm:flex-initial whitespace-nowrap"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-indigo-700" />
                Ordenar por CP / Zona
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('assign')}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-800 whitespace-nowrap"
              >
                <QrCode className="h-3.5 w-3.5" />
                Escanear paquete
              </button>
            </div>
          </div>

          {/* Lista de paradas */}
          {filteredShipments.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center">
              <Package className="mx-auto h-10 w-10 text-slate-300" />
              <h3 className="mt-3 text-base font-bold text-slate-900">
                No hay paquetes para este filtro
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Escaneá nuevos paquetes desde &ldquo;Asignarme Paquetes&rdquo; o cambiá los filtros activos.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {(quickFilter !== 'all' || storeFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickFilter('all');
                      setStoreFilter('all');
                    }}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Limpiar filtros
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('assign')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-700 px-4 text-sm font-bold text-white hover:bg-indigo-800"
                >
                  <QrCode className="h-4 w-4" />
                  Asignarme Paquetes
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {filteredShipments.map((shipment) => {
                const store = stores.find((s) => s.id === shipment.storeId);
                const statusToken = STATUS_STYLES[shipment.status];
                const globalIndex = driverShipments.findIndex((s) => s.id === shipment.id);
                const hasAddress = Boolean(shipment.address.trim());
                const mapsUrl = hasAddress
                  ? buildGoogleMapsUrl(
                      shipment.address,
                      shipment.locality,
                      shipment.postalCode
                    )
                  : null;

                return (
                  <article
                    key={shipment.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
                  >
                    {/* Cabecera de tarjeta: Nº parada + Etiqueta destacada de Tienda + Estado */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 font-mono text-xs font-bold text-white tabular-nums">
                            {globalIndex + 1}
                          </span>
                          {/* Etiqueta destacada con el nombre de la tienda */}
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-950 truncate">
                            <StoreIcon className="h-3.5 w-3.5 shrink-0 text-indigo-700" />
                            <span className="truncate">{store?.name ?? 'Sin tienda'}</span>
                          </span>
                        </div>

                        <span
                          className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${statusToken.bg} ${statusToken.text} ${statusToken.border}`}
                        >
                          {statusToken.label}
                        </span>
                      </div>

                      {/* Cuerpo principal clickeable para gestionar estado */}
                      <button
                        type="button"
                        onClick={() => setActiveShipmentId(shipment.id)}
                        className="group mt-3 block w-full text-left focus-visible:outline-none"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p
                              className={`text-base font-extrabold transition-colors ${
                                hasAddress
                                  ? 'text-slate-900 group-hover:text-indigo-700'
                                  : 'text-slate-400 italic'
                              }`}
                            >
                              {shipment.address || 'Sin dirección cargada'}
                            </p>
                            {(shipment.locality || shipment.postalCode) && (
                              <p className="mt-0.5 text-sm font-medium text-slate-600">
                                {shipment.locality}
                                {shipment.postalCode && (
                                  <span className="font-mono text-xs font-semibold text-slate-500">
                                    {shipment.locality ? ' · ' : ''}CP {shipment.postalCode}
                                  </span>
                                )}
                              </p>
                            )}
                          </div>
                          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 group-hover:translate-x-0.5 group-hover:text-indigo-600 transition-all mt-0.5" />
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          {shipment.recipientName && (
                            <>
                              <span className="font-semibold text-slate-800">
                                {shipment.recipientName}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                            </>
                          )}
                          {shipment.recipientPhone && (
                            <>
                              <span className="inline-flex items-center gap-1 font-mono text-slate-600">
                                <Phone className="h-3 w-3 text-slate-400" />
                                {shipment.recipientPhone}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                            </>
                          )}
                          <span className="font-mono font-semibold text-slate-500">
                            {shipment.trackingCode}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${SHIPPING_TYPE_STYLES[shipment.shippingType]}`}
                          >
                            {shipment.shippingType}
                          </span>
                        </div>

                        {shipment.proof?.absentReason && (
                          <p className="mt-2.5 text-xs font-medium text-amber-800">
                            Motivo: {shipment.proof.absentReason}
                          </p>
                        )}
                        {shipment.status === 'Entregado' && shipment.proof?.receiverName && (
                          <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            Recibió {shipment.proof.receiverName}
                            {shipment.proof.receiverDni ? ` (DNI ${shipment.proof.receiverDni})` : ''}
                          </p>
                        )}
                      </button>
                    </div>

                    {/* Pie de acciones táctiles: Ordenar ↑/↓ + Google Maps + Gestionar entrega */}
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveStop(shipment.id, -1)}
                          disabled={globalIndex <= 0}
                          aria-label="Subir parada en la ruta"
                          title="Subir parada"
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveStop(shipment.id, 1)}
                          disabled={globalIndex >= driverShipments.length - 1}
                          aria-label="Bajar parada en la ruta"
                          title="Bajar parada"
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        {mapsUrl && (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
                          >
                            <MapPin className="h-3.5 w-3.5 text-indigo-700" />
                            Maps
                            <ExternalLink className="h-3 w-3 text-slate-400" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveShipmentId(shipment.id)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          Gestionar
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Navegación inferior fija SOLO en Mobile (Thumb Zone, altura compacta) */}
      <nav
        aria-label="Navegación de chofer"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden pb-safe"
      >
        <div className="grid grid-cols-2 h-15">
          <button
            type="button"
            onClick={() => setActiveTab('route')}
            className={`flex flex-col items-center justify-center gap-1 text-xs font-bold transition-colors ${
              activeTab === 'route' ? 'text-indigo-700' : 'text-slate-500'
            }`}
          >
            <Route className="h-5 w-5" />
            <span>Hoja de Ruta ({stats.total})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('assign')}
            className={`flex flex-col items-center justify-center gap-1 text-xs font-bold transition-colors ${
              activeTab === 'assign' ? 'text-indigo-700' : 'text-slate-500'
            }`}
          >
            <QrCode className="h-5 w-5" />
            <span>Colectar / Asignar</span>
          </button>
        </div>
      </nav>

      {/* Modal de gestión de entrega */}
      {activeShipment && (
        <DeliveryStatusModal
          shipment={activeShipment}
          store={stores.find((s) => s.id === activeShipment.storeId)}
          onClose={() => setActiveShipmentId(null)}
          onUpdateStatus={onUpdateStatus}
          onUnassign={onUnassign}
        />
      )}
    </div>
  );
}
