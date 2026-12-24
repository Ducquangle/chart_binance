import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  createChart,
  createSeriesMarkers,
  type AutoscaleInfo,
  type IChartApi,
  type IPriceLine,
  type CustomSeriesOptions,
  type CustomSeriesWhitespaceData,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useRef, useState } from 'react';
import { AVERAGE_WEEKS, type AveragePoint, type ForecastPoint } from '../analysis/longTerm';
import type { MarketAnalysis, SwingPoint } from '../analysis/marketStructure';
import type { ConePoint } from '../analysis/volatilityCone';
import { INTERVAL_SPECS, advanceTime } from '../config/intervals';
import type { Candle, Interval } from '../types/market';
import { formatPercent, formatPrice, formatVolume } from '../utils/format';
import { ConeSeries, type ConeData } from './coneSeries';

const COLORS = {
  background: '#0b0e11',
  grid: '#1e2329',
  border: '#2b3139',
  text: '#848e9c',
  up: '#0ecb81',
  down: '#f6465d',
  upVolume: 'rgba(14, 203, 129, 0.45)',
  downVolume: 'rgba(246, 70, 93, 0.45)',
  average: '#f0b90b',
  longForecast: '#c084fc',
};

const INITIAL_VISIBLE_BARS = 120;
/** Coin mới niêm yết có thể chỉ có vài nến; chừa chỗ trống để nến không quá to. */
const MIN_VISIBLE_BARS = 20;
/** Khoảng trống bên phải để nhãn giá không che đoạn cuối của đường dự đoán. */
const LABEL_MARGIN_BARS = 14;
/** Màn hình điện thoại: nhãn chữ sẽ che hết phần dự đoán, nên chỉ giữ nhãn giá có màu và hiện ít nến hơn. */
const COMPACT_QUERY = '(max-width: 639px)';
const COMPACT_VISIBLE_BARS = 50;
const COMPACT_MARGIN_BARS = 2;

/**
 * Thư viện luôn hiển thị theo UTC, nên dịch timestamp để trục hiện giờ địa phương.
 * Dùng một độ lệch cố định để các mốc không bị trùng khi đổi giờ mùa hè.
 */
const LOCAL_OFFSET_SECONDS = -new Date().getTimezoneOffset() * 60;

interface PriceChartProps {
  candles: Candle[];
  analysis: MarketAnalysis;
  cone: ConePoint[] | null;
  interval: Interval;
  pricePrecision: number;
  /** Đường trung bình dài hạn theo tuần; rỗng thì không vẽ. */
  average: AveragePoint[];
  /** Đường dự đoán hướng chỉ dành cho ngắn hạn. */
  showForecast: boolean;
  /** Đường dự đoán dài hạn; null thì không vẽ. */
  longForecast: ForecastPoint[] | null;
}

interface ChartHandles {
  chart: IChartApi;
  candles: ISeriesApi<'Candlestick'>;
  volume: ISeriesApi<'Histogram'>;
  cone: ISeriesApi<'Custom', Time, ConeData | CustomSeriesWhitespaceData<Time>, CustomSeriesOptions>;
  bullish: ISeriesApi<'Line'>;
  bearish: ISeriesApi<'Line'>;
  average: ISeriesApi<'Line'>;
  longForecast: ISeriesApi<'Line'>;
  markers: ISeriesMarkersPluginApi<Time>;
  resistance: IPriceLine | null;
  support: IPriceLine | null;
  /** Mảng nến đã vẽ lần trước, để biết cần cập nhật từng nến hay nạp lại toàn bộ. */
  drawn: Candle[];
}

function toMarker(swing: SwingPoint, time: UTCTimestamp): SeriesMarker<Time> {
  const isHigh = swing.kind === 'high';
  const color =
    swing.label === null ? COLORS.text : swing.label === 'HH' || swing.label === 'HL' ? COLORS.up : COLORS.down;
  return {
    time,
    color,
    position: isHigh ? 'aboveBar' : 'belowBar',
    shape: isHigh ? 'arrowDown' : 'arrowUp',
    text: swing.label ?? '',
  };
}

export function PriceChart({
  candles,
  analysis,
  cone,
  interval,
  pricePrecision,
  average,
  showForecast,
  longForecast,
}: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const handlesRef = useRef<ChartHandles | null>(null);
  const levelsRef = useRef<number[]>([]);
  const [compact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  const [hoveredTime, setHoveredTime] = useState<number | null>(null);

  const { intraday, logScale, projectionBars } = INTERVAL_SPECS[interval];
  const timeOffset = intraday ? LOCAL_OFFSET_SECONDS : 0;

  useEffect(() => {
    const chart = createChart(containerRef.current!, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: COLORS.background },
        textColor: COLORS.text,
        panes: { separatorColor: COLORS.border, separatorHoverColor: COLORS.border },
      },
      grid: { vertLines: { color: COLORS.grid }, horzLines: { color: COLORS.grid } },
      rightPriceScale: {
        borderColor: COLORS.border,
        mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
      },
      timeScale: { borderColor: COLORS.border, timeVisible: intraday, secondsVisible: false },
      crosshair: { mode: 0 },
    });

    // Thêm trước để nằm dưới nến và các đường khác.
    const coneSeries = chart.addCustomSeries(new ConeSeries(), { priceLineVisible: false, lastValueVisible: false });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: COLORS.up,
      downColor: COLORS.down,
      wickUpColor: COLORS.up,
      wickDownColor: COLORS.down,
      borderVisible: false,
      // Màu trung tính để không lẫn với đường hỗ trợ/kháng cự.
      priceLineColor: COLORS.text,
      priceLineStyle: LineStyle.Dotted,
      // Giữ đường hỗ trợ/kháng cự trong khung nhìn.
      autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
        const info = original();
        if (!info?.priceRange) return info;
        const { minValue, maxValue } = info.priceRange;
        return {
          ...info,
          priceRange: {
            minValue: Math.min(minValue, ...levelsRef.current),
            maxValue: Math.max(maxValue, ...levelsRef.current),
          },
        };
      },
    });

    const volumeSeries = chart.addSeries(
      HistogramSeries,
      {
        priceFormat: { type: 'custom', formatter: formatVolume, minMove: 0.01 },
        priceLineVisible: false,
        lastValueVisible: false,
      },
      1,
    );
    // Thang log chỉ dành cho giá; với khối lượng nó làm mọi cột trông cao bằng nhau.
    volumeSeries.priceScale().applyOptions({ mode: PriceScaleMode.Normal });
    chart.panes()[0].setStretchFactor(4);
    chart.panes()[1].setStretchFactor(1);

    const projectionOptions = {
      lineStyle: LineStyle.Dashed,
      lineWidth: 3,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    } as const;

    handlesRef.current = {
      chart,
      candles: candleSeries,
      volume: volumeSeries,
      cone: coneSeries,
      bullish: chart.addSeries(LineSeries, { ...projectionOptions, color: COLORS.up }),
      bearish: chart.addSeries(LineSeries, { ...projectionOptions, color: COLORS.down }),
      longForecast: chart.addSeries(LineSeries, {
        ...projectionOptions,
        color: COLORS.longForecast,
        title: compact ? '' : 'Dự đoán dài hạn',
      }),
      average: chart.addSeries(LineSeries, {
        color: COLORS.average,
        lineWidth: 2,
        priceLineVisible: false,
        crosshairMarkerVisible: false,
        title: compact ? '' : `TB ${AVERAGE_WEEKS} tuần`,
      }),
      markers: createSeriesMarkers(candleSeries, []),
      resistance: null,
      support: null,
      drawn: [],
    };

    chart.subscribeCrosshairMove(({ time }) => {
      setHoveredTime(typeof time === 'number' ? time - timeOffset : null);
    });

    return () => {
      handlesRef.current = null;
      chart.remove();
    };
  }, [intraday, logScale, timeOffset, compact]);

  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles) return;
    const priceFormat = { type: 'price', precision: pricePrecision, minMove: 10 ** -pricePrecision } as const;
    const { bullish, bearish, average, longForecast } = handles;
    for (const series of [handles.candles, handles.cone, bullish, bearish, average, longForecast]) {
      series.applyOptions({ priceFormat });
    }
  }, [pricePrecision, interval, timeOffset]);

  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles || candles.length === 0) return;
    const chartTime = (time: number) => (time + timeOffset) as UTCTimestamp;
    const toBar = ({ time, open, high, low, close }: Candle) => ({ time: chartTime(time), open, high, low, close });
    const toVolume = ({ time, open, close, volume }: Candle) => ({
      time: chartTime(time),
      value: volume,
      color: close >= open ? COLORS.upVolume : COLORS.downVolume,
    });

    const { drawn } = handles;
    const isIncremental = drawn.length > 0 && candles[0] === drawn[0] && candles.length >= drawn.length;
    if (isIncremental) {
      for (const candle of candles.slice(drawn.length - 1)) {
        handles.candles.update(toBar(candle));
        handles.volume.update(toVolume(candle));
      }
    } else {
      handles.candles.setData(candles.map(toBar));
      handles.volume.setData(candles.map(toVolume));
    }
    handles.drawn = candles;

    handles.markers.setMarkers(analysis.swings.map((swing) => toMarker(swing, chartTime(swing.time))));

    const lastTime = candles[candles.length - 1].time;
    const futureTime = (offset: number) => chartTime(advanceTime(lastTime, interval, offset));
    handles.cone.setData(cone?.map(({ offset, p50, p80 }) => ({ time: futureTime(offset), p50, p80 })) ?? []);
    for (const direction of ['bullish', 'bearish'] as const) {
      const projection = showForecast && analysis.projections.find((item) => item.direction === direction);
      const verb = direction === 'bullish' ? 'tăng' : 'giảm';
      const title = analysis.trend === 'sideways' ? `Kịch bản ${verb}` : `Dự đoán ${verb}`;
      handles[direction].applyOptions({ title: compact ? '' : title });
      handles[direction].setData(
        projection
          ? projection.path.map(({ offset, price }) => ({ time: futureTime(offset), value: price }))
          : [],
      );
    }

    handles.longForecast.setData(
      longForecast?.map(({ offset, price }) => ({ time: futureTime(offset), value: price })) ?? [],
    );

    if (drawn.length === 0) {
      handles.chart.timeScale().setVisibleLogicalRange({
        from: Math.max(
          candles.length - (compact ? COMPACT_VISIBLE_BARS : INITIAL_VISIBLE_BARS),
          Math.min(-2, candles.length - MIN_VISIBLE_BARS),
        ),
        to: candles.length + projectionBars + (compact ? COMPACT_MARGIN_BARS : LABEL_MARGIN_BARS),
      });
    }
  }, [candles, analysis, cone, interval, projectionBars, timeOffset, showForecast, longForecast, compact]);

  const firstTime = candles[0].time;
  useEffect(() => {
    // Tuần mở vào thứ Hai nên trùng với một nến ngày hoặc tuần, còn nến tháng thì không có mốc trùng.
    const points = interval === '1M' ? [] : average.filter(({ time }) => time >= firstTime);
    handlesRef.current?.average.setData(
      points.map(({ time, value }) => ({ time: (time + timeOffset) as UTCTimestamp, value })),
    );
  }, [average, interval, firstTime, timeOffset]);

  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles) return;
    const levels = {
      resistance: { price: analysis.resistance, color: COLORS.down, title: 'Kháng cự' },
      support: { price: analysis.support, color: COLORS.up, title: 'Hỗ trợ' },
    };
    levelsRef.current = [analysis.resistance, analysis.support].filter((level) => level !== null);

    for (const kind of ['resistance', 'support'] as const) {
      const { price, color, title } = levels[kind];
      const line = handles[kind];
      if (line) handles.candles.removePriceLine(line);
      handles[kind] =
        price === null
          ? null
          : handles.candles.createPriceLine({
              price,
              color,
              title: compact ? '' : title,
              lineWidth: 1,
              lineStyle: LineStyle.LargeDashed,
              axisLabelVisible: true,
            });
    }
  }, [analysis.resistance, analysis.support, interval, timeOffset, compact]);

  const shown = candles.find((candle) => candle.time === hoveredTime) ?? candles[candles.length - 1];
  const color = shown.close >= shown.open ? 'text-up' : 'text-down';

  return (
    <>
      <div ref={containerRef} className="absolute inset-0" />
      <dl className="pointer-events-none absolute top-2 left-3 z-10 flex flex-wrap gap-x-3 text-xs tabular-nums">
        {(
          [
            ['O', formatPrice(shown.open, pricePrecision)],
            ['H', formatPrice(shown.high, pricePrecision)],
            ['L', formatPrice(shown.low, pricePrecision)],
            ['C', `${formatPrice(shown.close, pricePrecision)} (${formatPercent(shown.close / shown.open - 1)})`],
            ['Vol', formatVolume(shown.volume)],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="flex gap-1">
            <dt className="text-muted">{label}</dt>
            <dd className={color}>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
