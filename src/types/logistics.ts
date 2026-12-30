export type UserRole = 'driver' | 'admin';

export type ShippingType = 'Flex' | 'E-commerce' | 'Particular';

export type StoreModality = 'Flex' | 'E-commerce' | 'Particular' | 'Mixta';

export type ScanOperationMode = 'collect' | 'assign';

export type ShipmentStatus =
  | 'Sin asignar'
  | 'Colectado'
  | 'Asignado'
  | 'En camino'
  | 'Entregado'
  | 'Visitado / Ausente'
  | 'Reprogramado'
  | 'Cancelado';

export interface Store {
  id: string;
  name: string;
  ratePerShipment: number; // Tarifa de cobro por envío (ARS)
  modality: StoreModality;
  contactName?: string;
  contactPhone?: string;
  active: boolean;
  createdAt: string;
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  plate: string;
  zone: string;
  ratePerDelivery: number; // Tarifa a pagar al chofer por paquete entregado (ARS)
  active: boolean;
}

export interface HistoryEvent {
  id: string;
  timestamp: string;
  action: string;
  status?: ShipmentStatus;
  actor: string;
  note?: string;
}

export interface DeliveryProof {
  photoDataUrl?: string;
  receiverName?: string;
  receiverDni?: string;
  notes?: string;
  absentReason?: string;
  rescheduleDate?: string;
  recordedAt: string;
}

export interface Shipment {
  id: string;
  trackingCode: string;
  storeId: string | null; // Obligatorio al colectar o asignar por el chofer
  collectedByDriverId?: string | null;
  collectedAt?: string | null;
  driverId: string | null;
  assignedAt: string | null;
  createdAt: string;
  scheduledDate: string; // YYYY-MM-DD
  recipientName: string;
  recipientPhone: string;
  address: string;
  locality: string;
  postalCode: string;
  shippingType: ShippingType;
  status: ShipmentStatus;
  routeOrder: number;
  proof?: DeliveryProof;
  history: HistoryEvent[];
  storeSettled: boolean;
  storeSettlementId?: string;
  driverSettled: boolean;
  driverSettlementId?: string;
}

export interface SettlementRecord {
  id: string;
  type: 'store' | 'driver';
  entityId: string;
  entityName: string;
  shipmentIds: string[];
  packageCount: number;
  unitRate: number;
  totalAmount: number;
  settledAt: string;
  note?: string;
}

export interface LogisticsState {
  stores: Store[];
  drivers: Driver[];
  shipments: Shipment[];
  settlements: SettlementRecord[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}
