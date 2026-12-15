const MAX_PINNED_BOOKMARKS = 10;
const getDockConstraints = (
  viewportWidth = 1440,
  { showActionBar = true, showWallpaperButton = true, short = false } = {}
) => {
  const compact = viewportWidth <= 820;
  // On desktop the two ambient tool groups share the bottom edge with the Dock.
  let gutter = 16;
  if (showActionBar || showWallpaperButton) {
    if (viewportWidth > 940) gutter = 200;
    if (viewportWidth > 1100) gutter = showActionBar ? 348 : 304;
    if (short && viewportWidth >= 520 && viewportWidth <= 940) gutter = showActionBar ? 164 : 120;
  }
  const maxWidth = Math.max(160, Math.min(Math.floor(viewportWidth * 0.9), viewportWidth - 2 * gutter));
  const baseItemSize = compact ? 40 : 44;
  const baseGap = compact ? 8 : 10;
  const basePadX = compact ? 12 : 18;
  const basePadY = 10;
  const minItemSize = compact ? 40 : 44;
  const minGap = 8;
  const minPadX = 10;
  const minPadY = 10;

  return {
    compact,
    maxWidth,
    baseItemSize,
    baseGap,
    basePadX,
    basePadY,
    minItemSize,
    minGap,
    minPadX,
    minPadY,
    maxPinnedBookmarks: MAX_PINNED_BOOKMARKS,
  };
};

const getDockLayoutMetrics = (viewportWidth = 1440, pinnedCount = 0, utilityCount = 1, settings) => {
  const constraints = getDockConstraints(viewportWidth, settings);
  const totalPinnedCount = Math.max(pinnedCount, 0);
  const reservedUtilityCount = Math.max(Number(utilityCount) || 0, 1);
  const capacity = Math.floor(
    (constraints.maxWidth - constraints.minPadX * 2 - 2 + constraints.minGap) /
      (constraints.minItemSize + constraints.minGap)
  );
  const overflow = totalPinnedCount + reservedUtilityCount > capacity;
  const visiblePinnedCount = Math.max(
    0,
    Math.min(totalPinnedCount, capacity - reservedUtilityCount - Number(overflow))
  );
  const itemCount = visiblePinnedCount + reservedUtilityCount + Number(overflow);
  const naturalWidth =
    itemCount * constraints.baseItemSize +
    Math.max(itemCount - 1, 0) * constraints.baseGap +
    constraints.basePadX * 2 +
    2;
  const scale = naturalWidth > constraints.maxWidth ? constraints.maxWidth / naturalWidth : 1;
  const gap = Math.max(Math.floor(constraints.baseGap * scale), constraints.minGap);
  const padX = constraints.minPadX;
  const itemSize = Math.min(
    constraints.baseItemSize,
    Math.floor((constraints.maxWidth - padX * 2 - 2 - (itemCount - 1) * gap) / itemCount)
  );
  const padY = Math.max(Math.round(constraints.basePadY * scale), constraints.minPadY);
  const iconSize = Math.max(Math.round(itemSize * 0.92), 26);
  const fallbackFontSize = Math.max(Math.round(itemSize * 0.33), 15);
  const shellWidth = itemCount * itemSize + Math.max(itemCount - 1, 0) * gap + padX * 2 + 2;

  return {
    ...constraints,
    visiblePinnedCount,
    overflowCount: totalPinnedCount - visiblePinnedCount,
    utilityCount: reservedUtilityCount,
    itemCount,
    shellWidth,
    itemSize,
    gap,
    padX,
    padY,
    iconSize,
    fallbackFontSize,
  };
};

// Magnification under the pointer, as on the macOS Dock: a cosine falloff that reaches about two
// items to each side. It peaks at 24%, less where the gap is tight, so two neighbours never grow
// into each other and the Dock never widens (only transforms change).
const dockMagnification = (distance, itemSize, gap = 14) => {
  const reach = itemSize * 2.2;
  const offset = Math.abs(distance);
  if (!(reach > 0) || !(offset < reach)) return 1;
  const max = Math.min(0.24, (0.9 * gap) / itemSize);
  return 1 + (max * (Math.cos((Math.PI * offset) / reach) + 1)) / 2;
};

export { MAX_PINNED_BOOKMARKS, dockMagnification, getDockConstraints, getDockLayoutMetrics };
