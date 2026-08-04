<script setup lang="ts">
import { ref } from 'vue'
import { searchPlaces, type NominatimResult } from '@/api/nominatim'
import { useStationsStore } from '@/stores/stations'

const store = useStationsStore()

const query = ref('')
const results = ref<NominatimResult[]>([])
const isSearching = ref(false)
const searchError = ref<string | null>(null)
const showResults = ref(false)

let debounceTimer: ReturnType<typeof setTimeout> | undefined
let requestId = 0

function scheduleSearch(): void {
  clearTimeout(debounceTimer)
  searchError.value = null

  const trimmed = query.value.trim()
  if (trimmed.length < 3) {
    results.value = []
    return
  }

  debounceTimer = setTimeout(() => runSearch(trimmed), 450)
}

async function runSearch(text: string): Promise<void> {
  const currentRequestId = ++requestId
  isSearching.value = true
  try {
    const found = await searchPlaces(text)
    if (currentRequestId !== requestId) return // ya se lanzó otra búsqueda después: descartamos esta respuesta
    results.value = found
    showResults.value = true
  } catch {
    if (currentRequestId !== requestId) return
    searchError.value = 'No se ha podido buscar esa ubicación.'
  } finally {
    if (currentRequestId === requestId) isSearching.value = false
  }
}

function selectResult(result: NominatimResult): void {
  store.setSearchCenter({ lat: result.lat, lng: result.lng })
  query.value = result.displayName
  results.value = []
  showResults.value = false
}

function handleBlur(): void {
  // pequeño margen para que el mousedown sobre un resultado se procese antes de ocultar la lista
  setTimeout(() => {
    showResults.value = false
  }, 150)
}
</script>

<template>
  <div class="location-search">
    <input
      id="location-search-input"
      v-model="query"
      type="text"
      name="location-search"
      inputmode="search"
      autocomplete="off"
      aria-label="Buscar dirección o localidad"
      placeholder="Buscar dirección o localidad…"
      class="location-search__input"
      @input="scheduleSearch"
      @focus="showResults = results.length > 0"
      @blur="handleBlur"
    />
    <p v-if="searchError" class="location-search__error">{{ searchError }}</p>
    <ul v-if="showResults && results.length > 0" class="location-search__results">
      <li
        v-for="result in results"
        :key="`${result.lat}-${result.lng}`"
        class="location-search__result"
        @mousedown.prevent="selectResult(result)"
      >
        {{ result.displayName }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.location-search {
  position: relative;
  padding: 12px 16px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
}

.location-search__input {
  width: 100%;
  border: 1px solid var(--color-border);
  background: var(--color-bg);
  color: var(--color-text);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  font-size: 14px;
}

.location-search__input:focus {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}

.location-search__error {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--color-danger);
}

.location-search__results {
  position: absolute;
  left: 16px;
  right: 16px;
  top: 100%;
  margin-top: 4px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-md);
  max-height: 240px;
  overflow-y: auto;
  z-index: 10;
}

.location-search__result {
  padding: 8px 10px;
  font-size: 13px;
  color: var(--color-text);
  cursor: pointer;
  border-bottom: 1px solid var(--color-border);
}

.location-search__result:last-child {
  border-bottom: none;
}

.location-search__result:hover {
  background: var(--color-bg);
}
</style>
