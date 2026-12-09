<template>
  <Teleport to="body">
    <div v-if="toastState.items.length" class="glass-toast-host" aria-live="polite" aria-atomic="false">
      <TransitionGroup name="glass-toast">
        <div
          v-for="item in toastState.items"
          :key="item.id"
          class="glass-toast-item glass-panel"
          :class="`is-${item.type}`"
          role="status"
        >
          <span class="glass-toast-dot" aria-hidden="true"></span>
          <span class="glass-toast-text">{{ item.content }}</span>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup>
import { toastState } from './glassToast.js';
</script>

<style scoped lang="less">
.glass-toast-host {
  position: fixed;
  top: 46px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2500;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
  max-width: min(92vw, 520px);
}

.glass-toast-item {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: var(--glass-radius-sm, 10px);
  font-family:
    Inter,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'Helvetica Neue',
    Arial,
    sans-serif;
  font-size: 13px;
  font-weight: 550;
  line-height: 1.4;
  color: var(--text-main);
}

.glass-toast-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  flex-shrink: 0;
  background-color: var(--text-muted);
}

.glass-toast-item.is-success .glass-toast-dot {
  background-color: var(--status-ok);
}

.glass-toast-item.is-error .glass-toast-dot {
  background-color: var(--status-error);
}

.glass-toast-item.is-warning .glass-toast-dot {
  background-color: #d97706;
}

.glass-toast-enter-active,
.glass-toast-leave-active {
  transition:
    opacity 150ms var(--glass-ease),
    transform 150ms var(--glass-ease);
}

.glass-toast-enter-from,
.glass-toast-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .glass-toast-enter-active,
  .glass-toast-leave-active {
    transition: none !important;
  }
}
</style>
