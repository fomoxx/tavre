<template>
  <button
    type="button"
    role="switch"
    class="glass-switch"
    :class="{ 'is-checked': checked, 'is-disabled': disabled }"
    :aria-checked="checked ? 'true' : 'false'"
    :disabled="disabled"
    @click="toggle"
    @keydown.space.prevent="toggle"
    @keydown.enter.prevent="toggle"
  >
    <span class="glass-switch-track">
      <span class="glass-switch-thumb"></span>
    </span>
  </button>
</template>

<script setup>
const props = defineProps({
  checked: {
    type: Boolean,
    default: false,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:checked', 'change']);

const toggle = () => {
  if (props.disabled) return;
  const next = !props.checked;
  emit('update:checked', next);
  emit('change', next);
};
</script>

<style scoped lang="less">
.glass-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  vertical-align: middle;
  flex-shrink: 0;
  border-radius: 999px;
  outline: none;

  &:focus-visible .glass-switch-track {
    outline: 2px solid var(--glass-focus-outline);
    outline-offset: 2px;
  }

  &.is-disabled {
    opacity: 0.5;
    cursor: default;
  }
}

.glass-switch-track {
  position: relative;
  width: 40px;
  height: 22px;
  border-radius: 999px;
  background-color: var(--glass-switch-bg);
  border: 1px solid var(--glass-control-border);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.08);
  transition:
    background-color var(--glass-dur) var(--glass-ease),
    border-color var(--glass-dur) var(--glass-ease),
    box-shadow var(--glass-dur) var(--glass-ease);
}

.glass-switch:hover:not(.is-disabled) .glass-switch-track {
  border-color: var(--glass-focus-border);
}

.glass-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow:
    0 1px 3px rgba(0, 0, 0, 0.24),
    inset 0 0.5px 0.5px rgba(255, 255, 255, 0.9);
  transition:
    transform 220ms var(--glass-spring, cubic-bezier(0.22, 1, 0.36, 1)),
    width 160ms var(--glass-ease),
    background-color var(--glass-dur) var(--glass-ease);
}

.glass-switch:active:not(.is-disabled) .glass-switch-thumb {
  width: 19px;
}

.glass-switch.is-checked .glass-switch-track {
  background-color: var(--button-primary-bg);
  border-color: transparent;
  box-shadow:
    inset 1px 1px 1px -0.5px rgba(255, 255, 255, 0.26),
    0 1px 2px rgba(0, 0, 0, 0.14);
}

.glass-switch.is-checked .glass-switch-thumb {
  transform: translateX(18px);
  background: var(--button-primary-color, #ffffff);
}

.glass-switch.is-checked:active:not(.is-disabled) .glass-switch-thumb {
  transform: translateX(15px);
}

@media (prefers-reduced-motion: reduce) {
  .glass-switch-track,
  .glass-switch-thumb {
    transition: none !important;
  }
}
</style>
