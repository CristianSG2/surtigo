<script setup lang="ts">
import { computed, ref } from 'vue'
import { useStationsStore } from '@/stores/stations'
import { brandMatches } from '@/utils/brand'

const store = useStationsStore()

// Marcas más habituales en España: si están presentes en el radio actual se muestran
// como chip directo, para que el caso típico no requiera abrir el buscador.
const COMMON_BRANDS = ['REPSOL', 'MOEVE', 'BP', 'GALP', 'SHELL']

const query = ref('')
const showResults = ref(false)

const quickBrands = computed(() =>
  COMMON_BRANDS.filter((common) =>
    store.stationsInRadius.some(({ station }) => brandMatches(station.name, common)),
  ),
)

/** Chips visibles: las habituales presentes en el radio + cualquier otra ya elegida por búsqueda. */
const displayedBrands = computed(() => {
  const set = new Set(quickBrands.value)
  for (const brand of store.selectedBrands) set.add(brand)
  return [...set]
})

const suggestions = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return []
  const shown = new Set(displayedBrands.value)
  return store.availableBrands
    .filter((brand) => !shown.has(brand) && brand.toLowerCase().includes(q))
    .slice(0, 20)
})

function selectSuggestion(brand: string): void {
  store.toggleBrand(brand)
}

function handleBlur(): void {
  // pequeño margen para que el mousedown sobre un resultado se procese antes de ocultar la lista
  setTimeout(() => {
    showResults.value = false
  }, 150)
}
</script>

<template>
  <div class="filter-group">
    <span class="filter-label">Marca</span>

    <div v-if="displayedBrands.length > 0" class="filter-buttons">
      <button
        v-for="brand in displayedBrands"
        :key="brand"
        type="button"
        class="filter-chip"
        :class="{ 'filter-chip--active': store.selectedBrands.has(brand) }"
        @click="store.toggleBrand(brand)"
      >
        {{ brand }}
      </button>
    </div>

    <div class="brand-filter__search">
      <input
        id="brand-filter-input"
        v-model="query"
        type="text"
        name="brand-filter"
        autocomplete="off"
        aria-label="Buscar marca de gasolinera"
        placeholder="Buscar otra marca…"
        class="brand-filter__input"
        @input="showResults = true"
        @focus="showResults = suggestions.length > 0"
        @blur="handleBlur"
      />
      <ul v-if="showResults && suggestions.length > 0" class="brand-filter__results">
        <li
          v-for="brand in suggestions"
          :key="brand"
          class="brand-filter__result"
          @mousedown.prevent="selectSuggestion(brand)"
        >
          {{ brand }}
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.brand-filter__search {
  position: relative;
}

.brand-filter__input {
  width: 100%;
  border: 1px solid var(--color-border);
  background: var(--color-bg);
  color: var(--color-text);
  border-radius: var(--radius-sm);
  padding: 6px 10px;
  font-size: 13px;
}

.brand-filter__input:focus {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}

.brand-filter__results {
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  margin-top: 4px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-md);
  max-height: 200px;
  overflow-y: auto;
  z-index: 10;
}

.brand-filter__result {
  padding: 6px 10px;
  font-size: 13px;
  color: var(--color-text);
  cursor: pointer;
  border-bottom: 1px solid var(--color-border);
}

.brand-filter__result:last-child {
  border-bottom: none;
}

.brand-filter__result:hover {
  background: var(--color-bg);
}
</style>
