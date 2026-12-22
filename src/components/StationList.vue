<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { useStationsStore } from '@/stores/stations'
import { connectorLabel, type Charger } from '@/types/charger'

const store = useStationsStore()
const itemRefs = new Map<string, HTMLLIElement>()

function setItemRef(id: string, el: Element | null): void {
  if (el instanceof HTMLLIElement) {
    itemRefs.set(id, el)
  } else {
    itemRefs.delete(id)
  }
}

function formatPrice(price: number): string {
  return `${price.toFixed(3)} €/L`
}

/** Resumen corto de conectores para el listado: "Tipo 2 · 22 kW ×12". */
function connectorSummary(charger: Charger): string[] {
  return charger.connectors.map((c) => {
    const power = c.powerKw !== null ? ` · ${c.powerKw} kW` : ''
    const count = c.count > 1 ? ` ×${c.count}` : ''
    return `${connectorLabel(c.type)}${power}${count}`
  })
}

const emptyMessage = computed(() =>
  store.mode === 'fuel'
    ? 'No hay gasolineras con este combustible en el radio seleccionado.'
    : 'No hay puntos de recarga con estos filtros en el radio seleccionado.',
)

const loadingMessage = computed(() =>
  store.mode === 'fuel' ? 'Cargando gasolineras…' : 'Cargando puntos de recarga…',
)

watch(
  () => store.selectedStationId,
  async (id) => {
    if (!id) return
    await nextTick()
    itemRefs.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  },
)
</script>

<template>
  <div class="station-list">
    <p
      v-if="store.mode === 'fuel' && store.dataNotice && !store.loading"
      class="station-list__notice"
      role="status"
    >
      {{ store.dataNotice }}
    </p>

    <p v-if="store.loading" class="station-list__message">{{ loadingMessage }}</p>
    <p v-else-if="store.error" class="station-list__message station-list__message--error">
      {{ store.error }}
    </p>
    <p v-else-if="!store.searchCenter" class="station-list__message">
      Indica tu ubicación (GPS o buscador) para ver los resultados cercanos.
    </p>
    <p v-else-if="store.sortedPoints.length === 0" class="station-list__message">
      {{ emptyMessage }}
    </p>

    <ul v-else class="station-list__items">
      <li
        v-for="point in store.sortedPoints"
        :key="point.id"
        :ref="(el) => setItemRef(point.id, el as Element | null)"
        class="station-list__item"
        :class="{
          'station-list__item--cheapest': point.id === store.cheapestPointId,
          'station-list__item--selected': point.id === store.selectedStationId,
        }"
        @click="store.selectStation(point.id)"
      >
        <div class="station-list__info">
          <span v-if="point.id === store.cheapestPointId" class="station-list__badge">
            Más barata
          </span>
          <strong class="station-list__name">{{ point.name }}</strong>
          <span class="station-list__address">
            {{ point.kind === 'fuel' ? point.station.address : point.charger.address }},
            {{ point.kind === 'fuel' ? point.station.municipality : point.charger.municipality }}
          </span>
          <div v-if="point.kind === 'charger'" class="station-list__connectors">
            <span
              v-for="(label, i) in connectorSummary(point.charger)"
              :key="i"
              class="station-list__connector"
            >
              {{ label }}
            </span>
          </div>
        </div>
        <div class="station-list__stats">
          <span v-if="point.kind === 'fuel'" class="station-list__price">
            {{ formatPrice(point.price) }}
          </span>
          <span class="station-list__distance">{{ point.distanceKm.toFixed(1) }} km</span>
        </div>
        <button
          type="button"
          class="station-list__fav"
          :class="{ 'station-list__fav--active': store.isFavorite(point.kind, point.id) }"
          :aria-pressed="store.isFavorite(point.kind, point.id)"
          :aria-label="
            store.isFavorite(point.kind, point.id) ? 'Quitar de favoritas' : 'Marcar como favorita'
          "
          @click.stop="store.toggleFavorite(point.kind, point.id)"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              d="M12 17.3l-5.4 3.3 1.4-6.1-4.7-4.1 6.2-.5L12 4.2l2.5 5.7 6.2.5-4.7 4.1 1.4 6.1z"
            />
          </svg>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.station-list {
  /* En móvil el listado no reserva su propio hueco con scroll interno: crece con su
     contenido y es el .sidebar (ver App.vue) el que hace scroll como bloque junto a
     los filtros. En escritorio sí hay alto de sobra, así que recupera el scroll
     propio para mantener los filtros fijos mientras solo se desplaza el listado. */
}

@media (min-width: 768px) {
  .station-list {
    flex: 1;
    overflow-y: auto;
  }
}

.station-list__message {
  padding: 24px 16px;
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: center;
}

.station-list__notice {
  margin: 0.75rem 1rem 0;
  padding: 0.5rem 0.75rem;
  border-radius: 8px;
  font-size: 0.85rem;
  line-height: 1.35;
  color: var(--color-text);
  background: var(--color-selected-bg);
  border: 1px solid var(--color-selected);
}

.station-list__message--error {
  color: var(--color-danger);
}

.station-list__items {
  display: flex;
  flex-direction: column;
  padding-bottom: env(safe-area-inset-bottom);
}

.station-list__item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--color-border);
  cursor: pointer;
}

.station-list__item--cheapest {
  background: var(--color-cheapest-bg);
}

.station-list__item--selected {
  background: var(--color-selected-bg);
  box-shadow: inset 3px 0 0 var(--color-selected);
}

.station-list__info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.station-list__badge {
  align-self: flex-start;
  background: var(--color-cheapest);
  color: var(--color-on-primary);
  font-size: 10px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 4px;
  margin-bottom: 4px;
}

.station-list__name {
  font-size: 14px;
  color: var(--color-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.station-list__address {
  font-size: 12px;
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.station-list__connectors {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;
}

.station-list__connector {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-charger);
  background: var(--color-charger-bg);
  border-radius: 4px;
  padding: 1px 6px;
  white-space: nowrap;
}

.station-list__stats {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  flex-shrink: 0;
}

.station-list__price {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text);
}

.station-list__distance {
  font-size: 12px;
  color: var(--color-text-muted);
}

.station-list__fav {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
  color: var(--color-text-muted);
}

.station-list__fav svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linejoin: round;
}

.station-list__fav--active {
  color: var(--color-selected);
}

.station-list__fav--active svg {
  fill: currentColor;
  stroke: currentColor;
}
</style>
