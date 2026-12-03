'use client';

import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  ShieldAlert,
  Compass,
} from 'lucide-react';
import { StockQuoteData } from '@/lib/yahoo-finance';
import {
  calculateElliottWaveProjections,
  formatChartPriceTick,
  formatStopLossPercent,
  computeInitialVisibleLogicalRange,
  ElliottWaveAnalysis,
} from '@/lib/elliott-wave';
import { formatDotNumber } from '@/lib/broksum-parser';
import IconTile from './IconTile';

function applyFibonacciPriceLines(candleSeries: any, ew: ElliottWaveAnalysis): any[] {
  const p3Line = candleSeries.createPriceLine({
    price: ew.p3.price,
    color: '#3af2b0',
    lineWidth: 2,
    lineStyle: 2,
    axisLabelVisible: true,
    title: `Target W3: Fib 1.618 (Rp ${formatDotNumber(ew.p3.price)})`,
  });
  const p5Line = candleSeries.createPriceLine({
    price: ew.p5.price,
    color: '#a855f7',
    lineWidth: 2,
    lineStyle: 2,
    axisLabelVisible: true,
    title: `🎯 Target W5: Fib 1.0 (Rp ${formatDotNumber(ew.p5.price)})`,
  });
  const slLinePct = formatStopLossPercent(ew.currentPrice, ew.invalidationLevel);
  const invLine = candleSeries.createPriceLine({
    price: ew.invalidationLevel,
    color: '#f43f5e',
    lineWidth: 2,
    lineStyle: 0,
    axisLabelVisible: true,
    title: `⛔ Invalidation / SL (Rp ${formatDotNumber(ew.invalidationLevel)}${slLinePct ? ` • ${slLinePct}` : ''})`,
  });
  const fibLine = candleSeries.createPriceLine({
    price: ew.goldenRatioInflection,
    color: '#f59e0b',
    lineWidth: 1,
    lineStyle: 1,
    axisLabelVisible: true,
    title: `Area Golden Ratio 61.8% (Rp ${formatDotNumber(ew.goldenRatioInflection)})`,
  });
  return [p3Line, p5Line, invLine, fibLine];
}

export interface ChartUiState {
  showProjection: boolean;
  showFibLevels: boolean;
  showRulesInfo: boolean;
}

interface ElliottWaveChartProps {
  stockData: StockQuoteData | null;
  currentTicker: string;
  onSendToChat?: (prompt: string) => void;
  height?: number | 'auto';
  className?: string;
  uiState?: ChartUiState;
  onUiStateChange?: (next: ChartUiState) => void;
}

function ElliottWaveChartComponent({
  stockData,
  currentTicker,
  onSendToChat,
  height = 'auto',
  className = '',
  uiState,
  onUiStateChange,
}: ElliottWaveChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<any>(null);
  const candleSeriesRef = useRef<any>(null);
  const volumeSeriesRef = useRef<any>(null);
  const projLineSeriesRef = useRef<any>(null);
  const priceLinesRef = useRef<any[]>([]);

  // User Interactive Toggles: ONLY Wave (3-4-5) projection is enabled by default
  const [localUiState, setLocalUiState] = useState<ChartUiState>({
    showProjection: true,
    showFibLevels: false,
    showRulesInfo: false,
  });
  const activeUiState = uiState ?? localUiState;
  const { showProjection, showFibLevels, showRulesInfo } = activeUiState;
  const updateUiState = (patch: Partial<ChartUiState>) => {
    const next = { ...activeUiState, ...patch };
    if (onUiStateChange) {
      onUiStateChange(next);
    } else {
      setLocalUiState(next);
    }
  };
  const setShowProjection = (next: boolean) => updateUiState({ showProjection: next });
  const setShowFibLevels = (next: boolean) => updateUiState({ showFibLevels: next });
  const setShowRulesInfo = (next: boolean) => updateUiState({ showRulesInfo: next });
  const [showVolume] = useState(true);
  const isAutoHeight = height === 'auto';

  const showProjectionRef = useRef(showProjection);
  const showFibLevelsRef = useRef(showFibLevels);
  const showVolumeRef = useRef(showVolume);
  showProjectionRef.current = showProjection;
  showFibLevelsRef.current = showFibLevels;
  showVolumeRef.current = showVolume;

  // Compute Elliott Wave analysis from real bars
  const ew: ElliottWaveAnalysis | null = useMemo(() => {
    if (!stockData || !stockData.bars || stockData.bars.length === 0) return null;
    return calculateElliottWaveProjections(stockData.bars, currentTicker, stockData.price);
  }, [stockData, currentTicker]);

  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container || !stockData || !stockData.bars || stockData.bars.length === 0 || !ew) return;

    let isDisposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let resizeListener: (() => void) | null = null;
    let initialRangeRafId = 0;
    let userInteracted = false;

    const markUserInteracted = () => {
      userInteracted = true;
    };
    container.addEventListener('pointerdown', markUserInteracted, { passive: true });
    container.addEventListener('wheel', markUserInteracted, { passive: true });
    container.addEventListener('touchstart', markUserInteracted, { passive: true });

    // Dynamically import Lightweight Charts to guarantee 100% safe client-side execution
    import('lightweight-charts').then((lc) => {
      if (isDisposed || !container) return;

      // Clean up any existing chart
      if (chartInstanceRef.current) {
        try {
          chartInstanceRef.current.remove();
        } catch (e) {
          // ignore cleanup errors
        }
        chartInstanceRef.current = null;
        candleSeriesRef.current = null;
        volumeSeriesRef.current = null;
        projLineSeriesRef.current = null;
        priceLinesRef.current = [];
      }
      container.replaceChildren();

      const initialWidth = Math.max(container.clientWidth || 720, 280);
      const initialHeight = isAutoHeight
        ? Math.max(container.clientHeight || 380, 300)
        : typeof height === 'number'
        ? height
        : 400;

      const chartPriceFormat = {
        type: 'custom' as const,
        minMove: 1,
        formatter: (price: number) => formatChartPriceTick(price),
      };

      // 1. Create Chart Instance
      const chart = lc.createChart(container, {
        width: initialWidth,
        height: initialHeight,
        localization: {
          priceFormatter: (price: number) => formatChartPriceTick(price),
        },
        layout: {
          background: { type: lc.ColorType.Solid, color: '#07110f' },
          textColor: '#7aa093',
          fontSize: 11,
          fontFamily: 'JetBrains Mono, monospace, system-ui',
        },
        grid: {
          vertLines: { color: 'rgba(35, 68, 58, 0.35)' },
          horzLines: { color: 'rgba(35, 68, 58, 0.35)' },
        },
        crosshair: {
          mode: lc.CrosshairMode.Normal,
          vertLine: {
            color: '#3af2b0',
            width: 1,
            style: lc.LineStyle.Dashed,
            labelBackgroundColor: '#12533d',
          },
          horzLine: {
            color: '#3af2b0',
            width: 1,
            style: lc.LineStyle.Dashed,
            labelBackgroundColor: '#12533d',
          },
        },
        rightPriceScale: {
          borderColor: 'rgba(35, 68, 58, 0.8)',
          scaleMargins: {
            top: 0.1,
            bottom: 0.16,
          },
        },
        timeScale: {
          borderColor: 'rgba(35, 68, 58, 0.8)',
          timeVisible: true,
          secondsVisible: false,
          fixLeftEdge: false,
          fixRightEdge: false,
          lockVisibleTimeRangeOnResize: true,
          rightOffset: 18,
        },
      });

      chartInstanceRef.current = chart;

      // 2. Candlestick Series (Historical EOD)
      const candleSeriesOptions = {
        upColor: '#10b981',
        downColor: '#f43f5e',
        borderVisible: false,
        wickUpColor: '#10b981',
        wickDownColor: '#f43f5e',
        priceFormat: chartPriceFormat,
        autoscaleInfoProvider: (original: any) => {
          const res = original();
          if (!res) return null;
          let max = res.priceRange.maxValue;
          let min = res.priceRange.minValue;
          if (ew) {
            max = Math.max(max, ew.p3.price * 1.04, ew.p5.price * 1.08);
            min = Math.max(1, Math.min(min, ew.invalidationLevel * 0.96, ew.p0.price * 0.96));
          }
          return {
            priceRange: {
              minValue: min,
              maxValue: max,
            },
            margins: res.margins,
          };
        },
      };

      const candleSeries = (chart as any).addCandlestickSeries
        ? (chart as any).addCandlestickSeries(candleSeriesOptions)
        : chart.addSeries(lc.CandlestickSeries, candleSeriesOptions);

      candleSeriesRef.current = candleSeries;

      // Defensive helper: guarantee strictly unique & ascending time values for Lightweight Charts
      const ensureStrictAscending = <T extends { time: string }>(items: T[]): T[] => {
        if (!items || items.length === 0) return [];
        const map = new Map<string, T>();
        for (const item of items) {
          map.set(item.time, item);
        }
        return Array.from(map.values()).sort((a, b) => a.time.localeCompare(b.time));
      };

      const candleData = ensureStrictAscending(
        stockData.bars!.map((b) => ({
          time: b.time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
      candleSeries.setData(candleData);

      // 3. Volume Histogram Series (Dedicated volume scale so it doesn't affect price axis)
      const volumeSeriesOptions = {
        priceFormat: { type: 'volume' as const },
        priceScaleId: 'volume',
        visible: showVolumeRef.current,
      };
      const volumeSeries = (chart as any).addHistogramSeries
        ? (chart as any).addHistogramSeries(volumeSeriesOptions)
        : chart.addSeries(lc.HistogramSeries, volumeSeriesOptions);

      volumeSeriesRef.current = volumeSeries;

      try {
        if (chart.priceScale('volume')) {
          chart.priceScale('volume').applyOptions({
            scaleMargins: {
              top: 0.85,
              bottom: 0,
            },
          });
        }
      } catch (e) {
        // fallback if custom priceScale isn't available
      }

      const volumeData = ensureStrictAscending(
        stockData.bars!.map((b) => ({
          time: b.time,
          value: b.volume,
          color: b.close >= b.open ? 'rgba(16, 185, 129, 0.25)' : 'rgba(244, 63, 94, 0.25)',
        }))
      );
      volumeSeries.setData(volumeData);

      // 4. Historical Wave Path (Solid Line Connecting 0 -> 1 -> 2 -> Current)
      const histLineOptions = {
        color: '#38bdf8', // Neon Cyan
        lineWidth: 2 as const,
        lineStyle: lc.LineStyle.Solid,
        priceLineVisible: false,
        lastValueVisible: false,
        priceFormat: chartPriceFormat,
      };
      const histLineSeries = (chart as any).addLineSeries
        ? (chart as any).addLineSeries(histLineOptions)
        : chart.addSeries(lc.LineSeries, histLineOptions);

      histLineSeries.setData(ensureStrictAscending(ew.historicalPath));

      // 5. Projected Wave Path (Dashed Line Connecting Current -> 3 -> 4 -> 5)
      const projLineOptions = {
        color: '#a855f7', // Purple Neon
        lineWidth: 2 as const,
        lineStyle: lc.LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
        visible: showProjectionRef.current,
        priceFormat: chartPriceFormat,
      };
      const projLineSeries = (chart as any).addLineSeries
        ? (chart as any).addLineSeries(projLineOptions)
        : chart.addSeries(lc.LineSeries, projLineOptions);

      const cleanProjData = ensureStrictAscending(ew.projectedPath);
      projLineSeries.setData(cleanProjData);
      projLineSeriesRef.current = projLineSeries;

      // 6. Wave Markers on historical & projected points
      const histMarkers: any[] = [
        {
          time: ew.p0.time,
          position: 'belowBar',
          color: '#94a3b8',
          shape: 'circle',
          text: '(0) Base',
          size: 1,
        },
        {
          time: ew.p1.time,
          position: 'aboveBar',
          color: '#38bdf8',
          shape: 'arrowDown',
          text: '(1)',
          size: 1.5,
        },
        {
          time: ew.p2.time,
          position: 'belowBar',
          color: '#3b82f6',
          shape: 'arrowUp',
          text: `(2) -${ew.wave2RetracePercent.toString().replace('.', ',')}%`,
          size: 1.5,
        },
      ];

      // Set historical markers on candleSeries
      try {
        const cleanHistMarkers = ensureStrictAscending(histMarkers);
        if (typeof (lc as any).createSeriesMarkers === 'function') {
          (lc as any).createSeriesMarkers(candleSeries, cleanHistMarkers);
        } else if (typeof candleSeries.setMarkers === 'function') {
          candleSeries.setMarkers(cleanHistMarkers);
        }
      } catch (e) {
        console.warn('Historical marker render note:', e);
      }

      // Set projection markers on projLineSeries with clean spacing
      const projMarkers: any[] = [
        {
          time: ew.p3.time,
          position: 'aboveBar',
          color: '#3af2b0',
          shape: 'arrowDown',
          text: `(3) Target ${formatDotNumber(ew.p3.price)}`,
          size: 1.5,
        },
        {
          time: ew.p4.time,
          position: 'belowBar',
          color: '#f59e0b',
          shape: 'arrowUp',
          text: `(4) Pullback ${formatDotNumber(ew.p4.price)}`,
          size: 1.5,
        },
        {
          time: ew.p5.time,
          position: 'aboveBar',
          color: '#a855f7',
          shape: 'arrowDown',
          text: `(5) Finale ${formatDotNumber(ew.p5.price)}`,
          size: 1.5,
        },
      ];

      try {
        const cleanProjMarkers = ensureStrictAscending(projMarkers);
        if (typeof (lc as any).createSeriesMarkers === 'function') {
          (lc as any).createSeriesMarkers(projLineSeries, cleanProjMarkers);
        } else if (typeof projLineSeries.setMarkers === 'function') {
          projLineSeries.setMarkers(cleanProjMarkers);
        }
      } catch (e) {
        console.warn('Projection marker render note:', e);
      }

      // 7. Horizontal PriceLines (Fibonacci Targets & Invalidation)
      priceLinesRef.current = [];
      if (showFibLevelsRef.current) {
        try {
          priceLinesRef.current = applyFibonacciPriceLines(candleSeries, ew);
        } catch {}
      }

      const candleTimes = candleData.map((d) => d.time);
      const lastCandleTime = candleTimes[candleTimes.length - 1] ?? '';
      const futureBarsCount = cleanProjData.filter((pt) => pt.time > lastCandleTime).length;

      const applyActiveWaveViewport = (targetWidth?: number) => {
        if (!chartInstanceRef.current || candleData.length === 0) return;
        const width = Math.max(280, Math.floor(targetWidth ?? container.clientWidth ?? initialWidth));
        const range = computeInitialVisibleLogicalRange({
          totalHistoricalBars: candleData.length,
          projectedBarsCount: futureBarsCount,
          p0Time: ew.p0.time,
          barTimes: candleTimes,
          chartWidthPx: width,
        });
        chartInstanceRef.current.timeScale().setVisibleLogicalRange(range);
      };

      // Frame active Wave (0)-(5) with guaranteed right-side margin after layout settles
      applyActiveWaveViewport(initialWidth);
      initialRangeRafId = window.requestAnimationFrame(() => {
        if (!isDisposed && !userInteracted) {
          applyActiveWaveViewport();
        }
      });

      // Observe container size directly so split/full view switches resize smoothly without layout shift
      const syncChartDimensions = (nextWidth?: number, nextHeight?: number) => {
        if (!container || !chartInstanceRef.current) return;
        const width = Math.floor(nextWidth ?? container.clientWidth);
        const measuredHeight = Math.floor(nextHeight ?? container.clientHeight);
        if (width <= 0) return;

        if (isAutoHeight && measuredHeight > 0) {
          chartInstanceRef.current.applyOptions({ width, height: measuredHeight });
        } else {
          chartInstanceRef.current.applyOptions({ width });
        }

        if (!userInteracted) {
          applyActiveWaveViewport(width);
        }
      };

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver((entries) => {
          const entry = entries[0];
          if (!entry) return;
          syncChartDimensions(entry.contentRect.width, entry.contentRect.height);
        });
        resizeObserver.observe(container);
      } else {
        const handleResize = () => syncChartDimensions();
        window.addEventListener('resize', handleResize);
        resizeListener = handleResize;
      }
    });

    return () => {
      isDisposed = true;
      if (initialRangeRafId) {
        window.cancelAnimationFrame(initialRangeRafId);
      }
      container.removeEventListener('pointerdown', markUserInteracted);
      container.removeEventListener('wheel', markUserInteracted);
      container.removeEventListener('touchstart', markUserInteracted);
      resizeObserver?.disconnect();
      if (resizeListener) {
        window.removeEventListener('resize', resizeListener);
      }
      if (chartInstanceRef.current) {
        try {
          chartInstanceRef.current.remove();
        } catch (e) {
          // ignore
        }
        chartInstanceRef.current = null;
        candleSeriesRef.current = null;
        volumeSeriesRef.current = null;
        projLineSeriesRef.current = null;
        priceLinesRef.current = [];
      }
    };
  }, [stockData, ew, isAutoHeight, height]);

  // Reactive toggle: Volume visibility without destroying chart
  useEffect(() => {
    if (volumeSeriesRef.current) {
      try {
        volumeSeriesRef.current.applyOptions({ visible: showVolume });
      } catch {}
    }
  }, [showVolume]);

  // Reactive toggle: Projection visibility without destroying chart
  useEffect(() => {
    if (projLineSeriesRef.current) {
      try {
        projLineSeriesRef.current.applyOptions({ visible: showProjection });
      } catch {}
    }
  }, [showProjection]);

  // Reactive toggle: Fibonacci PriceLines without destroying chart
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    if (!candleSeries || !ew) return;

    // Remove existing price lines
    priceLinesRef.current.forEach((line) => {
      try {
        candleSeries.removePriceLine(line);
      } catch {}
    });
    priceLinesRef.current = [];

    if (showFibLevels) {
      try {
        priceLinesRef.current = applyFibonacciPriceLines(candleSeries, ew);
      } catch {}
    }
  }, [showFibLevels, ew]);

  if (!stockData || !stockData.bars || stockData.bars.length === 0) {
    return (
      <div className={`w-full h-full min-h-[320px] flex flex-col items-center justify-center terminal-card terminal-dot-grid rounded-xl p-6 text-center ${className}`}>
        <Compass className="w-10 h-10 text-mint mb-2 motion-safe:animate-spin" aria-hidden="true" />
        <h4 className="text-sm font-semibold text-terminal-200">Memuat Data Lilin EOD...</h4>
        <p className="text-xs text-terminal-400 mt-1">Mengambil histori harga untuk kalkulasi proyeksi Elliott Wave.</p>
      </div>
    );
  }

  if (!ew) {
    return (
      <div className={`w-full h-full min-h-[320px] flex flex-col items-center justify-center terminal-card rounded-xl p-6 text-center ${className}`}>
        <AlertTriangle className="w-8 h-8 text-amber-400 mb-2" aria-hidden="true" />
        <h4 className="text-sm font-semibold text-terminal-200">Histori Belum Mencukupi</h4>
        <p className="text-xs text-terminal-400 mt-1">Dibutuhkan minimal 30 bar harian untuk mendeteksi swing siklus gelombang.</p>
      </div>
    );
  }

  const latestUpdatedPrice = stockData.price > 0 ? stockData.price : ew.currentPrice;
  const slPercentLabel = formatStopLossPercent(latestUpdatedPrice, ew.invalidationLevel);

  const handleAskAIAboutWave = () => {
    if (onSendToChat) {
      onSendToChat(
        `Fase 1: Elliott Wave Principle & Fibonacci Projection untuk ${currentTicker}. Jelaskan Preferred Count (Target W3 Rp ${formatDotNumber(ew.p3.price)}) vs Alternate Count, level invalidation Rp ${formatDotNumber(ew.invalidationLevel)}, dan konfirmasi volume.`
      );
    }
  };

  return (
    <div className={`w-full h-full flex flex-col space-y-2.5 terminal-card rounded-xl p-3 min-w-0 ${className}`}>
      {/* Top Header Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2 border-b border-terminal-800 pb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <IconTile icon={Compass} tone="sky" size="sm" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold text-terminal-200 text-sm font-mono tracking-tight">{currentTicker}</span>
              <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-terminal-950 text-mint border border-mint/40 font-mono">
                {ew.activeWaveLabel}
              </span>
            </div>
            <p className="text-[11px] text-terminal-400 tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                Harga: <strong className="text-terminal-200 font-mono">Rp {formatDotNumber(ew.currentPrice)}</strong>
              </span>
              <span aria-hidden="true">•</span>
              <span>
                Target W3: <span className="text-mint font-mono font-bold">Rp {formatDotNumber(ew.p3.price)}</span>
              </span>
              <span aria-hidden="true">•</span>
              <span>
                R/R: <span className="text-wave font-mono">{ew.riskRewardRatio}</span>
              </span>
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Invalidation Badge */}
          <div
            className="min-h-[32px] flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-700/70 text-rose-300 text-[11px] font-mono tabular-nums"
            title={
              slPercentLabel
                ? `Stop Loss / Invalidation Rp ${formatDotNumber(ew.invalidationLevel)} (${slPercentLabel} dari harga ter-update Rp ${formatDotNumber(latestUpdatedPrice)})`
                : ew.invalidationReason
            }
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
            <span>
              SL: Rp {formatDotNumber(ew.invalidationLevel)}
              {slPercentLabel && (
                <span className="ml-1 text-rose-200 font-semibold">({slPercentLabel})</span>
              )}
            </span>
          </div>

          {/* Toggle Projection */}
          <button
            type="button"
            aria-pressed={showProjection}
            onClick={() => setShowProjection(!showProjection)}
            className={`tactile-focus min-h-[32px] px-2.5 py-1 text-[11px] rounded-lg font-medium border transition-colors duration-150 ${
              showProjection
                ? 'bg-purple-950 text-purple-200 border-purple-500/80 ring-1 ring-purple-500/35'
                : 'bg-terminal-950 text-terminal-400 border-terminal-800 hover:text-terminal-200'
            }`}
          >
            Proyeksi (3-4-5)
          </button>

          {/* Toggle Fibonacci Levels (Opt-in Progressive Disclosure) */}
          <button
            type="button"
            aria-pressed={showFibLevels}
            onClick={() => setShowFibLevels(!showFibLevels)}
            className={`tactile-focus min-h-[32px] px-2.5 py-1 text-[11px] rounded-lg font-medium border transition-colors duration-150 ${
              showFibLevels
                ? 'bg-terminal-850 text-mint border-mint/70 ring-1 ring-mint/30'
                : 'bg-terminal-950 text-terminal-400 border-terminal-800 hover:text-terminal-200'
            }`}
          >
            Garis Fibonacci
          </button>

          {/* Rules Checklist Dropdown */}
          <button
            type="button"
            aria-expanded={showRulesInfo}
            onClick={() => setShowRulesInfo(!showRulesInfo)}
            className={`tactile-focus min-h-[32px] px-2.5 py-1 text-[11px] rounded-lg font-medium border transition-colors duration-150 flex items-center gap-1 ${
              showRulesInfo
                ? 'bg-terminal-850 text-mint border-mint/70'
                : 'bg-terminal-950 text-terminal-400 border-terminal-800 hover:text-terminal-200'
            }`}
          >
            <CheckCircle2 className="w-3 h-3 text-mint" aria-hidden="true" />
            <span>Aturan Wave</span>
          </button>

          {/* Ask AI button */}
          <button
            type="button"
            onClick={handleAskAIAboutWave}
            className="tactile-btn tactile-focus min-h-[32px] flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-lg bg-mint hover:bg-mint-light text-mint-ink font-bold border border-ink shadow-tactile-xs"
          >
            <Sparkles className="w-3 h-3" strokeWidth={2.3} aria-hidden="true" />
            <span>Analisa AI</span>
          </button>
        </div>
      </div>

      {/* Collapsible Rules Compliance Drawer */}
      {showRulesInfo && (
        <div className="bg-terminal-900/90 border border-terminal-800 rounded-lg p-3 text-xs space-y-2">
          <div className="flex items-center justify-between border-b border-terminal-800 pb-1.5">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" /> Kepatuhan 3 Hukum Mutlak Elliott Wave (Frost & Prechter):
            </span>
            <span className="text-[10px] text-cyan-400 font-mono">Otomatis Terverifikasi</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
            <div className={`p-2 rounded border ${ew.rulesCheck.rule1Passed ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300' : 'bg-rose-950/40 border-rose-800/60 text-rose-300'}`}>
              <div className="font-bold flex items-center gap-1">
                <span>Hukum 1: Wave 2 &lt; 100% W1</span>
                {ew.rulesCheck.rule1Passed ? '✅' : '❌'}
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">{ew.rulesCheck.rule1Note}</p>
            </div>

            <div className={`p-2 rounded border ${ew.rulesCheck.rule2Passed ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300' : 'bg-rose-950/40 border-rose-800/60 text-rose-300'}`}>
              <div className="font-bold flex items-center gap-1">
                <span>Hukum 2: Wave 3 Bukan Terpendek</span>
                {ew.rulesCheck.rule2Passed ? '✅' : '❌'}
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">{ew.rulesCheck.rule2Note}</p>
            </div>

            <div className={`p-2 rounded border ${ew.rulesCheck.rule3Passed ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300' : 'bg-amber-950/40 border-amber-800/60 text-amber-300'}`}>
              <div className="font-bold flex items-center gap-1">
                <span>Hukum 3: Wave 4 Bebas Overlap W1</span>
                {ew.rulesCheck.rule3Passed ? '✅' : '⚠️'}
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">{ew.rulesCheck.rule3Note}</p>
            </div>
          </div>

          {/* Alternate Scenario Box */}
          <div className="bg-terminal-950/60 p-2 rounded border border-terminal-800 text-[11px] text-slate-400">
            <span className="text-amber-400 font-semibold">{ew.alternateCount.name}: </span>
            <span>{ew.alternateCount.scenario}</span>
          </div>
        </div>
      )}

      {/* Main Lightweight Charts Canvas Container (decoupled from flex intrinsic sizing) */}
      <div
        className={`relative w-full rounded-lg overflow-hidden border border-terminal-850 bg-terminal-950 ${
          isAutoHeight ? 'flex-1 min-h-[280px]' : ''
        }`}
        style={isAutoHeight ? undefined : { height }}
      >
        <div ref={chartContainerRef} className="absolute inset-0" />
      </div>

      {/* Bottom Chart Footer Legend */}
      <div className="flex items-center justify-between text-[10px] text-slate-400 px-1 pt-0.5 flex-wrap gap-2">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" aria-hidden="true"></span> Siklus Nyata (0-1-2)
          </span>
          {showProjection && (
            <span className="flex items-center gap-1 text-purple-300">
              <span className="w-2.5 h-0.5 border-t-2 border-dashed border-purple-400 inline-block" aria-hidden="true"></span> Proyeksi Masa Depan (3-4-5)
            </span>
          )}
          {showFibLevels && (
            <>
              <span className="flex items-center gap-1 text-emerald-300">
                <span className="w-2.5 h-0.5 bg-emerald-500 inline-block" aria-hidden="true"></span> Target W3 (Fib 1.618)
              </span>
              <span className="flex items-center gap-1 text-rose-300">
                <span className="w-2.5 h-0.5 bg-rose-500 inline-block" aria-hidden="true"></span> Invalidation (SL)
              </span>
            </>
          )}
        </div>
        <div className="font-mono text-slate-500">
          TradingView Lightweight Charts™ • 60 FPS
        </div>
      </div>
    </div>
  );
}

export default React.memo(ElliottWaveChartComponent);
