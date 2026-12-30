import {
  LayoutDashboard,
  Package,
  Store as StoreIcon,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import {
  Driver,
  SettlementRecord,
  Shipment,
  Store,
} from '../../types/logistics';
import { DashboardOverview } from './DashboardOverview';
import { SettlementsManager } from './SettlementsManager';
import { CreateShipmentValues, ShipmentsManager } from './ShipmentsManager';
import { StoreFormValues, StoresManager } from './StoresManager';

type AdminSection = 'dashboard' | 'shipments' | 'stores' | 'settlements';

interface AdminViewProps {
  stores: Store[];
  drivers: Driver[];
  shipments: Shipment[];
  settlements: SettlementRecord[];
  onCreateStore: (values: StoreFormValues) => void;
  onUpdateStore: (storeId: string, values: StoreFormValues) => void;
  onToggleStoreActive: (storeId: string) => void;
  onCreateShipment: (values: CreateShipmentValues) => { ok: boolean; error?: string };
  onImportSampleBatch: () => void;
  onReassignDriver: (shipmentId: string, newDriverId: string | null) => void;
  onSettleStore: (storeId: string) => void;
  onSettleDriver: (driverId: string) => void;
}

export function AdminView({
  stores,
  drivers,
  shipments,
  settlements,
  onCreateStore,
  onUpdateStore,
  onToggleStoreActive,
  onCreateShipment,
  onImportSampleBatch,
  onReassignDriver,
  onSettleStore,
  onSettleDriver,
}: AdminViewProps) {
  const [section, setSection] = useState<AdminSection>('dashboard');

  const navItems: Array<{
    id: AdminSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'shipments', label: 'Envíos', icon: Package, count: shipments.length },
    {
      id: 'stores',
      label: 'Tiendas',
      icon: StoreIcon,
      count: stores.filter((s) => s.active).length,
    },
    { id: 'settlements', label: 'Liquidaciones', icon: Wallet },
  ];

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col border-r border-slate-200 bg-white min-h-[calc(100vh-56px)] p-4">
        <p className="px-3 pb-2 text-xs font-semibold text-slate-400">
          Torre de Control
        </p>
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-50 text-indigo-900'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-indigo-700' : 'text-slate-400'}`}
                  />
                  {item.label}
                </span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'font-bold text-indigo-800' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
          <p className="font-bold text-slate-900">Flota activa AMBA</p>
          <p className="mt-1 tabular-nums">
            {drivers.length} choferes · {stores.filter((s) => s.active).length} tiendas activas
          </p>
        </div>
      </aside>

      {/* Navegación móvil/tablet para Administración */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 lg:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-indigo-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Viewport Principal */}
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        {section === 'dashboard' && (
          <DashboardOverview
            stores={stores}
            drivers={drivers}
            shipments={shipments}
            onNavigateSection={(next) => setSection(next)}
          />
        )}
        {section === 'shipments' && (
          <ShipmentsManager
            stores={stores}
            drivers={drivers}
            shipments={shipments}
            onCreateShipment={onCreateShipment}
            onImportSampleBatch={onImportSampleBatch}
            onReassignDriver={onReassignDriver}
          />
        )}
        {section === 'stores' && (
          <StoresManager
            stores={stores}
            shipments={shipments}
            onCreateStore={onCreateStore}
            onUpdateStore={onUpdateStore}
            onToggleActive={onToggleStoreActive}
          />
        )}
        {section === 'settlements' && (
          <SettlementsManager
            stores={stores}
            drivers={drivers}
            shipments={shipments}
            settlements={settlements}
            onSettleStore={onSettleStore}
            onSettleDriver={onSettleDriver}
          />
        )}
      </main>
    </div>
  );
}
