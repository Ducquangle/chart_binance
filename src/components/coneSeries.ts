import {
  customSeriesDefaultOptions,
  type CustomData,
  type CustomSeriesOptions,
  type CustomSeriesWhitespaceData,
  type ICustomSeriesPaneRenderer,
  type ICustomSeriesPaneView,
  type PaneRendererCustomData,
  type PriceToCoordinateConverter,
  type Time,
} from 'lightweight-charts';
import type { PriceRange } from '../analysis/volatilityCone';

export interface ConeData extends CustomData<Time> {
  p50: PriceRange;
  p80: PriceRange;
}

const BANDS = [
  { key: 'p80', fill: 'rgba(91, 156, 246, 0.14)' },
  { key: 'p50', fill: 'rgba(91, 156, 246, 0.24)' },
] as const;
const EDGE = 'rgba(91, 156, 246, 0.6)';

class ConeRenderer implements ICustomSeriesPaneRenderer {
  data: PaneRendererCustomData<Time, ConeData> | null = null;

  draw(target: Parameters<ICustomSeriesPaneRenderer['draw']>[0], toY: PriceToCoordinateConverter) {
    const bars = this.data?.bars ?? [];
    if (!this.data?.visibleRange || bars.length < 2) return;

    target.useMediaCoordinateSpace(({ context }) => {
      for (const { key, fill } of BANDS) {
        const upper = bars.map((bar) => [bar.x, toY(bar.originalData[key].upper) ?? 0] as const);
        const lower = bars.map((bar) => [bar.x, toY(bar.originalData[key].lower) ?? 0] as const);

        context.beginPath();
        for (const [x, y] of [...upper, ...lower.reverse()]) context.lineTo(x, y);
        context.closePath();
        context.fillStyle = fill;
        context.fill();

        if (key !== 'p80') continue;
        context.strokeStyle = EDGE;
        context.lineWidth = 1;
        for (const edge of [upper, lower]) {
          context.beginPath();
          for (const [x, y] of edge) context.lineTo(x, y);
          context.stroke();
        }
      }
    });
  }
}

/** Kiểu series riêng cho lightweight-charts, tô hai vùng xác suất lồng nhau. */
export class ConeSeries implements ICustomSeriesPaneView<Time, ConeData, CustomSeriesOptions> {
  private readonly coneRenderer = new ConeRenderer();

  priceValueBuilder({ p80 }: ConeData) {
    return [p80.lower, p80.upper];
  }

  isWhitespace(data: ConeData | CustomSeriesWhitespaceData<Time>): data is CustomSeriesWhitespaceData<Time> {
    return !('p80' in data);
  }

  renderer() {
    return this.coneRenderer;
  }

  update(data: PaneRendererCustomData<Time, ConeData>) {
    this.coneRenderer.data = data;
  }

  defaultOptions(): CustomSeriesOptions {
    return customSeriesDefaultOptions;
  }
}
