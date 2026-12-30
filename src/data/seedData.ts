import { Driver, LogisticsState, Shipment, ShippingType, Store } from '../types/logistics';
import { getTodayISO } from '../utils/formatters';

/**
 * Genera una imagen SVG liviana como comprobante de entrega realista para los datos de demo
 * y para pruebas rápidas desde escritorio sin cámara.
 */
export function buildSampleProofPhoto(
  trackingCode: string,
  storeName: string,
  recipient: string,
  locality: string
): string {
  const safeCode = trackingCode.replace(/[<>&"]/g, '');
  const safeStore = storeName.replace(/[<>&"]/g, '');
  const safeRecip = recipient.replace(/[<>&"]/g, '');
  const safeLoc = locality.replace(/[<>&"]/g, '');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#e2e8f0"/>
        <stop offset="100%" stop-color="#cbd5e1"/>
      </linearGradient>
    </defs>
    <rect width="640" height="420" fill="url(#bg)"/>
    <rect x="0" y="280" width="640" height="140" fill="#94a3b8" opacity="0.35"/>
    <g transform="translate(150, 74)">
      <rect x="0" y="0" width="340" height="224" rx="10" fill="#d6b28d" stroke="#a67c52" stroke-width="3"/>
      <rect x="138" y="0" width="64" height="224" fill="#c49a6c" opacity="0.55"/>
      <rect x="26" y="26" width="190" height="118" rx="6" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>
      <text x="38" y="48" font-family="sans-serif" font-size="11" font-weight="700" fill="#1e3a8a">RUTAFLEX · COMPROBANTE</text>
      <text x="38" y="68" font-family="monospace" font-size="14" font-weight="700" fill="#0f172a">${safeCode}</text>
      <text x="38" y="88" font-family="sans-serif" font-size="11" font-weight="600" fill="#334155">Tienda: ${safeStore}</text>
      <text x="38" y="106" font-family="sans-serif" font-size="11" fill="#475569">${safeRecip}</text>
      <text x="38" y="122" font-family="sans-serif" font-size="10" fill="#64748b">${safeLoc}, Buenos Aires</text>
      <g transform="translate(232, 34)">
        <rect width="82" height="82" rx="4" fill="#ffffff" stroke="#cbd5e1"/>
        <rect x="10" y="10" width="22" height="22" fill="#0f172a"/>
        <rect x="50" y="10" width="22" height="22" fill="#0f172a"/>
        <rect x="10" y="50" width="22" height="22" fill="#0f172a"/>
        <rect x="38" y="38" width="12" height="12" fill="#0f172a"/>
        <rect x="54" y="54" width="18" height="18" fill="#0f172a"/>
        <rect x="38" y="14" width="8" height="16" fill="#0f172a"/>
      </g>
    </g>
    <rect x="24" y="346" width="592" height="50" rx="8" fill="#0f172a" opacity="0.88"/>
    <text x="42" y="368" font-family="sans-serif" font-size="12" font-weight="700" fill="#ffffff">FOTO COMPROBANTE REGISTRADA · ENTREGA EN DOMICILIO</text>
    <text x="42" y="386" font-family="monospace" font-size="11" fill="#cbd5e1">${safeCode} · ${safeStore} · ${safeLoc}</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createSeedData(): LogisticsState {
  const today = getTodayISO();
  const baseDate = new Date();
  const hoursAgo = (h: number, m = 0) => {
    const d = new Date(baseDate.getTime() - (h * 60 + m) * 60 * 1000);
    return d.toISOString();
  };

  const stores: Store[] = [
    {
      id: 'st-norte',
      name: 'Tienda Norte',
      ratePerShipment: 4200,
      modality: 'Flex',
      contactName: 'Valeria Sosa',
      contactPhone: '11 5421-8890',
      active: true,
      createdAt: hoursAgo(480),
    },
    {
      id: 'st-moda',
      name: 'Moda Urbana',
      ratePerShipment: 3900,
      modality: 'E-commerce',
      contactName: 'Julián Méndez',
      contactPhone: '11 4982-3310',
      active: true,
      createdAt: hoursAgo(360),
    },
    {
      id: 'st-tech',
      name: 'TechStore AR',
      ratePerShipment: 5100,
      modality: 'Flex',
      contactName: 'Camila Roldán',
      contactPhone: '11 6204-1122',
      active: true,
      createdAt: hoursAgo(240),
    },
    {
      id: 'st-deco',
      name: 'DecoHome',
      ratePerShipment: 4600,
      modality: 'Mixta',
      contactName: 'Esteban Quiroga',
      contactPhone: '11 3340-7745',
      active: true,
      createdAt: hoursAgo(180),
    },
    {
      id: 'st-botanica',
      name: 'Botánica Sur',
      ratePerShipment: 3600,
      modality: 'Particular',
      contactName: 'Lucía Ferraro',
      contactPhone: '11 5891-4402',
      active: true,
      createdAt: hoursAgo(120),
    },
  ];

  const drivers: Driver[] = [
    {
      id: 'drv-martin',
      name: 'Martín Gómez',
      phone: '11 6340-2198',
      vehicle: 'Renault Kangoo',
      plate: 'AF 482 KL',
      zone: 'CABA Norte / Vicente López / San Isidro',
      ratePerDelivery: 2400,
      active: true,
    },
    {
      id: 'drv-lucas',
      name: 'Lucas Fernández',
      phone: '11 5109-8834',
      vehicle: 'Peugeot Partner',
      plate: 'AE 915 MP',
      zone: 'CABA Centro / Oeste / Ramos Mejía',
      ratePerDelivery: 2300,
      active: true,
    },
    {
      id: 'drv-sofia',
      name: 'Sofía Pereyra',
      phone: '11 4820-6612',
      vehicle: 'Fiat Fiorino',
      plate: 'AG 104 TR',
      zone: 'CABA Sur / Avellaneda / Lanús / Quilmes',
      ratePerDelivery: 2450,
      active: true,
    },
  ];

  const shipments: Shipment[] = [
    // --- MARTÍN GÓMEZ (5 paquetes) ---
    {
      id: 'shp-101',
      trackingCode: 'FLX-482910',
      storeId: 'st-tech',
      driverId: 'drv-martin',
      assignedAt: hoursAgo(4, 15),
      createdAt: hoursAgo(6, 0),
      scheduledDate: today,
      recipientName: 'Carolina Benítez',
      recipientPhone: '11 5512-9043',
      address: 'Av. Santa Fe 3420, Piso 4 B',
      locality: 'Palermo, CABA',
      postalCode: 'C1425',
      shippingType: 'Flex',
      status: 'Entregado',
      routeOrder: 1,
      proof: {
        photoDataUrl: buildSampleProofPhoto('FLX-482910', 'TechStore AR', 'Carolina Benítez', 'Palermo, CABA'),
        receiverName: 'Carolina Benítez',
        receiverDni: '35.812.409',
        notes: 'Entregado en mano en recepción del edificio.',
        recordedAt: hoursAgo(2, 20),
      },
      history: [
        {
          id: 'h-101-1',
          timestamp: hoursAgo(6, 0),
          action: 'Envío ingresado al sistema',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-101-2',
          timestamp: hoursAgo(4, 15),
          action: 'Paquete escaneado y asignado (Tienda: TechStore AR)',
          status: 'Asignado',
          actor: 'Martín Gómez',
        },
        {
          id: 'h-101-3',
          timestamp: hoursAgo(3, 5),
          action: 'Estado actualizado a En camino',
          status: 'En camino',
          actor: 'Martín Gómez',
        },
        {
          id: 'h-101-4',
          timestamp: hoursAgo(2, 20),
          action: 'Entrega confirmada con comprobante fotográfico',
          status: 'Entregado',
          actor: 'Martín Gómez',
          note: 'Recibió Carolina Benítez (DNI 35.812.409)',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },
    {
      id: 'shp-102',
      trackingCode: 'FLX-482915',
      storeId: 'st-norte',
      driverId: 'drv-martin',
      assignedAt: hoursAgo(4, 10),
      createdAt: hoursAgo(5, 45),
      scheduledDate: today,
      recipientName: 'Gonzalo Pereyra',
      recipientPhone: '11 4990-1284',
      address: 'Av. Cabildo 2180, Piso 2 A',
      locality: 'Belgrano, CABA',
      postalCode: 'C1428',
      shippingType: 'Flex',
      status: 'En camino',
      routeOrder: 2,
      history: [
        {
          id: 'h-102-1',
          timestamp: hoursAgo(5, 45),
          action: 'Envío ingresado al sistema',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-102-2',
          timestamp: hoursAgo(4, 10),
          action: 'Paquete escaneado y asignado (Tienda: Tienda Norte)',
          status: 'Asignado',
          actor: 'Martín Gómez',
        },
        {
          id: 'h-102-3',
          timestamp: hoursAgo(0, 40),
          action: 'Chofer en camino al domicilio',
          status: 'En camino',
          actor: 'Martín Gómez',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },
    {
      id: 'shp-103',
      trackingCode: 'ECO-771042',
      storeId: 'st-moda',
      driverId: 'drv-martin',
      assignedAt: hoursAgo(3, 55),
      createdAt: hoursAgo(5, 30),
      scheduledDate: today,
      recipientName: 'Micaela Navarro',
      recipientPhone: '11 6023-7741',
      address: 'Av. Maipú 1540, Local 3',
      locality: 'Vicente López, GBA Norte',
      postalCode: 'B1638',
      shippingType: 'E-commerce',
      status: 'Asignado',
      routeOrder: 3,
      history: [
        {
          id: 'h-103-1',
          timestamp: hoursAgo(5, 30),
          action: 'Envío ingresado al sistema',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-103-2',
          timestamp: hoursAgo(3, 55),
          action: 'Paquete escaneado y asignado (Tienda: Moda Urbana)',
          status: 'Asignado',
          actor: 'Martín Gómez',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },
    {
      id: 'shp-104',
      trackingCode: 'FLX-482933',
      storeId: 'st-norte',
      driverId: 'drv-martin',
      assignedAt: hoursAgo(3, 50),
      createdAt: hoursAgo(5, 20),
      scheduledDate: today,
      recipientName: 'Federico Alarcón',
      recipientPhone: '11 5318-2910',
      address: 'Chacabuco 412',
      locality: 'San Isidro, GBA Norte',
      postalCode: 'B1642',
      shippingType: 'Flex',
      status: 'Asignado',
      routeOrder: 4,
      history: [
        {
          id: 'h-104-1',
          timestamp: hoursAgo(5, 20),
          action: 'Envío ingresado al sistema',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-104-2',
          timestamp: hoursAgo(3, 50),
          action: 'Paquete escaneado y asignado (Tienda: Tienda Norte)',
          status: 'Asignado',
          actor: 'Martín Gómez',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },
    {
      id: 'shp-105',
      trackingCode: 'ECO-771088',
      storeId: 'st-deco',
      driverId: 'drv-martin',
      assignedAt: hoursAgo(4, 20),
      createdAt: hoursAgo(6, 15),
      scheduledDate: today,
      recipientName: 'Romina Castellanos',
      recipientPhone: '11 4781-5520',
      address: 'Crisólogo Larralde 2890, PB',
      locality: 'Núñez, CABA',
      postalCode: 'C1429',
      shippingType: 'E-commerce',
      status: 'Visitado / Ausente',
      routeOrder: 5,
      proof: {
        absentReason: 'Nadie respondió al timbre ni al teléfono',
        notes: 'Se tocó timbre 2 veces y se llamó sin respuesta.',
        recordedAt: hoursAgo(1, 35),
      },
      history: [
        {
          id: 'h-105-1',
          timestamp: hoursAgo(6, 15),
          action: 'Envío ingresado al sistema',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-105-2',
          timestamp: hoursAgo(4, 20),
          action: 'Paquete escaneado y asignado (Tienda: DecoHome)',
          status: 'Asignado',
          actor: 'Martín Gómez',
        },
        {
          id: 'h-105-3',
          timestamp: hoursAgo(1, 35),
          action: 'Marcado como Visitado / Ausente',
          status: 'Visitado / Ausente',
          actor: 'Martín Gómez',
          note: 'Nadie respondió al timbre ni al teléfono',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },

    // --- LUCAS FERNÁNDEZ (3 paquetes) ---
    {
      id: 'shp-106',
      trackingCode: 'FLX-483004',
      storeId: 'st-tech',
      driverId: 'drv-lucas',
      assignedAt: hoursAgo(4, 5),
      createdAt: hoursAgo(5, 50),
      scheduledDate: today,
      recipientName: 'Matías Villalba',
      recipientPhone: '11 6712-3044',
      address: 'Av. Rivadavia 5140, Piso 8 C',
      locality: 'Caballito, CABA',
      postalCode: 'C1424',
      shippingType: 'Flex',
      status: 'Entregado',
      routeOrder: 1,
      proof: {
        photoDataUrl: buildSampleProofPhoto('FLX-483004', 'TechStore AR', 'Matías Villalba', 'Caballito, CABA'),
        receiverName: 'Jorge Villalba (Padre)',
        receiverDni: '18.430.912',
        notes: 'Dejado en portería autorizado por destinatario.',
        recordedAt: hoursAgo(2, 5),
      },
      history: [
        {
          id: 'h-106-1',
          timestamp: hoursAgo(5, 50),
          action: 'Envío ingresado al sistema',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-106-2',
          timestamp: hoursAgo(4, 5),
          action: 'Paquete escaneado y asignado (Tienda: TechStore AR)',
          status: 'Asignado',
          actor: 'Lucas Fernández',
        },
        {
          id: 'h-106-3',
          timestamp: hoursAgo(2, 5),
          action: 'Entrega confirmada con foto',
          status: 'Entregado',
          actor: 'Lucas Fernández',
          note: 'Recibió Jorge Villalba (DNI 18.430.912)',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },
    {
      id: 'shp-107',
      trackingCode: 'ECO-771120',
      storeId: 'st-moda',
      driverId: 'drv-lucas',
      assignedAt: hoursAgo(3, 45),
      createdAt: hoursAgo(5, 10),
      scheduledDate: today,
      recipientName: 'Agustina Ibarra',
      recipientPhone: '11 5820-9102',
      address: 'Av. de Mayo 385',
      locality: 'Ramos Mejía, GBA Oeste',
      postalCode: 'B1704',
      shippingType: 'E-commerce',
      status: 'En camino',
      routeOrder: 2,
      history: [
        {
          id: 'h-107-1',
          timestamp: hoursAgo(5, 10),
          action: 'Envío ingresado al sistema',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-107-2',
          timestamp: hoursAgo(3, 45),
          action: 'Paquete escaneado y asignado (Tienda: Moda Urbana)',
          status: 'Asignado',
          actor: 'Lucas Fernández',
        },
        {
          id: 'h-107-3',
          timestamp: hoursAgo(0, 50),
          action: 'Estado actualizado a En camino',
          status: 'En camino',
          actor: 'Lucas Fernández',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },
    {
      id: 'shp-108',
      trackingCode: 'PAR-902114',
      storeId: 'st-deco',
      driverId: 'drv-lucas',
      assignedAt: hoursAgo(3, 40),
      createdAt: hoursAgo(5, 0),
      scheduledDate: today,
      recipientName: 'Diego Salgado',
      recipientPhone: '11 4401-6629',
      address: 'Av. Corrientes 4280, Piso 5 D',
      locality: 'Almagro, CABA',
      postalCode: 'C1195',
      shippingType: 'Particular',
      status: 'Reprogramado',
      routeOrder: 3,
      proof: {
        notes: 'Cliente pidió coordinar entrega mañana después de las 14 hs.',
        recordedAt: hoursAgo(1, 10),
      },
      history: [
        {
          id: 'h-108-1',
          timestamp: hoursAgo(5, 0),
          action: 'Envío ingresado al sistema',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-108-2',
          timestamp: hoursAgo(3, 40),
          action: 'Paquete escaneado y asignado (Tienda: DecoHome)',
          status: 'Asignado',
          actor: 'Lucas Fernández',
        },
        {
          id: 'h-108-3',
          timestamp: hoursAgo(1, 10),
          action: 'Entrega reprogramada a solicitud del destinatario',
          status: 'Reprogramado',
          actor: 'Lucas Fernández',
          note: 'Entregar mañana después de las 14 hs.',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },

    // --- SOFÍA PEREYRA (2 paquetes) ---
    {
      id: 'shp-109',
      trackingCode: 'PAR-902155',
      storeId: 'st-botanica',
      driverId: 'drv-sofia',
      assignedAt: hoursAgo(4, 0),
      createdAt: hoursAgo(5, 40),
      scheduledDate: today,
      recipientName: 'Natalia Quiroz',
      recipientPhone: '11 5904-2281',
      address: 'Av. Mitre 740, Piso 1',
      locality: 'Avellaneda, GBA Sur',
      postalCode: 'B1870',
      shippingType: 'Particular',
      status: 'Entregado',
      routeOrder: 1,
      proof: {
        photoDataUrl: buildSampleProofPhoto('PAR-902155', 'Botánica Sur', 'Natalia Quiroz', 'Avellaneda, GBA Sur'),
        receiverName: 'Natalia Quiroz',
        receiverDni: '38.221.045',
        notes: 'Entregado sin novedades, paquete frágil ok.',
        recordedAt: hoursAgo(1, 50),
      },
      history: [
        {
          id: 'h-109-1',
          timestamp: hoursAgo(5, 40),
          action: 'Envío ingresado al sistema',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-109-2',
          timestamp: hoursAgo(4, 0),
          action: 'Paquete escaneado y asignado (Tienda: Botánica Sur)',
          status: 'Asignado',
          actor: 'Sofía Pereyra',
        },
        {
          id: 'h-109-3',
          timestamp: hoursAgo(1, 50),
          action: 'Entrega confirmada',
          status: 'Entregado',
          actor: 'Sofía Pereyra',
          note: 'Recibió Natalia Quiroz (DNI 38.221.045)',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },
    {
      id: 'shp-110',
      trackingCode: 'FLX-483089',
      storeId: 'st-norte',
      driverId: 'drv-sofia',
      assignedAt: hoursAgo(3, 50),
      createdAt: hoursAgo(5, 25),
      scheduledDate: today,
      recipientName: 'Hernán Cordero',
      recipientPhone: '11 6120-7789',
      address: 'Rivadavia 295, Local 2',
      locality: 'Quilmes, GBA Sur',
      postalCode: 'B1878',
      shippingType: 'Flex',
      status: 'Cancelado',
      routeOrder: 2,
      proof: {
        notes: 'Destinatario canceló la compra en plataforma antes de la llegada.',
        recordedAt: hoursAgo(1, 5),
      },
      history: [
        {
          id: 'h-110-1',
          timestamp: hoursAgo(5, 25),
          action: 'Envío ingresado al sistema',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-110-2',
          timestamp: hoursAgo(3, 50),
          action: 'Paquete escaneado y asignado (Tienda: Tienda Norte)',
          status: 'Asignado',
          actor: 'Sofía Pereyra',
        },
        {
          id: 'h-110-3',
          timestamp: hoursAgo(1, 5),
          action: 'Envío cancelado',
          status: 'Cancelado',
          actor: 'Sofía Pereyra',
          note: 'Compra cancelada por el destinatario.',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },

    // --- SIN ASIGNAR (2 paquetes listos para ser escaneados por un chofer) ---
    {
      id: 'shp-111',
      trackingCode: 'FLX-483201',
      storeId: 'st-moda',
      driverId: null,
      assignedAt: null,
      createdAt: hoursAgo(1, 30),
      scheduledDate: today,
      recipientName: 'Florencia Mansilla',
      recipientPhone: '11 5410-9932',
      address: 'Av. Triunvirato 4320, Piso 6 A',
      locality: 'Villa Urquiza, CABA',
      postalCode: 'C1431',
      shippingType: 'Flex',
      status: 'Sin asignar',
      routeOrder: 99,
      history: [
        {
          id: 'h-111-1',
          timestamp: hoursAgo(1, 30),
          action: 'Envío pre-cargado pendiente de colecta',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },
    {
      id: 'shp-112',
      trackingCode: 'ECO-771245',
      storeId: 'st-botanica',
      collectedByDriverId: 'drv-sofia',
      collectedAt: hoursAgo(1, 0),
      driverId: null,
      assignedAt: null,
      createdAt: hoursAgo(1, 15),
      scheduledDate: today,
      recipientName: 'Sebastián Molina',
      recipientPhone: '11 6380-4115',
      address: '9 de Julio 1340',
      locality: 'Lanús Este, GBA Sur',
      postalCode: 'B1824',
      shippingType: 'E-commerce',
      status: 'Colectado',
      routeOrder: 99,
      history: [
        {
          id: 'h-112-1',
          timestamp: hoursAgo(1, 15),
          action: 'Envío pre-cargado pendiente de colecta',
          status: 'Sin asignar',
          actor: 'Torre de Control',
        },
        {
          id: 'h-112-2',
          timestamp: hoursAgo(1, 0),
          action: 'Colectado en Botánica Sur y recibido en depósito',
          status: 'Colectado',
          actor: 'Sofía Pereyra',
        },
      ],
      storeSettled: false,
      driverSettled: false,
    },
  ];

  return {
    stores,
    drivers,
    shipments,
    settlements: [],
  };
}

export interface SimulatedScanTemplate {
  trackingCode: string;
  recipientName: string;
  recipientPhone: string;
  address: string;
  locality: string;
  postalCode: string;
  shippingType: ShippingType;
}

export const SIMULATED_SCAN_POOL: SimulatedScanTemplate[] = [
  {
    trackingCode: 'FLX-491024',
    recipientName: 'Valentina Paredes',
    recipientPhone: '11 6214-8821',
    address: 'Gorriti 4820, Piso 3 B',
    locality: 'Palermo, CABA',
    postalCode: 'C1414',
    shippingType: 'Flex',
  },
  {
    trackingCode: 'ECO-784112',
    recipientName: 'Ramiro Ledesma',
    recipientPhone: '11 5309-7412',
    address: 'Av. del Libertador 15240',
    locality: 'Acassuso, GBA Norte',
    postalCode: 'B1641',
    shippingType: 'E-commerce',
  },
  {
    trackingCode: 'FLX-491088',
    recipientName: 'Julieta Ocampos',
    recipientPhone: '11 4912-6603',
    address: 'Av. Acoyte 415, Piso 1 C',
    locality: 'Caballito, CABA',
    postalCode: 'C1405',
    shippingType: 'Flex',
  },
  {
    trackingCode: 'PAR-905310',
    recipientName: 'Nicolás Aguirre',
    recipientPhone: '11 5771-2308',
    address: 'Av. Olivos 3210',
    locality: 'Olivos, GBA Norte',
    postalCode: 'B1636',
    shippingType: 'Particular',
  },
  {
    trackingCode: 'FLX-491155',
    recipientName: 'Paula Domínguez',
    recipientPhone: '11 6099-1456',
    address: 'Av. Federico Lacroze 2345, Piso 7',
    locality: 'Colegiales, CABA',
    postalCode: 'C1426',
    shippingType: 'Flex',
  },
  {
    trackingCode: 'ECO-784209',
    recipientName: 'Ignacio Vera',
    recipientPhone: '11 5128-9087',
    address: 'Av. Hipólito Yrigoyen 4520',
    locality: 'Lanús Oeste, GBA Sur',
    postalCode: 'B1824',
    shippingType: 'E-commerce',
  },
];

export const SAMPLE_EXCEL_BATCH: Array<{
  trackingCodePrefix: string;
  storeIndex: number;
  recipientName: string;
  recipientPhone: string;
  address: string;
  locality: string;
  postalCode: string;
  shippingType: ShippingType;
}> = [
  {
    trackingCodePrefix: 'FLX',
    storeIndex: 0,
    recipientName: 'Luciano Báez',
    recipientPhone: '11 5642-1190',
    address: 'Av. Monroe 2740, Piso 2 B',
    locality: 'Belgrano, CABA',
    postalCode: 'C1428',
    shippingType: 'Flex',
  },
  {
    trackingCodePrefix: 'ECO',
    storeIndex: 1,
    recipientName: 'Candelaria Ruiz',
    recipientPhone: '11 6490-3321',
    address: 'Av. San Martín 2110',
    locality: 'Florida, GBA Norte',
    postalCode: 'B1602',
    shippingType: 'E-commerce',
  },
  {
    trackingCodePrefix: 'FLX',
    storeIndex: 2,
    recipientName: 'Tomás Echeverría',
    recipientPhone: '11 5198-7740',
    address: 'Av. Boedo 890, Piso 4 A',
    locality: 'Boedo, CABA',
    postalCode: 'C1218',
    shippingType: 'Flex',
  },
  {
    trackingCodePrefix: 'PAR',
    storeIndex: 3,
    recipientName: 'Mariana Giménez',
    recipientPhone: '11 6812-4095',
    address: 'Sarmiento 1125',
    locality: 'Morón, GBA Oeste',
    postalCode: 'B1708',
    shippingType: 'Particular',
  },
];
