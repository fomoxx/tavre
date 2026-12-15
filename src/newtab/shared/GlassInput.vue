<template>
  <div v-if="password" class="glass-input-wrap glass-field" :class="{ 'is-disabled': disabled }">
    <input
      ref="inputRef"
      :aria-label="ariaLabel || undefined"
      :type="revealed ? 'text' : 'password'"
      class="glass-input-inner"
      :value="value"
      :placeholder="placeholder"
      :disabled="disabled"
      :autocomplete="autocomplete"
      @input="handleInput"
      @change="handleChange"
      @keydown="(e) => emit('keydown', e)"
    />
    <button
      type="button"
      class="glass-input-toggle"
      :aria-label="revealed ? $t('hideSecret') : $t('showSecret')"
      :disabled="disabled"
      @click="revealed = !revealed"
    >
      <svg
        v-if="revealed"
        viewBox="0 0 24 24"
        width="15"
        height="15"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
      >
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      <svg v-else viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-6.4 0-10-7-10-7a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.4 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <line x1="2" y1="2" x2="22" y2="22" />
      </svg>
    </button>
  </div>
  <input
    v-else
    ref="inputRef"
    :aria-label="ariaLabel || undefined"
    :type="type"
    class="glass-input glass-field"
    :value="value"
    :placeholder="placeholder"
    :disabled="disabled"
    :autocomplete="autocomplete"
    @input="handleInput"
    @change="handleChange"
    @keydown="(e) => emit('keydown', e)"
  />
</template>

<script setup>
import { ref } from 'vue';

defineProps({
  ariaLabel: { type: String, default: '' },
  value: {
    type: [String, Number],
    default: '',
  },
  type: {
    type: String,
    default: 'text',
  },
  password: {
    type: Boolean,
    default: false,
  },
  placeholder: {
    type: String,
    default: '',
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  autocomplete: {
    type: String,
    default: 'off',
  },
});

const emit = defineEmits(['update:value', 'change', 'keydown']);
const inputRef = ref(null);
const revealed = ref(false);

const handleInput = (event) => {
  const next = event.target.value;
  emit('update:value', next);
};

const handleChange = (event) => {
  emit('change', event);
};

defineExpose({
  focus: () => inputRef.value?.focus?.(),
});
</script>

<style scoped lang="less">
.glass-input {
  width: 100%;
  min-height: 36px;
  height: 36px;
  padding: 0 12px;
  border-radius: var(--glass-radius-field);
  font: inherit;
  font-size: 13.5px;
  font-weight: 460;
  color: var(--text-main);
}

.glass-input-wrap {
  width: 100%;
  min-height: 36px;
  height: 36px;
  padding: 0 8px 0 12px;
  border-radius: var(--glass-radius-field);
  display: inline-flex;
  align-items: center;
  gap: 6px;

  &.is-disabled {
    opacity: 0.55;
  }
}

.glass-input-inner {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 13.5px;
  font-weight: 460;
  color: var(--text-main);

  &::placeholder {
    color: var(--text-muted);
    opacity: 1;
  }
}

.glass-input-toggle {
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    color var(--glass-dur) var(--glass-ease),
    background-color var(--glass-dur) var(--glass-ease);

  &:hover:not(:disabled) {
    color: var(--text-main);
    background-color: var(--glass-row-hover);
  }
}
</style>
