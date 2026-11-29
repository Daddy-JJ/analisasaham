---
name: idx-pro-chat-and-modals
description: >-
  Use when modifying the AI stock chat flow, Gemini API endpoints, Screener/Broksum
  modals, or client SSE streaming in AntiGravity-AnalisaSaham to preserve context
  isolation, @google/genai conventions, native <dialog> UX, and relative-import tests.
---

# IDX Pro Chat, Gemini & Modal Workflow

## Checklist Before Editing

1. **Context Isolation (`lib/chat-context.ts`, `app/page.tsx`, `app/api/chat/route.ts`):**
   - Route every trigger through explicit `ChatMode` (`'ticker' | 'screener' | 'general'`).
   - In `'screener'` or `'general'` mode, bypass single-ticker Yahoo/Maxlong/IDX/broksum fetches, isolate `history` to `[]`, and skip `event: meta` `stockData` merges.
   - Scope `broksumByTicker` per ticker and reset `messages` cleanly on ticker/mode switch.

2. **Streaming & Abort Lifecycle (`app/page.tsx`, `components/ChatInterface.tsx`):**
   - Use `AbortController` (+ `AbortSignal.timeout` via `AbortSignal.any` when supported) and a monotonic `requestIdRef`.
   - Create assistant messages lazily via `applySseEventToMessages` on the first non-empty `text` or `error` event, and flush `TextDecoder` + trailing SSE lines when the stream closes.
   - Keep a single centralized `role="status"` / `role="alert"` region outside `<dialog>` modals and never put `aria-live` on streaming markdown bubbles.

3. **Native `<dialog>` Modals (`components/useModalDialog.ts`, `app/globals.css`):**
   - Keep `<dialog>` mounted and drive it with `showModal()` / `close()` plus `closedby="any"` and the `getBoundingClientRect()` `pointerdown`/`pointerup` fallback.
   - Scope flex layout with `open:flex`, use `<h1 id={titleId}>` with `aria-labelledby`, and keep `overscroll-behavior: contain` on `dialog:modal` and `dialog::backdrop`.

4. **Gemini SDK (`lib/gemini.ts`, `app/api/broksum/ocr/route.ts`):**
   - Use `@google/genai` with `resolveGeminiModelName` (`gemini-4-hydrogen` -> `gemini-3.8-flash` -> `gemini-3.5-flash-lite`) and `ThinkingLevel`.

## Verification

1. Put pure logic in `lib/` with relative imports (no `@/`).
2. Run `npm test`, `npx tsc --noEmit`, and `npm run build` after the final edit.
