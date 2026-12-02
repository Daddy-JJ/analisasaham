---
name: idx-pro-data-freshness-debug
description: >-
  Diagnose and fix stale stock chart, quote, or Bandarmology EOD dates in
  AntiGravity-AnalisaSaham by comparing Vercel production responses, edge cache
  headers, fallback sources, and upstream feeds (Maxlong, IDX Terminal, Yahoo Finance).
---

# IDX Pro Data Freshness & Cache Diagnostics

Use this workflow when a ticker appears stuck on an old date on production or differs between local and Vercel.

## Step 1: Compare Production Response, Headers, and Source
Run two consecutive probes ~10s apart on the reported ticker plus 3-5 control tickers (both popular and low-traffic):
- Inspect `json.source` (`maxlong-official` vs `yahoo-fallback` / `idx-terminal-fallback`).
- Inspect `json.data.latestDate`, `json.data.bars.at(-1).time`, and `broksum` `json.data.date`.
- Inspect response headers: `x-vercel-cache` (`HIT`/`MISS`), `age`, `cache-control`, and `date`.
- If Probe #1 returns an old date and Probe #2 returns today's date seconds later, an SWR cache (`next: { revalidate }` or `stale-while-revalidate`) served a stale entry before background refresh.

## Step 2: Cross-Check All 3 Upstream Providers Directly
1. **Maxlong Official (`max-trade` MCP):** Call `get_service_status`, `get_eod_history`, and `get_broksum_availability` to verify whether official EOD / Broksum ingest has completed for the current trading day.
2. **IDX Terminal Fallback:** Fetch `https://idx.maxlong.my.id/api/ticker/<TICKER>` (`bandarmology_factors.latest.date` vs `technicals.latest.date`).
3. **Yahoo Finance Fallback:** Fetch `https://query2.finance.yahoo.com/v8/finance/chart/<TICKER>.JK?interval=1d&range=5d` (last `timestamp` and `meta.regularMarketTime`).

## Step 3: Check Environment Parity & Caching Guardrails
- If production shows `yahoo-fallback` / `idx-terminal-fallback` while local shows `maxlong-official`, verify `MAXLONG_API_KEY` / `MAXLONG_ACCESS_TOKEN` in Vercel Environment Variables.
- Confirm upstream `fetch()` calls (including `lib/maxlong-client.ts`, `lib/yahoo-finance.ts`, `lib/idx-terminal.ts`, `lib/screener-engine.ts`) use `cache: 'no-store'` (no `next: { revalidate }`), API routes use bounded `max-age=0, s-maxage=..., must-revalidate` without `stale-while-revalidate`, and manual refresh buttons send `?refresh=true` / `?force=true` + `{ cache: 'no-store' }`.
- Data priority order is `Maxlong Official -> Yahoo Finance -> IDX Terminal`. Give Maxlong API/MCP until `22:00 WIB` on IDX trading days (Mon–Fri excluding `IDX_EXCHANGE_HOLIDAYS` in `lib/market-freshness.ts`) to ingest same-day EOD before treating H-1 as overdue.
