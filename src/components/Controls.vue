<script setup lang="ts">
import { useStationsStore, RADIUS_OPTIONS_KM, type SortBy } from '@/stores/stations'
import { FUEL_TYPES, FUEL_LABELS } from '@/types/fuel'

const store = useStationsStore()

const sortOptions: { value: SortBy; label: string }[] = [
  { value: 'distance', label: 'Distancia' },
  { value: 'price', label: 'Precio' },
]
</script>

<template>
  <div class="controls">
    <div class="controls__group">
      <span class="controls__label">Combustible</span>
      <div class="controls__buttons">
        <button
          v-for="type in FUEL_TYPES"
          :key="type"
          type="button"
          class="controls__button"
          :class="{ 'controls__button--active': store.fuelType === type }"
          @click="store.setFuelType(type)"
        >
          {{ FUEL_LABELS[type] }}
        </button>
      </div>
    </div>

    <div class="controls__group">
      <span class="controls__label">Radio</span>
      <div class="controls__buttons">
        <button
          v-for="km in RADIUS_OPTIONS_KM"
          :key="km"
          type="button"
          class="controls__button"
          :class="{ 'controls__button--active': store.radiusKm === km }"
          @click="store.setRadiusKm(km)"
        >
          {{ km }} km
        </button>
      </div>
    </div>

    <div class="controls__group">
      <span class="controls__label">Ordenar por</span>
      <div class="controls__buttons">
        <button
          v-for="option in sortOptions"
          :key="option.value"
          type="button"
          class="controls__button"
          :class="{ 'controls__button--active': store.sortBy === option.value }"
          @click="store.setSortBy(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.controls {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
}

.controls__group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.controls__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.controls__buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.controls__button {
  border: 1px solid var(--color-border);
  background: var(--color-bg);
  color: var(--color-text);
  border-radius: var(--radius-sm);
  padding: 6px 10px;
  font-size: 13px;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s;
}

.controls__button--active {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-on-primary);
}
</style>
