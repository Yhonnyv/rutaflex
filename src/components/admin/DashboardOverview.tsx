import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Package,
  Store as StoreIcon,
  Truck,
  Users,
} from 'lucide-react';
import { useMemo } from 'react';
import { Driver, Shipment, Store } from '../../types/logistics';
import { formatARS, isProblemStatus } from '../../utils/formatters';

interface DashboardOverviewProps {
  stores: Store[];
  drivers: Driver[];
  shipments: Shipment[];
  onNavigateSection: (section: 'shipments' | 'stores' | 'settlements') => void;
}

export function DashboardOverview({
  stores,
  drivers,
  shipments,
  onNavigateSection,
}: DashboardOverviewProps) {
  const kpis = useMemo(() => {
    const total = shipments.length;
    const delivered = shipments.filter((s) => s.status === 'Entregado').length;
    const inTransit = shipments.filter((s) => s.status === 'En camino').length;
    const assigned = shipments.filter((s) => s.status === 'Asignado').length;
    const collected = shipments.filter((s) => s.status === 'Colectado').length;
    const unassigned = shipments.filter((s) => s.status === 'Sin asignar').length;
    const problems = shipments.filter((s) => isProblemStatus(s.status)).length;
    const closedCount = delivered + problems;
    const effectivenessPct =
      total > 0 ? Math.round((delivered / total) * 100) : 0;
    const closedEffectivenessPct =
      closedCount > 0 ? Math.round((delivered / closedCount) * 100) : 0;

    return {
      total,
      delivered,
      inTransit,
      assigned,
      collected,
      unassigned,
      problems,
      effectivenessPct,
      closedEffectivenessPct,
    };
  }, [shipments]);

  const storeBreakdown = useMemo(() => {
    return stores
      .map((store) => {
        const list = shipments.filter((s) => s.storeId === store.id);
        const delivered = list.filter((s) => s.status === 'Entregado').length;
        const inRoute = list.filter(
          (s) => s.status === 'En camino' || s.status === 'Asignado'
        ).length;
        const problems = list.filter((s) => isProblemStatus(s.status)).length;
        const pct = list.length > 0 ? Math.round((delivered / list.length) * 100) : 0;
        const billable = delivered * store.ratePerShipment;
        return {
          store,
          total: list.length,
          delivered,
          inRoute,
          problems,
          pct,
          billable,
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [stores, shipments]);

  const driverBreakdown = useMemo(() => {
    return drivers
      .map((driver) => {
        const list = shipments.filter((s) => s.driverId === driver.id);
        const delivered = list.filter((s) => s.status === 'Entregado').length;
        const inTransit = list.filter((s) => s.status === 'En camino').length;
        const assigned = list.filter((s) => s.status === 'Asignado').length;
        const problems = list.filter((s) => isProblemStatus(s.status)).length;
        const pct = list.length > 0 ? Math.round((delivered / list.length) * 100) : 0;
        const payout = delivered * driver.ratePerDelivery;
        return {
          driver,
          total: list.length,
          delivered,
          inTransit,
          assigned,
          problems,
          pct,
          payout,
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [drivers, shipments]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            Torre de Control · Monitoreo en tiempo real
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Dashboard Operativo
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateSection('shipments')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Ver todos los envíos
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('settlements')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 text-xs font-bold text-white hover:bg-indigo-800 transition-colors whitespace-nowrap"
          >
            Ir a Liquidaciones
          </button>
        </div>
      </div>

      {/* KPIs principales */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Total de paquetes</span>
            <Package className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {kpis.total}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {kpis.collected} colectados · {kpis.assigned} asign. · {kpis.unassigned} sin asign.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Entregas efectivas</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
            {kpis.effectivenessPct}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {kpis.delivered} entregados ({kpis.closedEffectivenessPct}% s/ cerrados)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">En camino</span>
            <Truck className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-indigo-700 tabular-nums">
            {kpis.inTransit}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            +{kpis.assigned} en hoja de ruta por salir
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Con problemas</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-amber-700 tabular-nums">
            {kpis.problems}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Ausentes, reprogramados o cancelados
          </p>
        </div>
      </div>

      {/* Desgloses por Tienda y por Chofer */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Desglose por Tienda */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <StoreIcon className="h-4 w-4 text-indigo-700" />
              <h2 className="text-base font-bold text-slate-900">
                Desglose por Tienda
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('stores')}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 whitespace-nowrap"
            >
              Gestionar tiendas
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Tienda</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-3 py-2.5 text-right">Entreg.</th>
                  <th className="px-3 py-2.5 text-right">Prob.</th>
                  <th className="px-3 py-2.5 text-right">Efectiv.</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Facturable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {storeBreakdown.map((row) => (
                  <tr key={row.store.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pl-5 pr-3">
                      <p className="font-semibold text-slate-900">{row.store.name}</p>
                      <p className="text-xs text-slate-500">
                        {row.store.modality} · {formatARS(row.store.ratePerShipment)}/u
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {row.total}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                      {row.delivered}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-amber-700 tabular-nums">
                      {row.problems}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-slate-100 sm:block">
                          <div
                            className="h-full rounded-full bg-indigo-600"
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                          {row.pct}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {formatARS(row.billable)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Desglose por Chofer */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-700" />
              <h2 className="text-base font-bold text-slate-900">
                Desglose por Chofer
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('settlements')}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 whitespace-nowrap"
            >
              Liquidar choferes
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Chofer</th>
                  <th className="px-3 py-2.5 text-right">Asign.</th>
                  <th className="px-3 py-2.5 text-right">En cam.</th>
                  <th className="px-3 py-2.5 text-right">Entreg.</th>
                  <th className="px-3 py-2.5 text-right">Prob.</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">A pagar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {driverBreakdown.map((row) => (
                  <tr key={row.driver.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pl-5 pr-3">
                      <p className="font-semibold text-slate-900">{row.driver.name}</p>
                      <p className="text-xs text-slate-500">
                        {row.driver.vehicle} · {row.driver.plate}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {row.total}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-indigo-700 tabular-nums">
                      {row.inTransit}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                      {row.delivered}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-amber-700 tabular-nums">
                      {row.problems}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {formatARS(row.payout)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
