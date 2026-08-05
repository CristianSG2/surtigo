<script setup lang="ts">
import { useStationsStore, RADIUS_OPTIONS_KM } from '@/stores/stations'

const store = useStationsStore()
</script>

<template>
  <div class="filter-panel">
    <div class="filter-group">
      <span class="filter-label">Radio</span>
      <div class="filter-buttons">
        <button
          v-for="km in RADIUS_OPTIONS_KM"
          :key="km"
          type="button"
          class="filter-chip"
          :class="{ 'filter-chip--active': store.radiusKm === km }"
          @click="store.setRadiusKm(km)"
        >
          {{ km }} km
        </button>
      </div>
    </div>
  </div>
</template>
