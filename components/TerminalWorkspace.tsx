'use client';

import React from 'react';
import ElliottWaveChart, { type ChartUiState } from './ElliottWaveChart';
import TradingPlanCard from './TradingPlanCard';
import ChatInterface from './ChatInterface';
import BandarmologyWidget from './BandarmologyWidget';
import TradingViewWidget from './TradingViewWidget';
import type { StockQuoteData } from '@/lib/yahoo-finance';
import type { ChatMessage, ChatSessionContext } from '@/lib/chat-context';

export type TerminalViewMode = 'split' | 'wave' | 'chart' | 'chat';

interface TerminalWorkspaceProps {
  viewMode: TerminalViewMode;
  currentTicker: string;
  stockData: StockQuoteData | null;
  isLoadingData: boolean;
  showBandarmology: boolean;
  messages: ChatMessage[];
  isLoadingChat: boolean;
  isAwaitingFirstToken: boolean;
  chatContext: ChatSessionContext;
  chatDraft: string;
  onChatDraftChange: (value: string) => void;
  chartUiState: ChartUiState;
  onChartUiStateChange: (next: ChartUiState) => void;
  chatRegionRef: React.RefObject<HTMLDivElement>;
  onSendMessage: (text: string) => void;
  onClearChat: () => void;
  onAbortChat: () => void;
  onSelectAndAnalyze: (ticker: string) => void;
  onSingleTickerPrompt: (prompt: string) => void;
  onViewWaveChart: () => void;
  onOpenBroksumModal: () => void;
  onRefreshMarketData?: () => void;
}

export default function TerminalWorkspace({
  viewMode,
  currentTicker,
  stockData,
  isLoadingData,
  showBandarmology,
  messages,
  isLoadingChat,
  isAwaitingFirstToken,
  chatContext,
  chatDraft,
  onChatDraftChange,
  chartUiState,
  onChartUiStateChange,
  chatRegionRef,
  onSendMessage,
  onClearChat,
  onAbortChat,
  onSelectAndAnalyze,
  onSingleTickerPrompt,
  onViewWaveChart,
  onOpenBroksumModal,
  onRefreshMarketData,
}: TerminalWorkspaceProps) {
  const renderWaveChart = () => (
    <ElliottWaveChart
      stockData={stockData}
      currentTicker={currentTicker}
      onSendToChat={onSingleTickerPrompt}
      height="auto"
      uiState={chartUiState}
      onUiStateChange={onChartUiStateChange}
    />
  );

  const renderChatPane = (heightClass: string) => (
    <ChatInterface
      messages={messages}
      isLoading={isLoadingChat}
      isAwaitingFirstToken={isAwaitingFirstToken}
      onSendMessage={onSendMessage}
      onClearChat={onClearChat}
      onAbortChat={onAbortChat}
      onSelectAndAnalyze={onSelectAndAnalyze}
      currentTicker={currentTicker}
      chatContext={chatContext}
      draftInput={chatDraft}
      onDraftChange={onChatDraftChange}
      className={heightClass}
    />
  );

  const renderDetailCard = () => (
    <TradingPlanCard
      stockData={stockData}
      isLoadingData={isLoadingData}
      onAnalyze={onSingleTickerPrompt}
      onViewWaveChart={onViewWaveChart}
      onRefresh={onRefreshMarketData}
      isSplitView={viewMode === 'split'}
      className="h-full"
    />
  );

  const renderBandarmologyCard = () =>
    showBandarmology ? (
      <BandarmologyWidget
        currentTicker={currentTicker}
        onOpenBroksumModal={onOpenBroksumModal}
        onAnalyzeWithAi={onSingleTickerPrompt}
        className="h-full"
      />
    ) : null;

  return (
    <div
      role="tabpanel"
      aria-labelledby={`view-tab-${viewMode}`}
      className="flex flex-col gap-3.5"
    >
      {viewMode === 'split' ? (
        <>
          {/* Baris 1 (2 Section): Chart & Detail Emiten */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div className="lg:col-span-7 xl:col-span-8 min-w-0 terminal-pane h-[440px] lg:h-[540px]">
              {renderWaveChart()}
            </div>
            <div className="lg:col-span-5 xl:col-span-4 min-w-0 terminal-pane">
              {renderDetailCard()}
            </div>
          </div>

          {/* Baris 2 (2 Section): Chat Bot & Bandarmology / Volume */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div
              ref={chatRegionRef}
              tabIndex={-1}
              className={`${
                showBandarmology ? 'lg:col-span-7 xl:col-span-8' : 'lg:col-span-12'
              } min-w-0 terminal-pane outline-none scroll-mt-48 md:scroll-mt-32`}
            >
              {renderChatPane('h-[500px] lg:h-[520px]')}
            </div>
            {showBandarmology && (
              <div className="lg:col-span-5 xl:col-span-4 min-w-0 terminal-pane">
                {renderBandarmologyCard()}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Baris 1: Pane Fokus Lebar Penuh */}
          {viewMode === 'chat' && (
            <div
              ref={chatRegionRef}
              tabIndex={-1}
              className="min-w-0 terminal-pane outline-none scroll-mt-48 md:scroll-mt-32"
            >
              {renderChatPane('h-[540px] lg:h-[620px]')}
            </div>
          )}

          {viewMode === 'wave' && (
            <div className="min-w-0 terminal-pane h-[480px] lg:h-[580px]">
              {renderWaveChart()}
            </div>
          )}

          {viewMode === 'chart' && (
            <div className="flex flex-col gap-3 min-w-0 terminal-pane">
              <div className="h-[480px] lg:h-[580px]">
                <TradingViewWidget ticker={currentTicker} height="100%" />
              </div>
              <div className="bg-terminal-900 border-[1.5px] border-terminal-700 shadow-tactile-xs rounded-xl px-4 py-2.5 text-[11px] text-terminal-400 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-semibold text-mint font-mono">
                  Fitur Interaktif TradingView:
                </span>
                <span>• Timeframe lilin (1D, 1W, 1M, 15m)</span>
                <span>• Indikator (RSI, MACD, MA, Volume)</span>
                <span>• Alat gambar tren (Fibonacci & Elliott Wave)</span>
                <span>• Sinkron otomatis dengan pencarian ticker</span>
              </div>
            </div>
          )}

          {/* Baris 2: Detail Emiten & Bandarmology Sejajar 2 Kolom */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div
              className={`${
                showBandarmology ? 'lg:col-span-6' : 'lg:col-span-12'
              } min-w-0 terminal-pane`}
            >
              {renderDetailCard()}
            </div>
            {showBandarmology && (
              <div className="lg:col-span-6 min-w-0 terminal-pane">
                {renderBandarmologyCard()}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
