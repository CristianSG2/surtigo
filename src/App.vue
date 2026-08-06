<script setup lang="ts">
import { onMounted, watch } from 'vue'
import { useGeolocation } from '@/composables/useGeolocation'
import { useColorScheme } from '@/composables/useColorScheme'
import { useStationsStore } from '@/stores/stations'
import MapView from '@/components/MapView.vue'
import ModeSelector from '@/components/ModeSelector.vue'
import Controls from '@/components/Controls.vue'
import ElectricControls from '@/components/ElectricControls.vue'
import RadiusSelector from '@/components/RadiusSelector.vue'
import LocationSearch from '@/components/LocationSearch.vue'
import StationList from '@/components/StationList.vue'

const { coords, status: geoStatus, error: geoError, request: requestLocation } = useGeolocation()
const store = useStationsStore()
const { scheme, toggleScheme } = useColorScheme()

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
      <div class="app-header__actions">
        <button
          type="button"
          class="app-header__theme-toggle"
          :aria-label="scheme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
          @click="toggleScheme"
        >
          <svg
            v-if="scheme === 'dark'"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="12" r="5" />
            <line x1="12" y1="1" x2="12" y2="3" />
            <line x1="12" y1="21" x2="12" y2="23" />
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
            <line x1="1" y1="12" x2="3" y2="12" />
            <line x1="21" y1="12" x2="23" y2="12" />
            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
          </svg>
          <svg
            v-else
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        </button>
        <button
          v-if="geoStatus !== 'loading'"
          type="button"
          class="app-header__locate"
          @click="requestLocation"
        >
          {{ geoStatus === 'success' ? 'Actualizar ubicación' : 'Usar mi ubicación' }}
        </button>
      </div>
    </header>

    <p v-if="geoStatus === 'error'" class="app-geo-error">{{ geoError }}</p>

    <div class="app-body">
      <aside class="sidebar">
        <ModeSelector />
        <LocationSearch />
        <RadiusSelector />
        <Transition name="mode-fade" mode="out-in">
          <Controls v-if="store.mode === 'fuel'" key="fuel" />
          <ElectricControls v-else key="electric" />
        </Transition>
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
  color: var(--color-primary);
  margin: 0;
}

.app-header__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.app-header__theme-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--color-border);
  background: var(--color-bg);
  color: var(--color-text);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.app-header__locate {
  border: none;
  background: var(--color-primary);
  color: var(--color-on-primary);
  border-radius: var(--radius-sm);
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.app-geo-error {
  margin: 0;
  padding: 8px 16px;
  background: var(--color-danger-bg);
  color: var(--color-danger);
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
  /* min-width:0 evita que el min-content de textos nowrap (direcciones largas) del
     listado ensanche el sidebar por encima de su flex-basis en escritorio. */
  min-width: 0;
  min-height: 0;
  background: var(--color-surface);
  /* Los filtros (marca, favoritas, etc.) han ido creciendo y en móvil ya no siempre
     caben junto al listado en el alto restante bajo el mapa. En vez de depender de
     que StationList tenga espacio libre para su propio scroll interno (que colapsaba
     a 0 si no lo había), el sidebar entero hace scroll como un único bloque. */
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

/* Transición suave del panel de filtros al cambiar de modo (carburante <-> eléctrico) */
.mode-fade-enter-active,
.mode-fade-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}

.mode-fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.mode-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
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
    flex: 0 0 360px;
    border-right: 1px solid var(--color-border);
  }

  .map-section {
    order: 2;
    height: auto;
    flex: 1;
  }
}
</style>
