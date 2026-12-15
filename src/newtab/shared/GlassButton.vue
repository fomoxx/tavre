<template>
  <button
    type="button"
    class="glass-button glass-control"
    :class="{
      'glass-control-primary': type === 'primary',
      'is-loading': loading,
    }"
    :disabled="disabled || loading"
    @click="(e) => emit('click', e)"
  >
    <span v-if="loading" class="glass-button-spinner" aria-hidden="true">
      <svg viewBox="0 0 16 16" width="13" height="13" fill="none">
        <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.8" stroke-opacity="0.28" />
        <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    </span>
    <span class="glass-button-label"><slot /></span>
  </button>
</template>

<script setup>
defineProps({
  type: {
    type: String,
    default: 'default',
  },
  loading: {
    type: Boolean,
    default: false,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['click']);
</script>

<style scoped lang="less">
.glass-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 33px;
  padding: 0 14px;
  border-radius: var(--glass-radius-field);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  user-select: none;

  &:active:not(:disabled) {
    transform: scale(0.98);
  }
}

.glass-button-spinner {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  animation: glass-spin 0.75s linear infinite;
}

.glass-button-label {
  display: inline-flex;
  align-items: center;
}

@keyframes glass-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .glass-button-spinner {
    animation: none;
  }
}
</style>
