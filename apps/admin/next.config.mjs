import { fileURLToPath } from 'node:url';

const backend = (process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001').replace(/\/$/, '');

export default {
  poweredByHeader: false,
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
  async rewrites() {
    return [
      { source: '/shop', destination: '/shop/index.html' },
      { source: '/gateway/store/:resource(catalog|quote|orders|customers|images|health)/:path*', destination: `${backend}/:resource/:path*` },
      { source: '/gateway/webhooks/stripe', destination: `${backend}/webhooks/stripe` },
      { source: '/gateway/admin/:path*', destination: `${backend}/admin/:path*` },
      { source: '/gateway/images/:path*', destination: `${backend}/images/:path*` },
    ];
  },
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ] }];
  },
};
