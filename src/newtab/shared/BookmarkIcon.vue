<template>
  <span
    ref="rootRef"
    class="bookmark-icon"
    :class="[
      showImage ? `tier-${tier}` : isPending ? 'loading' : 'monogram',
      { 'with-glow': glow && !mark, 'bundled-mark': mark && showImage },
    ]"
  >
    <span class="bookmark-icon-frame">
      <img
        v-if="showImage"
        class="bookmark-icon-image"
        :src="effectiveSrc"
        :class="{ 'bounded-art': artLimit }"
        :style="artLimit ? { '--art-limit': artLimit } : undefined"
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
// Source and presentation are independent. Launchers reserve the same plate
// while loading, for site favicons, and for the fallback initial.
import { computed, ref, watch } from 'vue';
import { localMark } from './localMarks.js';
import { activeFaviconProvider, DEFAULT_FAVICON_PROVIDER, useFavicon } from './favicon.js';

const props = defineProps({
  url: { type: String, default: '' },
  src: { type: String, default: '' },
  label: { type: String, default: '' },
  loading: { type: String, default: 'lazy' },
  launcher: Boolean,
  glow: { type: Boolean, default: true },
});

const rootRef = ref(null);
const failed = ref(false);
const natural = ref(0);

const resolved = useFavicon(() => props.url, {
  eager: props.loading === 'eager',
  elementRef: rootRef,
});

const original = computed(() => (props.url ? resolved.src.value : props.src));
const smallLauncher = computed(() => props.launcher && natural.value > 0 && natural.value < 52);
const localFailed = ref(false);
// An exact bundled vector can replace a tiny bitmap without a second remote lookup.
const mark = computed(
  () =>
    !localFailed.value &&
    (activeFaviconProvider.value === DEFAULT_FAVICON_PROVIDER || smallLauncher.value) &&
    localMark(props.url)
);
const effectiveSrc = computed(() => mark.value || original.value);
const isPending = computed(() => Boolean(props.url) && resolved.status.value === 'loading' && !failed.value);
const svgSource = computed(
  () =>
    Boolean(props.url && resolved.isSvg.value) ||
    /^(?:data:image\/svg\+xml|blob:.*\.svg)/i.test(effectiveSrc.value) ||
    /\.svg(?:$|\?)/i.test(effectiveSrc.value)
);

watch([() => props.url, original, activeFaviconProvider], () => {
  localFailed.value = false;
  failed.value = false;
  natural.value = 0;
});

const measure = (event) => {
  const image = event.target;
  if (mark.value || svgSource.value || image.getAttribute('src') !== original.value) return;
  natural.value = Math.max(image.naturalWidth, image.naturalHeight);
};

// Bound the artwork, not the hit target or its glass. A 16px source remains
// recognizable without stretching across a whole launcher.
const artLimit = computed(() => {
  if (!smallLauncher.value || mark.value) return '';
  return Math.max(24, natural.value) + 'px';
});

const onImageError = () => {
  if (mark.value) {
    localFailed.value = true;
    return;
  }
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
const letter = computed(() => (Array.from(String(props.label || '?').trim())[0] || '?').toUpperCase());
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

:is(.bundled-mark, .item-icon, .dock-icon) .bookmark-icon-frame {
  border-radius: 27%;
  @supports (corner-shape: superellipse(1.5)) {
    border-radius: var(--glass-mark-radius, 36%);
    corner-shape: var(--glass-curve);
  }
  background: #fff;
  box-shadow:
    0 1px 2px #12183215,
    0 3px 10px #12183217;
}
.bookmark-icon.bundled-mark .bookmark-icon-image {
  width: 66%;
  height: 66%;
  border-radius: 0;
  filter: none;
  object-fit: contain;
}
.bookmark-icon.bundled-mark .bookmark-icon-image[src$='/youtube.svg'] {
  width: 70%;
  height: 70%;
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

:root.dark .monogram:not(.item-icon, .dock-icon) .bookmark-icon-frame {
  background: linear-gradient(180deg, #74777f 0%, #565961 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 2px 6px rgba(0, 0, 0, 0.34);
}

.bookmark-icon-letter {
  font-weight: 650;
  line-height: 1;
}

/* Only launchers need a permanent backing against arbitrary wallpaper.
   Keep the site artwork intact, including square and transparent favicons. */
.bookmark-icon:is(.item-icon, .dock-icon) {
  .bookmark-icon-frame {
    background: #f8faff;
    color: #243853;
    box-shadow:
      inset 0 1px 0 #fff,
      inset 0 -1px 2px #8294b44d,
      0 1px 2px #0b16331a,
      0 3px 7px -3px #07132c38;
  }
  // Site favicons often contain their own background. Use the whole surface
  // and a single clip, with the plate visible only through transparent pixels.
  &:not(.bundled-mark) .bookmark-icon-image {
    width: 100%;
    height: 100%;
    object-fit: contain;
    border-radius: inherit;
    corner-shape: inherit;
    filter: none;
    &.bounded-art {
      width: min(76%, var(--art-limit));
      height: min(76%, var(--art-limit));
      border-radius: 18%;
      corner-shape: round;
    }
  }
  .bookmark-icon-placeholder {
    width: 56%;
    height: 56%;
    background: #7388a51c;
    box-shadow: none;
  }
}

// The artwork and its reflections share one silhouette. Apply the highlight
// above the image so an opaque favicon catches the same light as a glyph.
@media (prefers-reduced-transparency: no-preference) and (prefers-contrast: no-preference) and (forced-colors: none) {
  .bookmark-icon:is(.item-icon, .dock-icon) .bookmark-icon-frame {
    background:
      linear-gradient(148deg, #ffffffb8, #edffff16 56%, #c8deff50),
      ~'rgba(248,251,255,calc(.55 + .32 * var(--glass-tint-scale)))';
    box-shadow:
      0 1px 2px #0c20352b,
      0 5px 11px -4px #10294c42;
    &::after {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      border-radius: inherit;
      corner-shape: inherit;
      background:
        radial-gradient(85% 50% at 18% -8%, #ffffff70, transparent),
        linear-gradient(152deg, #ffffff20, transparent 47%, #2643770b 74%, #ffffff22);
      box-shadow:
        inset 1px 1px 1px #ffffffa8,
        inset -1px -1px 1px #ffffff64,
        inset 0 -4px 6px -3px #34599259;
    }
    @media (prefers-reduced-motion: no-preference) {
      &::before {
        content: '';
        position: absolute;
        inset: 0;
        z-index: 1;
        pointer-events: none;
        border-radius: inherit;
        corner-shape: inherit;
        background: ~'radial-gradient(70% 52% at calc(50% + var(--glass-nx) * 44%) calc(50% + var(--glass-ny) * 48%), #fff5, transparent)';
        opacity: var(--glass-hot);
        transition: opacity 140ms ease-out;
      }
    }
  }
}
@media (prefers-reduced-motion: reduce) {
  .bookmark-icon-frame {
    translate: none;
    scale: none;
    transition: none;
  }
}
</style>
