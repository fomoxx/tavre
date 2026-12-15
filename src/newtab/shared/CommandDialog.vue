<template>
  <div
    v-if="visible"
    class="command-dialog-overlay glass-scrim"
    :style="{ zIndex: Number(zIndex) }"
    @click.self="onOverlayClick"
  >
    <div
      ref="dialog"
      v-glass-lens
      class="command-dialog glass-panel glass-modal"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      tabindex="-1"
    >
      <div class="dialog-header">
        <div class="dialog-title">{{ title }}</div>
        <button class="close-btn glass-control" :aria-label="$t('close')" @click="onCancel">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
      <div class="dialog-content">
        <slot></slot>
      </div>
      <div v-if="showFooter" class="dialog-footer">
        <button v-if="showCancel" class="command-btn cancel-btn glass-control" @click="onCancel">
          {{ cancelText }}
        </button>
        <button class="command-btn confirm-btn glass-control glass-control-primary" @click="onConfirm">
          {{ confirmText }}
        </button>
      </div>
    </div>
  </div>
</template>

<script>
const openDialogStack = [];
</script>

<script setup>
import { onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue';
import { captureDialogFocus } from './dialogFocus.js';

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  title: {
    type: String,
    default: '',
  },
  confirmText: {
    type: String,
    default: 'Confirm',
  },
  cancelText: {
    type: String,
    default: 'Cancel',
  },
  showCancel: {
    type: Boolean,
    default: true,
  },
  showFooter: {
    type: Boolean,
    default: true,
  },
  zIndex: {
    type: Number,
    default: 1000,
  },
  autoClose: { type: Boolean, default: true },
  closeOnOverlay: {
    type: Boolean,
    default: true,
  },
});

const emit = defineEmits(['update:visible', 'confirm', 'cancel']);
const dialog = ref(null);
let restoreFocus;
const dialogId = Symbol('command-dialog');

const pushDialog = () => {
  if (!openDialogStack.includes(dialogId)) openDialogStack.push(dialogId);
};

const popDialog = () => {
  const index = openDialogStack.indexOf(dialogId);
  if (index >= 0) openDialogStack.splice(index, 1);
};

watch(
  () => props.visible,
  (isOpen) => {
    if (isOpen) {
      restoreFocus = captureDialogFocus();
      pushDialog();
      nextTick(() => {
        if (dialog.value && !dialog.value.contains(document.activeElement)) dialog.value.focus({ preventScroll: true });
      });
    } else {
      popDialog();
      restoreFocus?.();
      restoreFocus = null;
    }
  },
  { immediate: true }
);

const onConfirm = () => {
  emit('confirm');
  if (props.autoClose) emit('update:visible', false);
};

const onCancel = () => {
  emit('cancel');
  emit('update:visible', false);
};

const onOverlayClick = () => {
  if (!props.closeOnOverlay) return;
  onCancel();
};

const handleKeydown = (e) => {
  if (!props.visible || openDialogStack[openDialogStack.length - 1] !== dialogId) return;
  if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
  if (e.key === 'Tab' && dialog.value && !document.querySelector('.glass-select-dropdown')) {
    const controls = [
      ...dialog.value.querySelectorAll('a[href],button:enabled,input:enabled,textarea:enabled,[tabindex="0"]'),
    ].filter((el) => el.getClientRects().length);
    const index = controls.indexOf(document.activeElement);
    if (controls.length && (index === -1 || index === (e.shiftKey ? 0 : controls.length - 1))) {
      e.preventDefault();
      controls.at(e.shiftKey ? -1 : 0).focus();
    }
    return;
  }
  if (e.key === 'Escape') {
    onCancel();
  } else if (
    props.showFooter &&
    e.key === 'Enter' &&
    !e.shiftKey &&
    !e.target.closest('button, textarea, [role=combobox]')
  ) {
    e.preventDefault();
    onConfirm();
  }
};

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  popDialog();
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<style lang="less" scoped>
.command-dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  animation: fadeIn 110ms var(--glass-ease);
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.command-dialog {
  display: flex;
  flex-direction: column;
  border-radius: var(--glass-radius-lg);
  width: min(92vw, 720px);
  max-width: 560px;
  max-height: min(86vh, 920px);
  color: var(--text-main);
  overflow: hidden;
  outline: none;
}
.dialog-header {
  flex: 0 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 16px;
  border-bottom: 1px solid var(--glass-separator);
  background: transparent;
}

.dialog-title {
  color: var(--text-main);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
}

.close-btn {
  line-height: 1;
  padding: 4px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;

  &:active {
    transform: scale(0.95);
  }
}

.dialog-content {
  flex: 1 1 auto;
  min-height: 0;
  padding: 14px 16px;
  font-size: 12px;
  line-height: 1.6;
  overflow-y: auto;

  :deep(::placeholder) {
    color: var(--text-muted);
    opacity: 1;
  }

  &::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }

  &::-webkit-scrollbar-thumb {
    background-color: var(--line-strong);
    border-radius: 999px;

    &:hover {
      background-color: var(--text-muted);
    }
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }
}

.dialog-footer {
  flex: 0 0 auto;
  padding: 10px 16px;
  text-align: right;
  border-top: 1px solid var(--glass-separator);
  background: transparent;
  display: flex;
  justify-content: flex-end;
  gap: 8px;

  .command-btn {
    height: 32px;
    padding: 0 16px;
    border-radius: var(--glass-radius-field);
    font-size: 12px;
    font-weight: 600;

    &:active {
      transform: scale(0.98);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .command-dialog-overlay,
  .command-dialog {
    animation: none;
  }

  .dialog-footer .command-btn {
    transition: none !important;
  }
}
</style>
