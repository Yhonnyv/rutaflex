import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Receipt,
  Store as StoreIcon,
  Truck,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Driver,
  SettlementRecord,
  Shipment,
  Store,
} from '../../types/logistics';
import {
  downloadCsv,
  formatARS,
  formatDateTime,
  getTodayISO,
} from '../../utils/formatters';

interface SettlementsManagerProps {
  stores: Store[];
  drivers: Driver[];
  shipments: Shipment[];
  settlements: SettlementRecord[];
  onSettleStore: (storeId: string) => void;
  onSettleDriver: (driverId: string) => void;
}

type SettlementTab = 'stores' | 'drivers';

export function SettlementsManager({
  stores,
  drivers,
  shipments,
  settlements,
  onSettleStore,
  onSettleDriver,
}: SettlementsManagerProps) {
  const [tab, setTab] = useState<SettlementTab>('stores');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Pendientes a cobrar por Tienda (entregados y storeSettled === false)
  const storeBatches = useMemo(() => {
    return stores
      .map((store) => {
        const pendingShipments = shipments.filter(
          (s) =>
            s.storeId === store.id &&
            s.status === 'Entregado' &&
            !s.storeSettled
        );
        const total = pendingShipments.length * store.ratePerShipment;
        return {
          store,
          shipments: pendingShipments,
          total,
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [stores, shipments]);

  // Pendientes a pagar por Chofer (entregados y driverSettled === false)
  const driverBatches = useMemo(() => {
    return drivers
      .map((driver) => {
        const pendingShipments = shipments.filter(
          (s) =>
            s.driverId === driver.id &&
            s.status === 'Entregado' &&
            !s.driverSettled
        );
        const total = pendingShipments.length * driver.ratePerDelivery;
        return {
          driver,
          shipments: pendingShipments,
          total,
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [drivers, shipments]);

  const totals = useMemo(() => {
    const pendingReceivable = storeBatches.reduce((acc, b) => acc + b.total, 0);
    const pendingPayable = driverBatches.reduce((acc, b) => acc + b.total, 0);
    const collectedTotal = settlements
      .filter((s) => s.type === 'store')
      .reduce((acc, s) => acc + s.totalAmount, 0);
    const paidTotal = settlements
      .filter((s) => s.type === 'driver')
      .reduce((acc, s) => acc + s.totalAmount, 0);
    return { pendingReceivable, pendingPayable, collectedTotal, paidTotal };
  }, [storeBatches, driverBatches, settlements]);

  const filteredHistory = useMemo(
    () =>
      settlements
        .filter((s) => (tab === 'stores' ? s.type === 'store' : s.type === 'driver'))
        .sort(
          (a, b) =>
            new Date(b.settledAt).getTime() - new Date(a.settledAt).getTime()
        ),
    [settlements, tab]
  );

  const handleExportCsv = () => {
    const today = getTodayISO();
    if (tab === 'stores') {
      const headers = [
        'Tienda',
        'Modalidad',
        'Paquetes Entregados Pendientes',
        'Tarifa Unitaria (ARS)',
        'Total a Cobrar (ARS)',
        'Códigos Incluidos',
      ];
      const rows = storeBatches.map((b) => [
        b.store.name,
        b.store.modality,
        b.shipments.length,
        b.store.ratePerShipment,
        b.total,
        b.shipments.map((s) => s.trackingCode).join(' | '),
      ]);
      downloadCsv(`liquidacion_tiendas_${today}.csv`, headers, rows);
    } else {
      const headers = [
        'Chofer',
        'Vehículo',
        'Código Envío',
        'Tienda Remitente',
        'Localidad',
        'Tarifa Chofer (ARS)',
        'Estado Pago',
      ];
      const rows: (string | number)[][] = [];
      driverBatches.forEach((b) => {
        b.shipments.forEach((s) => {
          const storeName =
            stores.find((st) => st.id === s.storeId)?.name ?? 'Sin tienda';
          rows.push([
            b.driver.name,
            `${b.driver.vehicle} (${b.driver.plate})`,
            s.trackingCode,
            storeName,
            s.locality,
            b.driver.ratePerDelivery,
            'Pendiente de pago',
          ]);
        });
      });
      if (rows.length === 0) {
        driverBatches.forEach((b) => {
          rows.push([
            b.driver.name,
            `${b.driver.vehicle} (${b.driver.plate})`,
            '—',
            '—',
            '—',
            b.driver.ratePerDelivery,
            'Sin paquetes pendientes',
          ]);
        });
      }
      downloadCsv(`liquidacion_choferes_${today}.csv`, headers, rows);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            Control financiero por tienda remitente y pagos a choferes sin duplicaciones
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Liquidaciones
          </h1>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          <Download className="h-4 w-4 text-indigo-700" />
          Exportar CSV ({tab === 'stores' ? 'Tiendas' : 'Choferes'})
        </button>
      </div>

      {/* KPIs Financieros */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Pendiente a cobrar</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-indigo-800 tabular-nums">
            {formatARS(totals.pendingReceivable)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Entregados sin facturar</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Cobrado a tiendas</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {formatARS(totals.collectedTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Lotes cerrados</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Pendiente a pagar</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {formatARS(totals.pendingPayable)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Entregas de choferes</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Pagado a choferes</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatARS(totals.paidTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Liquidaciones pagas</p>
        </div>
      </div>

      {/* Selector de Módulo: Tiendas vs Choferes */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
        <button
          type="button"
          onClick={() => {
            setTab('stores');
            setExpandedId(null);
          }}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-sm font-bold transition-colors whitespace-nowrap ${
            tab === 'stores'
              ? 'bg-indigo-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Receipt className="h-4 w-4" />
          A cobrar a Tiendas
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('drivers');
            const firstWithPending = driverBatches.find((b) => b.shipments.length > 0);
            setExpandedId(firstWithPending ? firstWithPending.driver.id : null);
          }}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-sm font-bold transition-colors whitespace-nowrap ${
            tab === 'drivers'
              ? 'bg-indigo-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Wallet className="h-4 w-4" />
          A pagar a Choferes
        </button>
      </div>

      {/* Contenido de Liquidación */}
      {tab === 'stores' ? (
        <div className="space-y-3">
          {storeBatches.map(({ store, shipments: list, total }) => {
            const isExpanded = expandedId === store.id;
            return (
              <div
                key={store.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                      <StoreIcon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-slate-900">
                        {store.name}
                      </h3>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {list.length} paquete{list.length === 1 ? '' : 's'} entregado
                        {list.length === 1 ? '' : 's'} pendiente
                        {list.length === 1 ? '' : 's'} · Tarifa {formatARS(store.ratePerShipment)}/envío
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] font-semibold text-slate-500">Total a cobrar</p>
                      <p className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                        {formatARS(total)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {list.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : store.id)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Detalle
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={list.length === 0}
                        onClick={() => onSettleStore(store.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Marcar Cobrado
                      </button>
                    </div>
                  </div>
                </div>

                {isExpanded && list.length > 0 && (
                  <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="text-slate-500">
                          <th className="py-1.5 font-semibold">Código</th>
                          <th className="py-1.5 font-semibold">Destinatario / Localidad</th>
                          <th className="py-1.5 font-semibold">Chofer</th>
                          <th className="py-1.5 text-right font-semibold">Importe</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70">
                        {list.map((s) => {
                          const drv = drivers.find((d) => d.id === s.driverId);
                          return (
                            <tr key={s.id}>
                              <td className="py-2 font-mono font-bold text-slate-800">
                                {s.trackingCode}
                              </td>
                              <td className="py-2 text-slate-700">
                                {s.recipientName} · {s.locality}
                              </td>
                              <td className="py-2 text-slate-600">{drv?.name ?? '—'}</td>
                              <td className="py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                {formatARS(store.ratePerShipment)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {driverBatches.map(({ driver, shipments: list, total }) => {
            const isExpanded = expandedId === driver.id;
            return (
              <div
                key={driver.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                      <Truck className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-slate-900">
                        {driver.name}
                      </h3>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {list.length} entrega{list.length === 1 ? '' : 's'} pendiente
                        {list.length === 1 ? '' : 's'} de pago · Tarifa chofer{' '}
                        {formatARS(driver.ratePerDelivery)}/entrega
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] font-semibold text-slate-500">Total a pagar</p>
                      <p className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                        {formatARS(total)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {list.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? '__none__' : driver.id)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Ver por tienda
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={list.length === 0}
                        onClick={() => onSettleDriver(driver.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 text-xs font-bold text-white hover:bg-indigo-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Marcar Pagado
                      </button>
                    </div>
                  </div>
                </div>

                {/* Detalle obligatorio indicando a qué TIENDA pertenecía cada envío */}
                {isExpanded && list.length > 0 && (
                  <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="text-slate-500">
                          <th className="py-1.5 font-semibold">Código</th>
                          <th className="py-1.5 font-semibold">Tienda remitente</th>
                          <th className="py-1.5 font-semibold">Localidad</th>
                          <th className="py-1.5 text-right font-semibold">Pago chofer</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70">
                        {list.map((s) => {
                          const store = stores.find((st) => st.id === s.storeId);
                          return (
                            <tr key={s.id}>
                              <td className="py-2 font-mono font-bold text-slate-800">
                                {s.trackingCode}
                              </td>
                              <td className="py-2">
                                <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-950">
                                  <StoreIcon className="h-3 w-3 text-indigo-700" />
                                  {store?.name ?? 'Sin tienda'}
                                </span>
                              </td>
                              <td className="py-2 text-slate-600">{s.locality}</td>
                              <td className="py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                {formatARS(driver.ratePerDelivery)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Historial de Lotes Cerrados */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">
            Historial de {tab === 'stores' ? 'lotes cobrados a Tiendas' : 'pagos realizados a Choferes'}
          </h2>
        </div>

        {filteredHistory.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-slate-500">
            Todavía no hay liquidaciones cerradas en esta categoría. Cuando marques un lote como{' '}
            {tab === 'stores' ? 'Cobrado' : 'Pagado'}, aparecerá aquí para evitar duplicaciones.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Fecha y hora</th>
                  <th className="px-3 py-2.5">{tab === 'stores' ? 'Tienda' : 'Chofer'}</th>
                  <th className="px-3 py-2.5 text-right">Paquetes</th>
                  <th className="px-3 py-2.5 text-right">Tarifa unit.</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Total liquidado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map((rec) => (
                  <tr key={rec.id}>
                    <td className="py-3 pl-5 pr-3 font-mono text-xs text-slate-500 tabular-nums">
                      {formatDateTime(rec.settledAt)}
                    </td>
                    <td className="px-3 py-3 font-bold text-slate-900">{rec.entityName}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {rec.packageCount}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums">
                      {formatARS(rec.unitRate)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                      {formatARS(rec.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
