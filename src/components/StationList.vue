<script setup lang="ts">
import { nextTick, watch } from 'vue'
import { useStationsStore } from '@/stores/stations'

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
    <p v-if="store.loading" class="station-list__message">Cargando gasolineras…</p>
    <p v-else-if="store.error" class="station-list__message station-list__message--error">
      {{ store.error }}
    </p>
    <p v-else-if="!store.searchCenter" class="station-list__message">
      Indica tu ubicación (GPS o buscador) para ver las gasolineras cercanas.
    </p>
    <p v-else-if="store.sortedStations.length === 0" class="station-list__message">
      No hay gasolineras con este combustible en el radio seleccionado.
    </p>

    <ul v-else class="station-list__items">
      <li
        v-for="{ station, price, distanceKm } in store.sortedStations"
        :key="station.id"
        :ref="(el) => setItemRef(station.id, el as Element | null)"
        class="station-list__item"
        :class="{
          'station-list__item--cheapest': station.id === store.cheapestStationId,
          'station-list__item--selected': station.id === store.selectedStationId,
        }"
        @click="store.selectStation(station.id)"
      >
        <div class="station-list__info">
          <span v-if="station.id === store.cheapestStationId" class="station-list__badge">
            Más barata
          </span>
          <strong class="station-list__name">{{ station.name }}</strong>
          <span class="station-list__address">{{ station.address }}, {{ station.municipality }}</span>
        </div>
        <div class="station-list__stats">
          <span class="station-list__price">{{ formatPrice(price) }}</span>
          <span class="station-list__distance">{{ distanceKm.toFixed(1) }} km</span>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.station-list {
  flex: 1;
  overflow-y: auto;
}

.station-list__message {
  padding: 24px 16px;
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: center;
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
</style>
