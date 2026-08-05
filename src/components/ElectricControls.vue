<script setup lang="ts">
import { useStationsStore } from '@/stores/stations'
import {
  connectorLabel,
  POWER_CATEGORIES,
  POWER_CATEGORY_LABELS,
} from '@/types/charger'
import FavoritesToggle from '@/components/FavoritesToggle.vue'

const store = useStationsStore()
</script>

<template>
  <div class="filter-panel">
    <div class="filter-group">
      <span class="filter-label">Tipo de conector</span>
      <div v-if="store.availableConnectorTypes.length > 0" class="filter-buttons">
        <button
          v-for="type in store.availableConnectorTypes"
          :key="type"
          type="button"
          class="filter-chip"
          :class="{ 'filter-chip--active': store.selectedConnectorTypes.has(type) }"
          @click="store.toggleConnectorType(type)"
        >
          {{ connectorLabel(type) }}
        </button>
      </div>
      <p v-else class="electric-controls__hint">
        Sin puntos de recarga en el radio actual.
      </p>
    </div>

    <div class="filter-group">
      <span class="filter-label">Potencia</span>
      <div class="filter-buttons">
        <button
          v-for="category in POWER_CATEGORIES"
          :key="category"
          type="button"
          class="filter-chip"
          :class="{ 'filter-chip--active': store.selectedPowerCategories.has(category) }"
          @click="store.togglePowerCategory(category)"
        >
          {{ POWER_CATEGORY_LABELS[category] }}
        </button>
      </div>
    </div>

    <FavoritesToggle />
  </div>
</template>

<style scoped>
.electric-controls__hint {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-muted);
}
</style>
