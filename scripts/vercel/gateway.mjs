import { createApp } from '../server/app.js';

const app = await createApp('vercel');

const scopes = new Set(['admin', 'images', 'store']);
const publicRoots = new Set(['catalog', 'health', 'quote', 'orders', 'customers', 'images']);

app.addHook('preValidation', async request => {
  if (process.env.PRESENTATION_MODE !== '1' || request.method !== 'POST' || request.routeOptions.url !== '/orders') return;
  if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)) return;
  request.body.firstName = 'Cliente';
  request.body.lastName = 'Demo';
  request.body.phone = '0000000000';
  if (request.body.fulfillment === 'DELIVERY') {
    request.body.street = 'Via Nazionale';
    request.body.streetNumber = '123';
    request.body.notes = '';
  }
});
const ready = app.ready();

export default async function handler(request, response) {
  const url = new URL(request.url, 'https://localhost');
  const scope = url.searchParams.get('scope');
  const route = url.searchParams.get('route') ?? '';
  if (!scopes.has(scope) || !/^[a-zA-Z0-9_/-]+$/.test(route) ||
    (scope === 'store' && !publicRoots.has(route.split('/')[0]))) {
    response.statusCode = 404;
    response.end();
    return;
  }
  url.searchParams.delete('scope');
  url.searchParams.delete('route');
  const prefix = scope === 'store' ? '' : `/${scope}`;
  request.url = `${prefix}/${route}${url.search}`;
  await ready;
  app.server.emit('request', request, response);
}
