/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV !== 'production';

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://s3.tradingview.com https://*.tradingview.com https://*.tradingview-widget.com`,
  "style-src 'self' 'unsafe-inline' https://*.tradingview.com https://*.tradingview-widget.com",
  "img-src 'self' data: blob: https://*.tradingview.com https://*.tradingview-widget.com",
  "font-src 'self' data: https://*.tradingview.com https://*.tradingview-widget.com",
  "connect-src 'self' https://*.tradingview.com wss://*.tradingview.com https://*.tradingview-widget.com wss://*.tradingview-widget.com",
  "frame-src 'self' https://s3.tradingview.com https://www.tradingview.com https://*.tradingview.com https://*.tradingview-widget.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig = {
  reactStrictMode: true,
  // Allow processing files and long API timeouts for financial queries
  experimental: {
    serverComponentsExternalPackages: ['yahoo-finance2'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Content-Security-Policy', value: cspDirectives },
        ],
      },
    ];
  },
};

export default nextConfig;
