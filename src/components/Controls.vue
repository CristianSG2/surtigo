<script setup lang="ts">
import { useStationsStore, type SortBy } from '@/stores/stations'
import { FUEL_TYPES, FUEL_LABELS } from '@/types/fuel'
import BrandFilter from '@/components/BrandFilter.vue'
import FavoritesToggle from '@/components/FavoritesToggle.vue'

const store = useStationsStore()

const sortOptions: { value: SortBy; label: string }[] = [
  { value: 'distance', label: 'Distancia' },
  { value: 'price', label: 'Precio' },
]
</script>

<template>
  <div class="filter-panel">
    <div class="filter-group">
      <span class="filter-label">Combustible</span>
      <div class="filter-buttons">
        <button
          v-for="type in FUEL_TYPES"
          :key="type"
          type="button"
          class="filter-chip"
          :class="{ 'filter-chip--active': store.fuelType === type }"
          @click="store.setFuelType(type)"
        >
          {{ FUEL_LABELS[type] }}
        </button>
      </div>
    </div>

    <BrandFilter />

    <div class="filter-group">
      <span class="filter-label">Ordenar por</span>
      <div class="filter-buttons">
        <button
          v-for="option in sortOptions"
          :key="option.value"
          type="button"
          class="filter-chip"
          :class="{ 'filter-chip--active': store.sortBy === option.value }"
          @click="store.setSortBy(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <FavoritesToggle />
  </div>
</template>
