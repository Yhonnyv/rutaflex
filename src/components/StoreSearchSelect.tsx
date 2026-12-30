import { Check, ChevronDown, Search, Store as StoreIcon, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Store } from '../types/logistics';
import { formatARS } from '../utils/formatters';

interface StoreSearchSelectProps {
  stores: Store[];
  value: string;
  onChange: (storeId: string) => void;
  error?: string;
  disabled?: boolean;
  placeholder?: string;
  label?: string;
  required?: boolean;
  showRate?: boolean;
  includeInactive?: boolean;
}

export function StoreSearchSelect({
  stores,
  value,
  onChange,
  error,
  disabled = false,
  placeholder = 'Buscar y seleccionar tienda remitente...',
  label,
  required = false,
  showRate = false,
  includeInactive = false,
}: StoreSearchSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const availableStores = useMemo(
    () => (includeInactive ? stores : stores.filter((s) => s.active)),
    [stores, includeInactive]
  );

  const selectedStore = useMemo(
    () => stores.find((s) => s.id === value) ?? null,
    [stores, value]
  );

  const filteredStores = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return availableStores;
    return availableStores.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.modality.toLowerCase().includes(q)
    );
  }, [availableStores, query]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <label className="mb-1.5 flex items-center justify-between text-sm font-semibold text-slate-800">
          <span>
            {label}
            {required && <span className="ml-1 text-rose-600">*</span>}
          </span>
          {required && (
            <span className="text-xs font-medium text-slate-500">Obligatorio</span>
          )}
        </label>
      )}

      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
          error
            ? 'border-rose-500 ring-1 ring-rose-500/30 bg-rose-50/40'
            : open
              ? 'border-indigo-600 ring-2 ring-indigo-600/15'
              : selectedStore
                ? 'border-indigo-300 bg-indigo-50/30'
                : 'border-slate-300 hover:border-slate-400'
        } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <StoreIcon
            className={`h-4 w-4 shrink-0 ${
              error
                ? 'text-rose-600'
                : selectedStore
                  ? 'text-indigo-700'
                  : 'text-slate-400'
            }`}
          />
          {selectedStore ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">
                {selectedStore.name}
              </p>
              <p className="truncate text-xs text-slate-500">
                {selectedStore.modality}
                {showRate ? ` · ${formatARS(selectedStore.ratePerShipment)}/envío` : ''}
              </p>
            </div>
          ) : (
            <span className="truncate text-sm text-slate-500">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {selectedStore && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Limpiar tienda seleccionada"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange('');
                }
              }}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {error && (
        <p className="mt-1.5 text-xs font-semibold text-rose-600" role="alert">
          {error}
        </p>
      )}

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Escribí el nombre de la tienda..."
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filteredStores.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-slate-500">
                No se encontraron tiendas activas con "{query}".
              </div>
            ) : (
              filteredStores.map((store) => {
                const isSelected = store.id === value;
                return (
                  <button
                    key={store.id}
                    type="button"
                    onClick={() => {
                      onChange(store.id);
                      setOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 text-indigo-950'
                        : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {store.name}
                        {!store.active && (
                          <span className="ml-2 text-xs font-normal text-slate-400">
                            (Inactiva)
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        Modalidad {store.modality}
                        {showRate ? ` · ${formatARS(store.ratePerShipment)}` : ''}
                      </p>
                    </div>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-indigo-700" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
