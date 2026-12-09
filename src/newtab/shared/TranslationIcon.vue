<template>
  <span class="translation-icon" aria-hidden="true">
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.1"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M4 5h9" />
      <path d="M9 3v2" />
      <path d="M10.5 5c-.6 3.4-2.4 6-5.5 7.8" />
      <path d="M5.5 8.5c1.1 1.7 2.6 3 4.5 3.9" />
      <path d="M13 19l4-9 4 9" />
      <path d="M14.2 16.3h5.6" />
    </svg>
  </span>
</template>

<style scoped lang="less">
.translation-icon {
  width: var(--dock-icon-size, 32px);
  height: var(--dock-icon-size, 32px);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-sub);
  transition:
    transform 0.18s ease,
    color 0.16s ease;

  svg {
    width: 78%;
    height: 78%;
  }
}
</style>
