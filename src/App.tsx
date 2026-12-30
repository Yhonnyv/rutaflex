/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Cloud,
  CloudOff,
  RotateCcw,
  ShieldCheck,
  Truck,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminView } from './components/admin/AdminView';
import { CreateShipmentValues } from './components/admin/ShipmentsManager';
import { StoreFormValues } from './components/admin/StoresManager';
import { ScanPackagePayload } from './components/driver/AssignPackageView';
import { DriverView } from './components/driver/DriverView';
import { ToastContainer } from './components/ToastContainer';
import { createSeedData } from './data/seedData';
import {
  fetchCloudState,
  insertCloudSettlement,
  isCloudEnabled,
  replaceAllCloudState,
  seedCloudIfEmpty,
  subscribeCloudChanges,
  upsertCloudShipment,
  upsertCloudShipments,
  upsertCloudStore,
} from './services/logisticsSync';
import {
  DeliveryProof,
  LogisticsState,
  SettlementRecord,
  Shipment,
  ShipmentStatus,
  Store,
  ToastMessage,
  UserRole,
} from './types/logistics';
import { createId, formatARS, getTodayISO } from './utils/formatters';

const STORAGE_KEY = 'rutaflex_logistics_v1';

function loadInitialState(): LogisticsState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LogisticsState;
      if (
        Array.isArray(parsed.stores) &&
        Array.isArray(parsed.drivers) &&
        Array.isArray(parsed.shipments) &&
        Array.isArray(parsed.settlements) &&
        parsed.drivers.length > 0
      ) {
        return parsed;
      }
    }
  } catch {
    // Fallback a datos de prueba
  }
  return createSeedData();
}

export default function App() {
  const [state, setState] = useState<LogisticsState>(loadInitialState);
  const [role, setRole] = useState<UserRole>('driver');
  const [activeDriverId, setActiveDriverId] = useState<string>(
    () => loadInitialState().drivers[0]?.id ?? 'drv-martin'
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);

  // Carga inicial y suscripción en tiempo real a Supabase (si está configurado)
  useEffect(() => {
    if (!isCloudEnabled) return;
    let active = true;

    const syncFromCloud = async (seedIfNeeded = false) => {
      const remote = await fetchCloudState();
      if (!active || !remote) return;

      if (seedIfNeeded && remote.drivers.length === 0 && remote.stores.length === 0) {
        const seed = createSeedData();
        await seedCloudIfEmpty(seed);
        if (!active) return;
        setState(seed);
        setActiveDriverId((prev) =>
          seed.drivers.some((d) => d.id === prev) ? prev : seed.drivers[0]?.id ?? 'drv-martin'
        );
      } else if (remote.drivers.length > 0) {
        setState(remote);
        setActiveDriverId((prev) =>
          remote.drivers.some((d) => d.id === prev)
            ? prev
            : remote.drivers[0]?.id ?? 'drv-martin'
        );
      }
      setCloudSynced(true);
    };

    void syncFromCloud(true);
    const unsubscribe = subscribeCloudChanges(() => {
      void syncFromCloud(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Persistencia automática en localStorage (respaldo offline / modo local)
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Si se supera la cuota de localStorage, mantener estado en memoria
    }
  }, [state]);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = createId('toast');
      setToasts((prev) => [{ id, type, title, description }, ...prev].slice(0, 4));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const activeDriver =
    state.drivers.find((d) => d.id === activeDriverId) ?? state.drivers[0];

  // --- ACCIONES DEL CHOFER: COLECTA (con autoasignación opcional) y ASIGNACIÓN DESDE DEPÓSITO ---
  const handleProcessScannedPackage = useCallback(
    (payload: ScanPackagePayload) => {
      const store = state.stores.find((s) => s.id === payload.storeId);
      if (!store) {
        return {
          ok: false,
          error: 'Debés seleccionar una tienda válida antes de confirmar.',
        };
      }

      const now = new Date().toISOString();
      const normalizedCode = payload.trackingCode.trim().toUpperCase();
      const existing = state.shipments.find(
        (s) => s.trackingCode.toUpperCase() === normalizedCode
      );

      const shouldAssignToDriver =
        payload.mode === 'assign' ||
        (payload.mode === 'collect' && payload.autoAssignOnCollect);

      const driverCurrentCount = state.shipments.filter(
        (s) => s.driverId === activeDriver.id
      ).length;

      const targetStatus: ShipmentStatus = shouldAssignToDriver
        ? existing?.status === 'Entregado'
          ? 'Entregado'
          : 'Asignado'
        : 'Colectado';

      const historyAction =
        payload.mode === 'collect'
          ? payload.autoAssignOnCollect
            ? `Colectado en ${store.name} y asignado automáticamente a ${activeDriver.name}`
            : `Colectado en ${store.name} por ${activeDriver.name} (enviado a depósito)`
          : `Escaneado en depósito y asignado a ${activeDriver.name} (Tienda: ${store.name})`;

      let updatedShipment: Shipment;

      if (existing) {
        updatedShipment = {
          ...existing,
          storeId: store.id,
          collectedByDriverId:
            payload.mode === 'collect'
              ? activeDriver.id
              : existing.collectedByDriverId ?? null,
          collectedAt:
            payload.mode === 'collect' ? now : existing.collectedAt ?? null,
          driverId: shouldAssignToDriver ? activeDriver.id : null,
          assignedAt: shouldAssignToDriver ? now : null,
          recipientName: payload.recipientName || existing.recipientName,
          recipientPhone: payload.recipientPhone || existing.recipientPhone,
          address: payload.address || existing.address,
          locality: payload.locality || existing.locality,
          postalCode: payload.postalCode || existing.postalCode,
          shippingType: payload.shippingType,
          status: targetStatus,
          routeOrder: shouldAssignToDriver
            ? existing.driverId === activeDriver.id
              ? existing.routeOrder
              : driverCurrentCount + 1
            : 99,
          history: [
            ...existing.history,
            {
              id: createId('hist'),
              timestamp: now,
              action: historyAction,
              status: targetStatus,
              actor: activeDriver.name,
            },
          ],
        };

        setState((prev) => ({
          ...prev,
          shipments: prev.shipments.map((s) =>
            s.id === existing.id ? updatedShipment : s
          ),
        }));
      } else {
        updatedShipment = {
          id: createId('shp'),
          trackingCode: normalizedCode,
          storeId: store.id,
          collectedByDriverId: payload.mode === 'collect' ? activeDriver.id : null,
          collectedAt: payload.mode === 'collect' ? now : null,
          driverId: shouldAssignToDriver ? activeDriver.id : null,
          assignedAt: shouldAssignToDriver ? now : null,
          createdAt: now,
          scheduledDate: getTodayISO(),
          recipientName: payload.recipientName,
          recipientPhone: payload.recipientPhone,
          address: payload.address,
          locality: payload.locality,
          postalCode: payload.postalCode,
          shippingType: payload.shippingType,
          status: targetStatus,
          routeOrder: shouldAssignToDriver ? driverCurrentCount + 1 : 99,
          history: [
            {
              id: createId('hist'),
              timestamp: now,
              action: historyAction,
              status: targetStatus,
              actor: activeDriver.name,
            },
          ],
          storeSettled: false,
          driverSettled: false,
        };

        setState((prev) => ({
          ...prev,
          shipments: [updatedShipment, ...prev.shipments],
        }));
      }

      void upsertCloudShipment(updatedShipment);

      if (payload.mode === 'collect' && !payload.autoAssignOnCollect) {
        pushToast(
          'info',
          `Colectado: ${updatedShipment.trackingCode}`,
          `Tienda: ${store.name} · Registrado en depósito (sin asignar a ruta).`
        );
      } else if (payload.mode === 'collect' && payload.autoAssignOnCollect) {
        pushToast(
          'success',
          `Colectado y asignado: ${updatedShipment.trackingCode}`,
          `Tienda: ${store.name} · Agregado automáticamente a tu hoja de ruta.`
        );
      } else {
        pushToast(
          'success',
          `Asignado a tu ruta: ${updatedShipment.trackingCode}`,
          `Tienda: ${store.name} · Retirado de depósito.`
        );
      }

      return { ok: true, shipment: updatedShipment };
    },
    [state.stores, state.shipments, activeDriver, pushToast]
  );

  const handleUpdateDeliveryStatus = useCallback(
    (shipmentId: string, status: ShipmentStatus, proof?: DeliveryProof) => {
      const now = new Date().toISOString();
      const target = state.shipments.find((s) => s.id === shipmentId);
      if (!target) return;

      const noteParts: string[] = [];
      if (status === 'Entregado' && proof?.receiverName) {
        noteParts.push(
          `Recibió ${proof.receiverName}${proof.receiverDni ? ` (DNI ${proof.receiverDni})` : ''}`
        );
      }
      if (status === 'Visitado / Ausente' && proof?.absentReason) {
        noteParts.push(proof.absentReason);
      }
      if (proof?.notes) {
        noteParts.push(proof.notes);
      }

      const updatedShipment: Shipment = {
        ...target,
        status,
        proof: proof ?? target.proof,
        history: [
          ...target.history,
          {
            id: createId('hist'),
            timestamp: now,
            action: `Estado actualizado a ${status}`,
            status,
            actor: activeDriver.name,
            note: noteParts.join(' · ') || undefined,
          },
        ],
      };

      setState((prev) => ({
        ...prev,
        shipments: prev.shipments.map((s) =>
          s.id !== shipmentId ? s : updatedShipment
        ),
      }));
      void upsertCloudShipment(updatedShipment);

      pushToast(
        status === 'Entregado' ? 'success' : 'info',
        `${target.trackingCode} → ${status}`,
        noteParts[0]
      );
    },
    [state.shipments, activeDriver, pushToast]
  );

  const handleUnassignPackage = useCallback(
    (shipmentId: string) => {
      const now = new Date().toISOString();
      const target = state.shipments.find((s) => s.id === shipmentId);
      if (!target) return;

      const updatedShipment: Shipment = {
        ...target,
        driverId: null,
        assignedAt: null,
        status: 'Sin asignar',
        routeOrder: 99,
        history: [
          ...target.history,
          {
            id: createId('hist'),
            timestamp: now,
            action: `Desasignado por ${activeDriver.name} (escaneo erróneo)`,
            status: 'Sin asignar',
            actor: activeDriver.name,
          },
        ],
      };

      setState((prev) => ({
        ...prev,
        shipments: prev.shipments.map((s) =>
          s.id !== shipmentId ? s : updatedShipment
        ),
      }));
      void upsertCloudShipment(updatedShipment);

      pushToast(
        'warning',
        `Paquete ${target.trackingCode} desasignado`,
        'Volvió al estado Sin asignar y quedó registrado en el historial.'
      );
    },
    [state.shipments, activeDriver, pushToast]
  );

  const handleReorderRoute = useCallback(
    (driverId: string, orderedShipmentIds: string[]) => {
      const orderMap = new Map(orderedShipmentIds.map((id, idx) => [id, idx + 1]));
      setState((prev) => {
        const updatedList: Shipment[] = [];
        const nextShipments = prev.shipments.map((s) => {
          if (s.driverId === driverId && orderMap.has(s.id)) {
            const next = { ...s, routeOrder: orderMap.get(s.id)! };
            updatedList.push(next);
            return next;
          }
          return s;
        });
        void upsertCloudShipments(updatedList);
        return { ...prev, shipments: nextShipments };
      });
    },
    []
  );

  const handleOptimizeByPostalCode = useCallback(
    (driverId: string) => {
      const driverList = state.shipments
        .filter((s) => s.driverId === driverId)
        .sort((a, b) => {
          // Pendientes primero, luego por Código Postal y localidad
          const aDone = a.status === 'Entregado' ? 1 : 0;
          const bDone = b.status === 'Entregado' ? 1 : 0;
          if (aDone !== bDone) return aDone - bDone;
          const cpCompare = a.postalCode.localeCompare(b.postalCode);
          if (cpCompare !== 0) return cpCompare;
          return a.address.localeCompare(b.address);
        });

      handleReorderRoute(
        driverId,
        driverList.map((s) => s.id)
      );
      pushToast(
        'info',
        'Hoja de ruta ordenada por Zona / CP',
        'Las paradas pendientes fueron agrupadas por código postal.'
      );
    },
    [state.shipments, handleReorderRoute, pushToast]
  );

  // --- ACCIONES DE ADMINISTRACIÓN ---
  const handleCreateStore = useCallback(
    (values: StoreFormValues) => {
      const newStore: Store = {
        id: createId('st'),
        ...values,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        stores: [newStore, ...prev.stores],
      }));
      void upsertCloudStore(newStore);
      pushToast(
        'success',
        `Tienda "${newStore.name}" creada`,
        'Ya se encuentra disponible en el selector obligatorio de los choferes.'
      );
    },
    [pushToast]
  );

  const handleUpdateStore = useCallback(
    (storeId: string, values: StoreFormValues) => {
      setState((prev) => ({
        ...prev,
        stores: prev.stores.map((st) => {
          if (st.id !== storeId) return st;
          const updated = { ...st, ...values };
          void upsertCloudStore(updated);
          return updated;
        }),
      }));
      pushToast('success', `Tienda "${values.name}" actualizada`);
    },
    [pushToast]
  );

  const handleToggleStoreActive = useCallback(
    (storeId: string) => {
      const target = state.stores.find((s) => s.id === storeId);
      if (!target) return;
      const nextActive = !target.active;
      const updated = { ...target, active: nextActive };
      setState((prev) => ({
        ...prev,
        stores: prev.stores.map((s) => (s.id === storeId ? updated : s)),
      }));
      void upsertCloudStore(updated);
      pushToast(
        'info',
        `${target.name}: ${nextActive ? 'Activada' : 'Pausada'}`,
        nextActive
          ? 'Visible nuevamente para asignaciones de choferes.'
          : 'Oculta en nuevas asignaciones de choferes.'
      );
    },
    [state.stores, pushToast]
  );

  const handleCreateShipment = useCallback(
    (values: CreateShipmentValues) => {
      const exists = state.shipments.some(
        (s) => s.trackingCode.toUpperCase() === values.trackingCode.toUpperCase()
      );
      if (exists) {
        return { ok: false, error: 'Ya existe un envío con ese código.' };
      }

      const now = new Date().toISOString();
      const store = state.stores.find((s) => s.id === values.storeId);
      const driver = values.driverId
        ? state.drivers.find((d) => d.id === values.driverId)
        : null;
      const driverCount = values.driverId
        ? state.shipments.filter((s) => s.driverId === values.driverId).length
        : 98;

      const status: ShipmentStatus = driver ? 'Asignado' : 'Sin asignar';

      const newShipment: Shipment = {
        id: createId('shp'),
        trackingCode: values.trackingCode.toUpperCase(),
        storeId: values.storeId,
        driverId: values.driverId,
        assignedAt: driver ? now : null,
        createdAt: now,
        scheduledDate: values.scheduledDate,
        recipientName: values.recipientName,
        recipientPhone: values.recipientPhone,
        address: values.address,
        locality: values.locality,
        postalCode: values.postalCode,
        shippingType: values.shippingType,
        status,
        routeOrder: driverCount + 1,
        history: [
          {
            id: createId('hist'),
            timestamp: now,
            action: `Envío cargado manualmente (Tienda: ${store?.name ?? '—'})${
              driver ? ` y asignado a ${driver.name}` : ''
            }`,
            status,
            actor: 'Torre de Control',
          },
        ],
        storeSettled: false,
        driverSettled: false,
      };

      setState((prev) => ({
        ...prev,
        shipments: [newShipment, ...prev.shipments],
      }));
      void upsertCloudShipment(newShipment);

      pushToast(
        'success',
        `Envío ${newShipment.trackingCode} cargado`,
        `Tienda: ${store?.name ?? '—'}`
      );
      return { ok: true };
    },
    [state.shipments, state.stores, state.drivers, pushToast]
  );

  const handleReassignDriver = useCallback(
    (shipmentId: string, newDriverId: string | null) => {
      const target = state.shipments.find((s) => s.id === shipmentId);
      if (!target || target.driverId === newDriverId) return;

      const now = new Date().toISOString();
      const newDriver = newDriverId
        ? state.drivers.find((d) => d.id === newDriverId)
        : null;
      const nextOrder = newDriverId
        ? state.shipments.filter((s) => s.driverId === newDriverId).length + 1
        : 99;

      const nextStatus: ShipmentStatus =
        target.status === 'Entregado' || target.status === 'Cancelado'
          ? target.status
          : newDriver
            ? 'Asignado'
            : 'Sin asignar';

      const updatedShipment: Shipment = {
        ...target,
        driverId: newDriverId,
        assignedAt: newDriver ? now : null,
        status: nextStatus,
        routeOrder: nextOrder,
        history: [
          ...target.history,
          {
            id: createId('hist'),
            timestamp: now,
            action: newDriver
              ? `Reasignado a ${newDriver.name} desde Administración`
              : 'Chofer quitado desde Administración',
            status: nextStatus,
            actor: 'Torre de Control',
          },
        ],
      };

      setState((prev) => ({
        ...prev,
        shipments: prev.shipments.map((s) =>
          s.id !== shipmentId ? s : updatedShipment
        ),
      }));
      void upsertCloudShipment(updatedShipment);

      pushToast(
        'info',
        `${target.trackingCode} reasignado`,
        newDriver ? `Nuevo chofer: ${newDriver.name}` : 'Paquete sin chofer asignado.'
      );
    },
    [state.shipments, state.drivers, pushToast]
  );

  const handleSettleStore = useCallback(
    (storeId: string) => {
      const store = state.stores.find((s) => s.id === storeId);
      if (!store) return;

      const pending = state.shipments.filter(
        (s) => s.storeId === storeId && s.status === 'Entregado' && !s.storeSettled
      );
      if (pending.length === 0) return;

      const settlementId = createId('set-st');
      const totalAmount = pending.length * store.ratePerShipment;
      const record: SettlementRecord = {
        id: settlementId,
        type: 'store',
        entityId: store.id,
        entityName: store.name,
        shipmentIds: pending.map((s) => s.id),
        packageCount: pending.length,
        unitRate: store.ratePerShipment,
        totalAmount,
        settledAt: new Date().toISOString(),
      };

      const idSet = new Set(record.shipmentIds);
      const updatedShipments = pending.map((s) => ({
        ...s,
        storeSettled: true,
        storeSettlementId: settlementId,
      }));

      setState((prev) => ({
        ...prev,
        shipments: prev.shipments.map((s) =>
          idSet.has(s.id)
            ? { ...s, storeSettled: true, storeSettlementId: settlementId }
            : s
        ),
        settlements: [record, ...prev.settlements],
      }));
      void upsertCloudShipments(updatedShipments);
      void insertCloudSettlement(record);

      pushToast(
        'success',
        `Cobro registrado · ${store.name}`,
        `${pending.length} envíos marcados como Cobrado (${formatARS(totalAmount)}).`
      );
    },
    [state.stores, state.shipments, pushToast]
  );

  const handleSettleDriver = useCallback(
    (driverId: string) => {
      const driver = state.drivers.find((d) => d.id === driverId);
      if (!driver) return;

      const pending = state.shipments.filter(
        (s) => s.driverId === driverId && s.status === 'Entregado' && !s.driverSettled
      );
      if (pending.length === 0) return;

      const settlementId = createId('set-drv');
      const totalAmount = pending.length * driver.ratePerDelivery;
      const record: SettlementRecord = {
        id: settlementId,
        type: 'driver',
        entityId: driver.id,
        entityName: driver.name,
        shipmentIds: pending.map((s) => s.id),
        packageCount: pending.length,
        unitRate: driver.ratePerDelivery,
        totalAmount,
        settledAt: new Date().toISOString(),
      };

      const idSet = new Set(record.shipmentIds);
      const updatedShipments = pending.map((s) => ({
        ...s,
        driverSettled: true,
        driverSettlementId: settlementId,
      }));

      setState((prev) => ({
        ...prev,
        shipments: prev.shipments.map((s) =>
          idSet.has(s.id)
            ? { ...s, driverSettled: true, driverSettlementId: settlementId }
            : s
        ),
        settlements: [record, ...prev.settlements],
      }));
      void upsertCloudShipments(updatedShipments);
      void insertCloudSettlement(record);

      pushToast(
        'success',
        `Pago registrado · ${driver.name}`,
        `${pending.length} entregas marcadas como Pagado (${formatARS(totalAmount)}).`
      );
    },
    [state.drivers, state.shipments, pushToast]
  );

  const handleRestoreDemoData = () => {
    const fresh = createSeedData();
    setState(fresh);
    setActiveDriverId(fresh.drivers[0].id);
    setResetModalOpen(false);
    void replaceAllCloudState(fresh);
    pushToast(
      'info',
      'Datos de prueba restaurados',
      'Se cargaron 5 tiendas, 3 choferes y 12 envíos en AMBA.'
    );
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-900">
      {/* Barra superior compacta (56px) con Selector Rápido de Vista/Rol */}
      <header className="sticky top-0 z-40 h-14 border-b border-slate-800 bg-slate-950 text-white">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6">
          {/* Marca */}
          <div className="flex items-center gap-2 shrink-0">
            <svg
              aria-hidden="true"
              viewBox="0 0 28 28"
              className="h-7 w-7 shrink-0"
              fill="none"
            >
              <rect width="28" height="28" rx="7" fill="#3730A3" />
              <path
                d="M7 10.5L14 7L21 10.5V17.5L14 21L7 17.5V10.5Z"
                stroke="#FFFFFF"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M14 7V14M14 14L21 10.5M14 14L7 10.5"
                stroke="#A5B4FC"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-base font-extrabold tracking-tight text-white whitespace-nowrap">
              RutaFlex
            </span>
            <span
              title={
                isCloudEnabled
                  ? cloudSynced
                    ? 'Sincronizado en tiempo real con Supabase'
                    : 'Conectando con Supabase...'
                  : 'Almacenamiento local (sin Supabase configurado)'
              }
              className={`hidden sm:inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                isCloudEnabled && cloudSynced
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              {isCloudEnabled && cloudSynced ? (
                <>
                  <Cloud className="h-3 w-3" />
                  Nube
                </>
              ) : (
                <>
                  <CloudOff className="h-3 w-3" />
                  Local
                </>
              )}
            </span>
          </div>

          {/* Selector rápido de Vista / Rol */}
          <div
            role="tablist"
            aria-label="Selector de vista"
            className="flex items-center gap-1 rounded-xl bg-slate-900 p-1 border border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={role === 'driver'}
              onClick={() => setRole('driver')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 sm:px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                role === 'driver'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Truck className="h-3.5 w-3.5 shrink-0" />
              <span>Chofer</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={role === 'admin'}
              onClick={() => setRole('admin')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 sm:px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                role === 'admin'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Administración</span>
              <span className="sm:hidden">Admin</span>
            </button>
          </div>

          {/* Controles derechos: Chofer activo (en vista Chofer) + Restaurar demo */}
          <div className="flex items-center gap-2 shrink-0">
            {role === 'driver' && (
              <div className="relative flex items-center">
                <User className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                <select
                  aria-label="Cambiar chofer activo"
                  value={activeDriver.id}
                  onChange={(e) => setActiveDriverId(e.target.value)}
                  className="min-h-[34px] max-w-[130px] sm:max-w-[175px] truncate rounded-lg border border-slate-700 bg-slate-900 pl-7 pr-2 text-xs font-semibold text-white focus:border-indigo-500 focus:outline-none"
                >
                  {state.drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setResetModalOpen(true)}
              title="Restaurar datos de prueba"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-300 hover:border-slate-600 hover:text-white transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Restaurar demo</span>
            </button>
          </div>
        </div>
      </header>

      {/* Vista Activa */}
      {role === 'driver' ? (
        <DriverView
          driver={activeDriver}
          drivers={state.drivers}
          stores={state.stores}
          shipments={state.shipments}
          onProcessScannedPackage={handleProcessScannedPackage}
          onUpdateStatus={handleUpdateDeliveryStatus}
          onUnassign={handleUnassignPackage}
          onReorderRoute={handleReorderRoute}
          onOptimizeByPostalCode={handleOptimizeByPostalCode}
        />
      ) : (
        <AdminView
          stores={state.stores}
          drivers={state.drivers}
          shipments={state.shipments}
          settlements={state.settlements}
          onCreateStore={handleCreateStore}
          onUpdateStore={handleUpdateStore}
          onToggleStoreActive={handleToggleStoreActive}
          onCreateShipment={handleCreateShipment}
          onReassignDriver={handleReassignDriver}
          onSettleStore={handleSettleStore}
          onSettleDriver={handleSettleDriver}
        />
      )}

      {/* Modal de confirmación para Restaurar Datos de Prueba */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-demo-title"
        >
          <div className="animate-sheet-up w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <h2 id="reset-demo-title" className="text-base font-bold text-slate-900">
                Restaurar datos de prueba
              </h2>
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                aria-label="Cerrar"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Se reemplazarán los datos guardados en este navegador por el lote inicial de
              demostración (5 tiendas, 3 choferes y 12 envíos en AMBA).
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRestoreDemoData}
                className="min-h-[40px] rounded-xl bg-indigo-700 px-4 text-xs font-bold text-white hover:bg-indigo-800"
              >
                Sí, restaurar
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
