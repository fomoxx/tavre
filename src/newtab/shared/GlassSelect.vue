<template>
  <div ref="rootRef" class="glass-select" :class="{ 'is-open': open, 'is-disabled': disabled }">
    <button
      :id="id || undefined"
      ref="triggerRef"
      type="button"
      role="combobox"
      class="glass-select-trigger glass-field"
      :aria-label="ariaLabel || undefined"
      :aria-expanded="open ? 'true' : 'false'"
      aria-haspopup="listbox"
      :disabled="disabled"
      @click="toggleOpen"
      @keydown="handleTriggerKeydown"
    >
      <span class="glass-select-value">{{ selectedLabel }}</span>
      <span class="glass-select-arrow" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none">
          <path
            d="M4 6.25L8 10.25L12 6.25"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </span>
    </button>

    <Teleport to="body">
      <Transition name="glass-select-pop">
        <div
          v-if="open"
          ref="menuRef"
          role="listbox"
          class="glass-select-dropdown glass-panel"
          :style="dropdownStyle"
          @keydown.stop="handleMenuKeydown"
        >
          <button
            v-for="(option, index) in options"
            :key="String(option.value)"
            type="button"
            role="option"
            class="glass-select-option glass-row"
            :class="{
              selected: option.value === value,
              highlighted: index === highlightedIndex,
            }"
            :aria-selected="option.value === value ? 'true' : 'false'"
            @mouseenter="highlightedIndex = index"
            @click="selectOption(option)"
          >
            <span class="glass-select-option-label">{{ option.label }}</span>
            <svg
              v-if="option.value === value"
              class="glass-select-check"
              viewBox="0 0 16 16"
              width="13"
              height="13"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3.5 8.2L6.6 11.3L12.6 4.8"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps({
  id: {
    type: String,
    default: '',
  },
  ariaLabel: {
    type: String,
    default: '',
  },
  value: {
    type: [String, Number],
    default: '',
  },
  options: {
    type: Array,
    default: () => [],
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:value', 'change']);

const rootRef = ref(null);
const triggerRef = ref(null);
const menuRef = ref(null);
const open = ref(false);
const highlightedIndex = ref(0);
const dropdownRect = ref({ top: 0, left: 0, width: 180 });

const selectedOption = computed(() => props.options.find((opt) => opt.value === props.value) || null);
const selectedLabel = computed(() => selectedOption.value?.label ?? String(props.value ?? ''));

const dropdownStyle = computed(() => ({
  top: `${dropdownRect.value.top}px`,
  left: `${dropdownRect.value.left}px`,
  minWidth: `${dropdownRect.value.width}px`,
}));

const updatePosition = () => {
  const trigger = triggerRef.value;
  if (!trigger) return;
  const rect = trigger.getBoundingClientRect();
  const estimatedHeight = Math.min(260, props.options.length * 34 + 12);
  const spaceBelow = window.innerHeight - rect.bottom - 12;
  const placeAbove = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
  const top = placeAbove ? Math.max(8, rect.top - estimatedHeight - 6) : rect.bottom + 6;
  const left = Math.min(rect.left, Math.max(8, window.innerWidth - rect.width - 8));
  dropdownRect.value = {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(rect.width),
  };
};

const openMenu = async () => {
  if (props.disabled || !props.options.length) return;
  const currentIdx = props.options.findIndex((opt) => opt.value === props.value);
  highlightedIndex.value = currentIdx >= 0 ? currentIdx : 0;
  updatePosition();
  open.value = true;
  await nextTick();
  const activeOption = menuRef.value?.querySelector('.glass-select-option.selected');
  activeOption?.scrollIntoView?.({ block: 'nearest' });
};

const closeMenu = () => {
  open.value = false;
};

const toggleOpen = () => {
  if (open.value) closeMenu();
  else void openMenu();
};

const selectOption = (option) => {
  if (!option || props.disabled) return;
  const next = option.value;
  closeMenu();
  if (next !== props.value) {
    emit('update:value', next);
    emit('change', next);
  }
  triggerRef.value?.focus?.();
};

const moveHighlight = (delta) => {
  const total = props.options.length;
  if (!total) return;
  highlightedIndex.value = (highlightedIndex.value + delta + total) % total;
  nextTick(() => {
    const items = menuRef.value?.querySelectorAll('.glass-select-option');
    items?.[highlightedIndex.value]?.scrollIntoView?.({ block: 'nearest' });
  });
};

const handleTriggerKeydown = (event) => {
  if (props.disabled) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (!open.value) void openMenu();
    else moveHighlight(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    if (!open.value) void openMenu();
    else moveHighlight(-1);
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (!open.value) void openMenu();
    else if (props.options[highlightedIndex.value]) {
      selectOption(props.options[highlightedIndex.value]);
    }
  } else if (event.key === 'Escape' && open.value) {
    event.preventDefault();
    event.stopPropagation();
    closeMenu();
  }
};

const handleMenuKeydown = (event) => {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    moveHighlight(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    moveHighlight(-1);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (props.options[highlightedIndex.value]) {
      selectOption(props.options[highlightedIndex.value]);
    }
  } else if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeMenu();
    triggerRef.value?.focus?.();
  }
};

const handleOutsidePointerDown = (event) => {
  if (!open.value) return;
  const target = event.target;
  if (rootRef.value?.contains(target) || menuRef.value?.contains(target)) return;
  closeMenu();
};

const handleViewportChange = () => {
  if (open.value) updatePosition();
};

watch(
  () => props.disabled,
  (isDisabled) => {
    if (isDisabled) closeMenu();
  }
);

onMounted(() => {
  window.addEventListener('pointerdown', handleOutsidePointerDown, true);
  window.addEventListener('resize', handleViewportChange, { passive: true });
  window.addEventListener('scroll', handleViewportChange, true);
});

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', handleOutsidePointerDown, true);
  window.removeEventListener('resize', handleViewportChange);
  window.removeEventListener('scroll', handleViewportChange, true);
});
</script>

<style scoped lang="less">
.glass-select {
  position: relative;
  display: inline-flex;
  min-width: 0;
  width: 100%;
}

.glass-select-trigger {
  width: 100%;
  height: 36px;
  min-height: 36px;
  padding: 0 11px 0 12px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font: inherit;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text-main);
  cursor: pointer;
  text-align: left;

  &:disabled {
    cursor: default;
  }
}

.glass-select.is-open .glass-select-trigger {
  background-color: var(--glass-field-focus-bg);
  border-color: var(--glass-focus-border);
  box-shadow: var(--glass-field-focus-shadow);
}

.glass-select-value {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-main);
}

.glass-select-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  flex-shrink: 0;
  transition: transform var(--glass-dur) var(--glass-ease);
}

.glass-select.is-open .glass-select-arrow {
  transform: rotate(180deg);
  color: var(--text-main);
}

.glass-select-dropdown {
  position: fixed;
  z-index: 2200;
  max-height: 260px;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 5px;
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-family:
    Inter,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'Helvetica Neue',
    Arial,
    sans-serif;
}

.glass-select-option {
  width: 100%;
  min-height: 32px;
  padding: 6px 10px;
  border: none;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-sub);
  text-align: left;
  cursor: pointer;

  &.highlighted {
    background-color: var(--glass-row-hover);
    color: var(--text-main);
  }

  &.selected {
    color: var(--text-main);
    font-weight: 600;
  }
}

.glass-select-option-label {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.glass-select-check {
  flex-shrink: 0;
  color: var(--text-main);
}

.glass-select-pop-enter-active,
.glass-select-pop-leave-active {
  transition:
    opacity 130ms var(--glass-ease),
    transform 130ms var(--glass-ease);
  transform-origin: top center;
}

.glass-select-pop-enter-from,
.glass-select-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .glass-select-arrow,
  .glass-select-pop-enter-active,
  .glass-select-pop-leave-active {
    transition: none !important;
  }
}
</style>
