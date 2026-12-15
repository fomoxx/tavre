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
  box-shadow:
    inset 0 1px 3px #0d1a3529,
    inset 0 -1px 1px #ffffff36;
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
  top: 1px;
  left: 1px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background-color: #fff;
  box-shadow:
    0 1px 3px #0b142c40,
    0 0 0 0.5px #0001;
  transition: transform 240ms var(--glass-spring);
}

.glass-switch.is-checked .glass-switch-track {
  background-color: var(--button-primary-bg);
  border-color: transparent;
  box-shadow:
    inset 0 1px 3px #0f307652,
    inset 0 -1px 1px #fff3;
}

.glass-switch.is-checked .glass-switch-thumb {
  transform: translateX(18px);
}

@media (prefers-reduced-transparency: no-preference) and (prefers-contrast: no-preference) and (forced-colors: none) {
  .glass-switch-thumb {
    background-color: #fbfdffd6;
    background-image: linear-gradient(150deg, white, #fff3 46%, #b5d1ff36 70%, white);
    box-shadow:
      inset 1px 1px 1px #fff,
      inset -1px -1px 1px #fffd,
      0 1px 3px #11214f47;
    transition:
      transform 240ms var(--glass-spring),
      background-color 140ms var(--glass-ease);
  }
  .glass-switch:active:not(:disabled) .glass-switch-thumb {
    background-color: #f1f7ff70;
  }
}

@media (prefers-reduced-motion: no-preference) {
  // Stretch inwards around a fixed outside edge. No width change or reflow.
  .glass-switch:active:not(:disabled) .glass-switch-thumb {
    transform: translateX(2px) scale(1.22, 1.04);
    transition-duration: 100ms;
  }
  .glass-switch.is-checked:active:not(:disabled) .glass-switch-thumb {
    transform: translateX(16px) scale(1.22, 1.04);
  }
}

@media (forced-colors: active) {
  .glass-switch-track {
    border-color: ButtonText !important;
  }
  .glass-switch-thumb {
    background-color: ButtonText;
    forced-color-adjust: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .glass-switch-track,
  .glass-switch-thumb {
    transition: none !important;
  }
}
</style>
