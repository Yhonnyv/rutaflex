import {
  CheckCircle2,
  Edit3,
  Plus,
  Power,
  Search,
  Store as StoreIcon,
  X,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { Shipment, Store, StoreModality } from '../../types/logistics';
import { formatARS } from '../../utils/formatters';

export interface StoreFormValues {
  name: string;
  ratePerShipment: number;
  modality: StoreModality;
  contactName?: string;
  contactPhone?: string;
  active: boolean;
}

interface StoresManagerProps {
  stores: Store[];
  shipments: Shipment[];
  onCreateStore: (values: StoreFormValues) => void;
  onUpdateStore: (storeId: string, values: StoreFormValues) => void;
  onToggleActive: (storeId: string) => void;
}

const MODALITIES: StoreModality[] = ['Flex', 'E-commerce', 'Particular', 'Mixta'];

export function StoresManager({
  stores,
  shipments,
  onCreateStore,
  onUpdateStore,
  onToggleActive,
}: StoresManagerProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);

  const [name, setName] = useState('');
  const [rate, setRate] = useState('4200');
  const [modality, setModality] = useState<StoreModality>('Flex');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [active, setActive] = useState(true);
  const [error, setError] = useState('');

  const filteredStores = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return stores;
    return stores.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.modality.toLowerCase().includes(q) ||
        (s.contactName ?? '').toLowerCase().includes(q)
    );
  }, [stores, search]);

  const openCreateModal = () => {
    setEditingStore(null);
    setName('');
    setRate('4200');
    setModality('Flex');
    setContactName('');
    setContactPhone('');
    setActive(true);
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (store: Store) => {
    setEditingStore(store);
    setName(store.name);
    setRate(String(store.ratePerShipment));
    setModality(store.modality);
    setContactName(store.contactName ?? '');
    setContactPhone(store.contactPhone ?? '');
    setActive(store.active);
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const parsedRate = Number(rate);

    if (!cleanName) {
      setError('El nombre de la tienda es obligatorio.');
      return;
    }

    const duplicate = stores.some(
      (s) =>
        s.name.toLowerCase() === cleanName.toLowerCase() &&
        s.id !== editingStore?.id
    );
    if (duplicate) {
      setError('Ya existe otra tienda con ese nombre.');
      return;
    }

    if (Number.isNaN(parsedRate) || parsedRate <= 0) {
      setError('Ingresá una tarifa por envío válida mayor a $0.');
      return;
    }

    const payload: StoreFormValues = {
      name: cleanName,
      ratePerShipment: Math.round(parsedRate),
      modality,
      contactName: contactName.trim() || undefined,
      contactPhone: contactPhone.trim() || undefined,
      active,
    };

    if (editingStore) {
      onUpdateStore(editingStore.id, payload);
    } else {
      onCreateStore(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            Clientes remitentes · Sincronizados al instante con el escáner del chofer
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Gestión de Tiendas
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 text-sm font-bold text-white hover:bg-indigo-800 transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Nueva tienda
        </button>
      </div>

      {/* Buscador */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar tienda, modalidad o contacto..."
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none"
          />
        </div>
        <p className="text-xs font-medium text-slate-500 tabular-nums">
          {stores.filter((s) => s.active).length} activas de {stores.length} tiendas
        </p>
      </div>

      {/* Tabla de Tiendas */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <th className="py-3 pl-5 pr-3">Tienda</th>
                <th className="px-3 py-3">Modalidad</th>
                <th className="px-3 py-3 text-right">Tarifa / envío</th>
                <th className="px-3 py-3">Contacto</th>
                <th className="px-3 py-3 text-right">Envíos (Entreg.)</th>
                <th className="px-3 py-3">Estado</th>
                <th className="py-3 pl-3 pr-5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredStores.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                    No se encontraron tiendas para &ldquo;{search}&rdquo;.
                  </td>
                </tr>
              ) : (
                filteredStores.map((store) => {
                  const totalPackages = shipments.filter((s) => s.storeId === store.id).length;
                  const deliveredPackages = shipments.filter(
                    (s) => s.storeId === store.id && s.status === 'Entregado'
                  ).length;

                  return (
                    <tr
                      key={store.id}
                      className={`hover:bg-slate-50/70 ${!store.active ? 'opacity-65' : ''}`}
                    >
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                            <StoreIcon className="h-4 w-4" />
                          </div>
                          <span className="font-bold text-slate-900">{store.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-slate-700 font-medium">
                        {store.modality}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatARS(store.ratePerShipment)}
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="text-xs font-semibold text-slate-800">
                          {store.contactName || '—'}
                        </p>
                        {store.contactPhone && (
                          <p className="font-mono text-xs text-slate-500">
                            {store.contactPhone}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                        <span className="font-bold text-slate-900">{totalPackages}</span>{' '}
                        <span className="text-emerald-700">({deliveredPackages})</span>
                      </td>
                      <td className="px-3 py-3.5">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-bold ${
                            store.active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {store.active ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(store)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleActive(store.id)}
                            title={store.active ? 'Desactivar tienda' : 'Activar tienda'}
                            className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                              store.active
                                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            {store.active ? 'Pausar' : 'Activar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Crear / Editar Tienda */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="store-modal-title"
        >
          <div className="animate-sheet-up w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 id="store-modal-title" className="text-base font-bold text-slate-900">
                {editingStore ? 'Editar tienda' : 'Nueva tienda cliente'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nombre de la tienda <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  placeholder="Ej: Mercado Norte, Calzado Sur..."
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tarifa por envío (ARS) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={50}
                    value={rate}
                    onChange={(e) => {
                      setRate(e.target.value);
                      setError('');
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Modalidad
                  </label>
                  <select
                    value={modality}
                    onChange={(e) => setModality(e.target.value as StoreModality)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-indigo-600 focus:outline-none"
                  >
                    {MODALITIES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Contacto
                  </label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Nombre"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Teléfono
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="11 5555-0000"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-1 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                />
                Tienda activa (disponible inmediatamente para choferes)
              </label>

              {error && (
                <p className="text-xs font-semibold text-rose-600" role="alert">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-indigo-700 px-4 text-sm font-bold text-white hover:bg-indigo-800"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {editingStore ? 'Guardar cambios' : 'Crear tienda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
