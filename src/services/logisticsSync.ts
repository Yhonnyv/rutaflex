import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  DeliveryProof,
  Driver,
  HistoryEvent,
  LogisticsState,
  SettlementRecord,
  Shipment,
  ShipmentStatus,
  ShippingType,
  Store,
  StoreModality,
} from '../types/logistics';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isCloudEnabled = Boolean(supabaseUrl && supabaseAnonKey);

let clientInstance: SupabaseClient | null = null;

function getClient(): SupabaseClient | null {
  if (!isCloudEnabled) return null;
  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseAnonKey);
  }
  return clientInstance;
}

interface StoreRow {
  id: string;
  name: string;
  rate_per_shipment: number;
  modality: string;
  contact_name: string | null;
  contact_phone: string | null;
  active: boolean;
  created_at: string;
}

interface DriverRow {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  plate: string;
  zone: string;
  rate_per_delivery: number;
  active: boolean;
}

interface ShipmentRow {
  id: string;
  tracking_code: string;
  store_id: string | null;
  collected_by_driver_id: string | null;
  collected_at: string | null;
  driver_id: string | null;
  assigned_at: string | null;
  created_at: string;
  scheduled_date: string;
  recipient_name: string;
  recipient_phone: string;
  address: string;
  locality: string;
  postal_code: string;
  shipping_type: string;
  status: string;
  route_order: number;
  proof: DeliveryProof | null;
  history: HistoryEvent[] | null;
  store_settled: boolean;
  store_settlement_id: string | null;
  driver_settled: boolean;
  driver_settlement_id: string | null;
}

interface SettlementRow {
  id: string;
  type: 'store' | 'driver';
  entity_id: string;
  entity_name: string;
  shipment_ids: string[] | null;
  package_count: number;
  unit_rate: number;
  total_amount: number;
  settled_at: string;
  note: string | null;
}

function storeToRow(s: Store): StoreRow {
  return {
    id: s.id,
    name: s.name,
    rate_per_shipment: s.ratePerShipment,
    modality: s.modality,
    contact_name: s.contactName ?? null,
    contact_phone: s.contactPhone ?? null,
    active: s.active,
    created_at: s.createdAt,
  };
}

function rowToStore(r: StoreRow): Store {
  return {
    id: r.id,
    name: r.name,
    ratePerShipment: r.rate_per_shipment,
    modality: r.modality as StoreModality,
    contactName: r.contact_name ?? undefined,
    contactPhone: r.contact_phone ?? undefined,
    active: r.active,
    createdAt: r.created_at,
  };
}

function driverToRow(d: Driver): DriverRow {
  return {
    id: d.id,
    name: d.name,
    phone: d.phone,
    vehicle: d.vehicle,
    plate: d.plate,
    zone: d.zone,
    rate_per_delivery: d.ratePerDelivery,
    active: d.active,
  };
}

function rowToDriver(r: DriverRow): Driver {
  return {
    id: r.id,
    name: r.name,
    phone: r.phone,
    vehicle: r.vehicle,
    plate: r.plate,
    zone: r.zone,
    ratePerDelivery: r.rate_per_delivery,
    active: r.active,
  };
}

function shipmentToRow(s: Shipment): ShipmentRow {
  return {
    id: s.id,
    tracking_code: s.trackingCode,
    store_id: s.storeId,
    collected_by_driver_id: s.collectedByDriverId ?? null,
    collected_at: s.collectedAt ?? null,
    driver_id: s.driverId,
    assigned_at: s.assignedAt,
    created_at: s.createdAt,
    scheduled_date: s.scheduledDate,
    recipient_name: s.recipientName,
    recipient_phone: s.recipientPhone,
    address: s.address,
    locality: s.locality,
    postal_code: s.postalCode,
    shipping_type: s.shippingType,
    status: s.status,
    route_order: s.routeOrder,
    proof: s.proof ?? null,
    history: s.history ?? [],
    store_settled: s.storeSettled,
    store_settlement_id: s.storeSettlementId ?? null,
    driver_settled: s.driverSettled,
    driver_settlement_id: s.driverSettlementId ?? null,
  };
}

function rowToShipment(r: ShipmentRow): Shipment {
  return {
    id: r.id,
    trackingCode: r.tracking_code,
    storeId: r.store_id,
    collectedByDriverId: r.collected_by_driver_id ?? null,
    collectedAt: r.collected_at ?? null,
    driverId: r.driver_id,
    assignedAt: r.assigned_at,
    createdAt: r.created_at,
    scheduledDate: r.scheduled_date,
    recipientName: r.recipient_name ?? '',
    recipientPhone: r.recipient_phone ?? '',
    address: r.address ?? '',
    locality: r.locality ?? '',
    postalCode: r.postal_code ?? '',
    shippingType: (r.shipping_type as ShippingType) || 'Flex',
    status: (r.status as ShipmentStatus) || 'Sin asignar',
    routeOrder: r.route_order ?? 99,
    proof: r.proof ?? undefined,
    history: Array.isArray(r.history) ? r.history : [],
    storeSettled: Boolean(r.store_settled),
    storeSettlementId: r.store_settlement_id ?? undefined,
    driverSettled: Boolean(r.driver_settled),
    driverSettlementId: r.driver_settlement_id ?? undefined,
  };
}

function settlementToRow(s: SettlementRecord): SettlementRow {
  return {
    id: s.id,
    type: s.type,
    entity_id: s.entityId,
    entity_name: s.entityName,
    shipment_ids: s.shipmentIds,
    package_count: s.packageCount,
    unit_rate: s.unitRate,
    total_amount: s.totalAmount,
    settled_at: s.settledAt,
    note: s.note ?? null,
  };
}

function rowToSettlement(r: SettlementRow): SettlementRecord {
  return {
    id: r.id,
    type: r.type,
    entityId: r.entity_id,
    entityName: r.entity_name,
    shipmentIds: Array.isArray(r.shipment_ids) ? r.shipment_ids : [],
    packageCount: r.package_count,
    unitRate: r.unit_rate,
    totalAmount: r.total_amount,
    settledAt: r.settled_at,
    note: r.note ?? undefined,
  };
}

export async function fetchCloudState(): Promise<LogisticsState | null> {
  const client = getClient();
  if (!client) return null;

  const [storesRes, driversRes, shipmentsRes, settlementsRes] = await Promise.all([
    client.from('stores').select('*').order('created_at', { ascending: false }),
    client.from('drivers').select('*').order('name', { ascending: true }),
    client.from('shipments').select('*').order('created_at', { ascending: false }),
    client.from('settlements').select('*').order('settled_at', { ascending: false }),
  ]);

  if (storesRes.error || driversRes.error || shipmentsRes.error || settlementsRes.error) {
    console.warn('[Supabase] Error leyendo datos:', {
      stores: storesRes.error?.message,
      drivers: driversRes.error?.message,
      shipments: shipmentsRes.error?.message,
      settlements: settlementsRes.error?.message,
    });
    return null;
  }

  return {
    stores: ((storesRes.data ?? []) as StoreRow[]).map(rowToStore),
    drivers: ((driversRes.data ?? []) as DriverRow[]).map(rowToDriver),
    shipments: ((shipmentsRes.data ?? []) as ShipmentRow[]).map(rowToShipment),
    settlements: ((settlementsRes.data ?? []) as SettlementRow[]).map(rowToSettlement),
  };
}

export async function seedCloudIfEmpty(seed: LogisticsState): Promise<void> {
  const client = getClient();
  if (!client) return;

  await client.from('stores').upsert(seed.stores.map(storeToRow));
  await client.from('drivers').upsert(seed.drivers.map(driverToRow));
  await client.from('shipments').upsert(seed.shipments.map(shipmentToRow));
  if (seed.settlements.length > 0) {
    await client.from('settlements').upsert(seed.settlements.map(settlementToRow));
  }
}

export async function replaceAllCloudState(state: LogisticsState): Promise<void> {
  const client = getClient();
  if (!client) return;

  await client.from('settlements').delete().neq('id', '');
  await client.from('shipments').delete().neq('id', '');
  await client.from('stores').delete().neq('id', '');
  await client.from('drivers').delete().neq('id', '');

  await seedCloudIfEmpty(state);
}

export async function upsertCloudStore(store: Store): Promise<void> {
  const client = getClient();
  if (!client) return;
  const { error } = await client.from('stores').upsert(storeToRow(store));
  if (error) console.warn('[Supabase] Error guardando tienda:', error.message);
}

export async function upsertCloudShipment(shipment: Shipment): Promise<void> {
  const client = getClient();
  if (!client) return;
  const { error } = await client.from('shipments').upsert(shipmentToRow(shipment));
  if (error) console.warn('[Supabase] Error guardando envío:', error.message);
}

export async function upsertCloudShipments(shipments: Shipment[]): Promise<void> {
  const client = getClient();
  if (!client || shipments.length === 0) return;
  const { error } = await client
    .from('shipments')
    .upsert(shipments.map(shipmentToRow));
  if (error) console.warn('[Supabase] Error guardando envíos:', error.message);
}

export async function insertCloudSettlement(record: SettlementRecord): Promise<void> {
  const client = getClient();
  if (!client) return;
  const { error } = await client
    .from('settlements')
    .upsert(settlementToRow(record));
  if (error) console.warn('[Supabase] Error guardando liquidación:', error.message);
}

export function subscribeCloudChanges(onChange: () => void): () => void {
  const client = getClient();
  if (!client) return () => {};

  let timer: number | null = null;
  const scheduleRefresh = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      onChange();
    }, 250);
  };

  const channel = client
    .channel('rutaflex-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'stores' },
      scheduleRefresh
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'drivers' },
      scheduleRefresh
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'shipments' },
      scheduleRefresh
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'settlements' },
      scheduleRefresh
    )
    .subscribe();

  return () => {
    if (timer !== null) window.clearTimeout(timer);
    void client.removeChannel(channel);
  };
}
