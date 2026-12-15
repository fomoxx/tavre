<template>
  <svg
    class="space-stamp"
    :data-stamp="stamp"
    viewBox="0 0 96 96"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
  >
    <defs>
      <linearGradient :id="id" x2="0" y2="1">
        <stop stop-color="var(--zenith)" />
        <stop offset=".68" stop-color="var(--horizon)" />
      </linearGradient>
    </defs>
    <path d="M0 0h96v96H0z" :fill="'url(#' + id + ')'" />
    <circle :cx="stamp === 'summit' || stamp === 'moon' ? 26 : 65" cy="31" r="13" fill="#fff7d8" />
    <template v-if="stamp === 'summit' || stamp === 'ice'">
      <path d="M0 51 17 37 27 44 54 14 71 39 79 32 96 53V96H0Z" fill="var(--far)" />
      <path d="m27 44 27-30 17 25-14-10 2 8-8-7-10 13 3-10z" fill="#fffdf6" />
      <path d="m54 14 3 15 2 8 19 21 5-6zM0 47l16 8 14-6 24 16 26-23 16 11v43H0" fill="var(--ridge)" />
      <path d="M0 59 22 64 54 81 96 53V96H0Z" fill="var(--near)" />
      <path d="M21 96 47 81 31 74 53 68 41 74 60 80 46 96" fill="var(--far)" />
    </template>
    <template v-else-if="stamp === 'dune' || stamp === 'moon'">
      <path d="M0 52Q17 35 31 43T69 45L96 36V96H0Z" fill="var(--far)" />
      <path d="M0 42C32 39 47 75 96 54V96H0" fill="var(--ridge)" />
      <path d="M96 48C62 43 42 79 0 75V96H96Z" fill="var(--horizon)" />
      <path d="M96 48C62 43 62 81 23 96H96Z" fill="var(--ridge)" />
      <path d="M0 66Q22 59 54 78T96 84V96H0Z" fill="var(--near)" />
    </template>
    <template v-else>
      <path d="M0 32Q22 30 42 48T96 41V96H0Z" fill="var(--far)" />
      <path d="M0 34Q25 41 39 52T96 50V96H0Z" fill="var(--ridge)" />
      <path d="M0 59H96V96H0Z" fill="var(--far)" />
      <path d="m53 60 26 0-20 2 12 2-20 1 17 2-7 1 16 2-34 0 16-3-7-3z" fill="var(--horizon)" />
      <path d="M96 49 78 55 72 61 96 62ZM0 50l39 15-19 3 37 9L96 70v26H0Z" fill="var(--near)" />
      <path
        v-for="(h, x) in [36, 28, 39, 47]"
        :key="x"
        :d="'M' + (3 + x * 7) + ' ' + h + 'l-6 22h3l-5 9h16l-4-9h2z'"
        fill="var(--near)"
      />
    </template>
    <path
      d="M15 22q3-1 6 2 2-5 6-5m1 10q2-1 4 1 1-3 4-3"
      fill="none"
      stroke="var(--near)"
      stroke-linecap="round"
      stroke-width="1.35"
    />
  </svg>
</template>
<script setup>
import { computed, useId } from 'vue';
import { stampFor } from './stamps.js';
const props = defineProps({ space: { type: Object, required: true } });
const stamp = computed(() => stampFor(props.space));
const id = useId();
</script>
<style scoped>
.space-stamp {
  display: block;
  flex: none;
  width: 21px;
  height: 21px;
  overflow: hidden;
  border-radius: 27%;
  @supports (corner-shape: superellipse(1.5)) {
    border-radius: 36%;
    corner-shape: var(--glass-curve);
  }
  box-shadow:
    0 0 0 1px #1b25331a,
    0 1px 2px #16203618;
  pointer-events: none;
}
[data-stamp='bay'] {
  --zenith: #6ec9ce;
  --horizon: #fff2bc;
  --far: #76c1b4;
  --ridge: #248e8c;
  --near: #10465b;
}
[data-stamp='summit'] {
  --zenith: #588ed9;
  --horizon: #ffddba;
  --far: #a2b8ed;
  --ridge: #546ead;
  --near: #233967;
}
[data-stamp='dune'] {
  --zenith: #e57967;
  --horizon: #ffcf82;
  --far: #ef985a;
  --ridge: #c4593b;
  --near: #7c3436;
}
[data-stamp='grove'] {
  --zenith: #9dc798;
  --horizon: #fff5a8;
  --far: #adc875;
  --ridge: #668d52;
  --near: #204f42;
}
[data-stamp='moon'] {
  --zenith: #473876;
  --horizon: #f1b4d1;
  --far: #c181c3;
  --ridge: #8250a6;
  --near: #442d72;
}
[data-stamp='ice'] {
  --zenith: #2d93c2;
  --horizon: #c1ffff;
  --far: #77bfdb;
  --ridge: #3686ae;
  --near: #183952;
}
</style>
