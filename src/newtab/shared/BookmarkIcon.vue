<template>
  <span
    ref="rootRef"
    class="bookmark-icon"
    :class="[showImage ? `tier-${tier}` : isPending ? 'loading' : 'monogram', { 'with-glow': glow }]"
  >
    <span class="bookmark-icon-frame">
      <img
        v-if="showImage"
        class="bookmark-icon-image"
        :src="effectiveSrc"
        alt=""
        draggable="false"
        :loading="loading"
        decoding="async"
        @load="measure"
        @error="onImageError"
      />
      <span v-else-if="isPending" class="bookmark-icon-placeholder" aria-hidden="true"></span>
      <span v-else class="bookmark-icon-letter" aria-hidden="true">{{ letter }}</span>
    </span>
  </span>
</template>

<script setup>
// Favicons sit directly on the glass as clean circles with a thin drop-shadow that follows the
// icon's own alpha silhouette rather than an opaque sticker plate. Vectors and >= 32px bitmaps
// fill the circular frame; tiny 16px rasters stay slightly smaller so they stay crisp.
import { computed, ref, watch } from 'vue';
import { useFavicon } from './favicon.js';

const props = defineProps({
  url: { type: String, default: '' },
  src: { type: String, default: '' },
  label: { type: String, default: '' },
  loading: { type: String, default: 'lazy' },
  glow: { type: Boolean, default: true },
});

const rootRef = ref(null);
const failed = ref(false);
const natural = ref(0);

const resolved = useFavicon(() => props.url, {
  eager: props.loading === 'eager',
  elementRef: rootRef,
});

const effectiveSrc = computed(() => (props.url ? resolved.src.value : props.src));
const isPending = computed(() => Boolean(props.url) && resolved.status.value === 'loading' && !failed.value);
const svgSource = computed(
  () =>
    Boolean(props.url && resolved.isSvg.value) ||
    /^(?:data:image\/svg\+xml|blob:.*\.svg)/i.test(effectiveSrc.value) ||
    /\.svg(?:$|\?)/i.test(effectiveSrc.value)
);

watch(
  () => [props.url, props.src, effectiveSrc.value],
  () => {
    failed.value = false;
    natural.value = 0;
  }
);

const measure = (event) => {
  natural.value = event.target.naturalWidth || 0;
};

const onImageError = () => {
  failed.value = true;
  if (props.url && resolved.direct.value) {
    resolved.markError();
  }
};

const showImage = computed(() => Boolean(effectiveSrc.value) && !failed.value);
const tier = computed(() => {
  if (svgSource.value || !natural.value || natural.value >= 32) return 'rich';
  return 'small';
});
const letter = computed(() => (String(props.label || '?').trim()[0] || '?').toUpperCase());
</script>

<style scoped lang="less">
.bookmark-icon {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: 50%;
  pointer-events: none;
}

.bookmark-icon-frame {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  translate: ~'calc(var(--glass-nx) * var(--glass-hot) * 2px) calc(var(--glass-ny) * var(--glass-hot) * 2px - var(--glass-hot) * 1px)';
  scale: ~'calc(1 + 0.06 * var(--glass-hot))';
  transition:
    translate 0.16s ease,
    scale 0.2s var(--glass-ease);
}

.bookmark-icon-image {
  position: relative;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 50%;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.14)) drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.08));
  -webkit-user-drag: none;
}

.tier-small .bookmark-icon-image {
  width: 66%;
  height: 66%;
  object-fit: contain;
}

/* Dark mode: a soft radial light pool behind the icon keeps dark glyphs legible on dark glass. */
:root.dark .bookmark-icon.with-glow:not(.monogram):not(.loading)::before {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgba(255, 255, 255, 0.28),
    rgba(255, 255, 255, 0.1) 62%,
    rgba(255, 255, 255, 0)
  );
}

:root.dark .bookmark-icon-image {
  filter: drop-shadow(0 0 1px rgba(255, 255, 255, 0.45)) drop-shadow(0 2px 5px rgba(0, 0, 0, 0.36));
}

.bookmark-icon-placeholder {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.45) 0%, rgba(228, 230, 236, 0.35) 100%);
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.06);
}

:root.dark .bookmark-icon-placeholder {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.06) 100%);
}

.monogram .bookmark-icon-frame {
  background: linear-gradient(180deg, #b8bbc4 0%, #8f939d 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.35),
    0 2px 5px rgba(0, 0, 0, 0.12),
    0 1px 2px rgba(0, 0, 0, 0.06);
  color: #ffffff;
}

:root.dark .monogram .bookmark-icon-frame {
  background: linear-gradient(180deg, #74777f 0%, #565961 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 2px 6px rgba(0, 0, 0, 0.34);
}

.bookmark-icon-letter {
  font-weight: 650;
  line-height: 1;
}

@media (prefers-reduced-motion: reduce) {
  .bookmark-icon-frame {
    translate: none;
    scale: none;
    transition: none;
  }
}
</style>
