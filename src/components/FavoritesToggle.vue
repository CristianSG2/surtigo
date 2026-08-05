<script setup lang="ts">
import { computed } from 'vue'
import { useStationsStore } from '@/stores/stations'

const store = useStationsStore()

const label = computed(() =>
  store.mode === 'fuel' ? 'Ver solo favoritas' : 'Ver solo favoritos',
)
</script>

<template>
  <div class="filter-group">
    <button
      type="button"
      class="filter-chip favorites-toggle"
      :class="{ 'filter-chip--active': store.showOnlyFavorites }"
      :aria-pressed="store.showOnlyFavorites"
      @click="store.toggleShowOnlyFavorites()"
    >
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
        <path
          d="M12 17.3l-5.4 3.3 1.4-6.1-4.7-4.1 6.2-.5L12 4.2l2.5 5.7 6.2.5-4.7 4.1 1.4 6.1z"
        />
      </svg>
      {{ label }}
    </button>
  </div>
</template>

<style scoped>
.favorites-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.favorites-toggle svg {
  fill: currentColor;
}
</style>
