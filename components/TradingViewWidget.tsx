'use client';

import React, { useEffect, useRef, memo } from 'react';
import { sanitizeTickerInput } from '@/lib/security';

interface TradingViewWidgetProps {
  ticker: string;
  height?: string | number;
}

function TradingViewWidgetComponent({ ticker, height = '100%' }: TradingViewWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Map ticker to sanitized TradingView IDX symbol
  const getTradingViewSymbol = (t: string) => {
    const clean = sanitizeTickerInput(t).replace(/\.JK$/i, '').replace(/[^A-Z0-9]/g, '');
    if (!clean || clean === 'IHSG' || clean === 'JKSE' || clean === 'COMPOSITE') {
      return 'IDX:COMPOSITE';
    }
    return `IDX:${clean}`;
  };

  const symbol = getTradingViewSymbol(ticker);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.replaceChildren();

    const widgetContainer = document.createElement('div');
    widgetContainer.className = 'tradingview-widget-container__widget';
    widgetContainer.style.height = '100%';
    widgetContainer.style.width = '100%';
    container.appendChild(widgetContainer);

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.type = 'text/javascript';
    script.async = true;
    script.textContent = JSON.stringify({
      autosize: true,
      symbol,
      interval: 'D',
      timezone: 'Asia/Jakarta',
      theme: 'dark',
      style: '1',
      locale: 'id',
      enable_publishing: false,
      allow_symbol_change: true,
      hide_top_toolbar: false,
      hide_legend: false,
      save_image: true,
      calendar: false,
      hide_volume: false,
      support_host: 'https://www.tradingview.com',
      backgroundColor: '#07110f',
      gridColor: 'rgba(35, 68, 58, 0.35)',
    });

    container.appendChild(script);

    return () => {
      container.replaceChildren();
    };
  }, [symbol]);

  return (
    <div
      className="tradingview-widget-container w-full rounded-xl overflow-hidden terminal-card"
      ref={containerRef}
      style={{ height }}
    >
      <div className="tradingview-widget-container__widget" style={{ height: '100%', width: '100%' }}></div>
    </div>
  );
}

export default memo(TradingViewWidgetComponent);
