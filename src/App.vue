<script setup lang="ts">
import { onMounted, watch } from 'vue'
import { useGeolocation } from '@/composables/useGeolocation'
import { useStationsStore } from '@/stores/stations'
import MapView from '@/components/MapView.vue'
import Controls from '@/components/Controls.vue'
import LocationSearch from '@/components/LocationSearch.vue'
import StationList from '@/components/StationList.vue'

const { coords, status: geoStatus, error: geoError, request: requestLocation } = useGeolocation()
const store = useStationsStore()

watch(coords, (value) => {
  if (value) store.setUserLocationFromGeolocation(value)
})

onMounted(() => {
  store.loadStations()
  requestLocation()
})
</script>

<template>
  <div class="app-layout">
    <header class="app-header">
      <h1 class="app-header__title">SurtiGo</h1>
      <button
        v-if="geoStatus !== 'loading'"
        type="button"
        class="app-header__locate"
        @click="requestLocation"
      >
        {{ geoStatus === 'success' ? 'Actualizar ubicación' : 'Usar mi ubicación' }}
      </button>
    </header>

    <p v-if="geoStatus === 'error'" class="app-geo-error">{{ geoError }}</p>

    <div class="app-body">
      <aside class="sidebar">
        <LocationSearch />
        <Controls />
        <StationList />
      </aside>
      <section class="map-section">
        <MapView />
      </section>
    </div>
  </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(10px + env(safe-area-inset-top)) 16px 10px;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
  box-shadow: var(--shadow-sm);
  flex-shrink: 0;
  z-index: 1;
}

.app-header__title {
  font-size: 18px;
  font-weight: 700;
  color: var(--color-primary-dark);
  margin: 0;
}

.app-header__locate {
  border: none;
  background: var(--color-primary);
  color: #fff;
  border-radius: var(--radius-sm);
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.app-geo-error {
  margin: 0;
  padding: 8px 16px;
  background: #fef3f2;
  color: #b42318;
  font-size: 13px;
  flex-shrink: 0;
}

.app-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.sidebar {
  display: flex;
  flex-direction: column;
  order: 2;
  flex: 1;
  min-height: 0;
  background: var(--color-surface);
}

.map-section {
  order: 1;
  height: 42vh;
  flex-shrink: 0;
}

@media (min-width: 768px) {
  .app-body {
    flex-direction: row;
  }

  .sidebar {
    order: 1;
    width: 360px;
    flex-shrink: 0;
    border-right: 1px solid var(--color-border);
  }

  .map-section {
    order: 2;
    height: auto;
    flex: 1;
  }
}
</style>
