<script setup lang="ts">
import { useStationsStore, type EnergyMode } from '@/stores/stations'

const store = useStationsStore()

const modes: { value: EnergyMode; label: string }[] = [
  { value: 'fuel', label: 'Carburante' },
  { value: 'electric', label: 'Eléctrico' },
]
</script>

<template>
  <div class="mode-selector">
    <button
      v-for="m in modes"
      :key="m.value"
      type="button"
      class="mode-selector__button"
      :class="{ 'mode-selector__button--active': store.mode === m.value }"
      :aria-pressed="store.mode === m.value"
      @click="store.setMode(m.value)"
    >
      {{ m.label }}
    </button>
  </div>
</template>

<style scoped>
.mode-selector {
  display: flex;
  gap: 6px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
}

.mode-selector__button {
  flex: 1;
  border: 1px solid var(--color-border);
  background: var(--color-bg);
  color: var(--color-text);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s;
}

.mode-selector__button--active {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-on-primary);
}
</style>
