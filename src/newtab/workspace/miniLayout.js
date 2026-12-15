import { deriveLayout, getItemSpan } from './layout.js';

// Project one virtual desktop onto every preview, independent of the dimensions
// of the overview panel. No coordinates flow back to the workspace model.
export function miniLayout(items, density) {
  const width = 1200;
  const height = 576;
  const regions = [{ left: 264, right: 936, top: 226, bottom: 310 }];
  const layout = deriveLayout(items, width, density, regions, height, width);
  const { grid, origin, scale, cells } = layout;
  // A densely packed import may still extend below the board. Fit only the
  // rows beneath Search so the search hit area remains undisturbed.
  const anchor = regions[0].bottom;
  const bottom = Math.max(layout.height * scale, height);
  const projectY = (y) => (y <= anchor ? y : anchor + ((y - anchor) * (height - anchor)) / (bottom - anchor)) / height;
  return items.map((item) => {
    const { x, y } = cells.get(item.instanceId);
    const { cols, rows } = getItemSpan(item.size);
    const top = projectY((y * grid + origin.y) * scale);
    return {
      item,
      left: ((x * grid + origin.x) * scale) / width,
      top,
      width: (cols * grid * scale) / width,
      height: projectY(((y + rows) * grid + origin.y) * scale) - top,
    };
  });
}
