import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PrismaClient, type OrderStatus } from '@prisma/client';
import sharp from 'sharp';
import { z } from 'zod';
import { hashPassword } from '../src/admin-auth.js';

const database = new URL(process.env.DATABASE_URL ?? '');
if (process.env.PRESENTATION_MODE !== '1' || process.env.NODE_ENV !== 'development' ||
    database.hostname !== '127.0.0.1' || database.searchParams.get('schema') !== 'presentation') {
  throw new Error('Dati dimostrativi disponibili solo nello schema locale presentation.');
}
const db = new PrismaClient();
const address = 'Via Nazionale, 123\nCorigliano-Rossano (CS)';
const dataset = [
  { id: 'demoinvoltini', name: 'Involtini di vitello', description: 'Involtini di vitello con ripieno di prosciutto, formaggio e aromi freschi.' },
  { id: 'demohamburger', name: 'Hamburger di manzo', description: 'Hamburger di manzo preparato in macelleria.' },
  { id: 'demopolpette', name: 'Polpette della casa', description: 'Polpette di carne con erbe aromatiche.' },
  { id: 'demospiedini', name: 'Spiedini misti', description: 'Spiedini di carne e verdure pronti da grigliare.' },
  { id: 'demobistecca', name: 'Bistecca di manzo', description: 'Bistecca di manzo con osso, tagliata al momento.' },
];
const names = ['Mario Rossi', 'Lucia Greco', 'Antonio Ferraro', 'Giulia Marino', 'Elena Russo', 'Paolo De Luca'];
const counts = [2, 3, 5, 4, 7, 7, 10];
const statuses: OrderStatus[] = ['RECEIVED', 'PREPARING', 'READY', 'COMPLETED'];
const dateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });

try {
  const email = z.string().email().parse(process.env.ADMIN_BOOTSTRAP_EMAIL);
  const password = z.string().min(8).max(256).parse(process.env.ADMIN_BOOTSTRAP_PASSWORD);
  const image = await readFile(new URL('../../../assets/t-bone.jpg', import.meta.url));
  const bytes = Uint8Array.from(await sharp(image).webp().toBuffer());
  const passwordHash = await hashPassword(password);
  await db.$transaction([
    ...dataset.map(({ id, ...product }, sortOrder) => db.product.updateMany({ where: { id, name: { startsWith: '[DEMO]' } }, data: { ...product, sortOrder } })),
    db.catalogImage.updateMany({ where: { id: 'demobistecca' }, data: { bytes } }),
    db.promotion.updateMany({ where: { id: 'demoofferta', productId: 'demohamburger' }, data: {
      productId: 'demobistecca', pricePerKgCents: 2200, startsAt: new Date(), endsAt: new Date(Date.now() + 30 * 86400000),
    } }),
    db.businessSettings.updateMany({ where: { id: 'business', address: null }, data: { address, deliveryEnabled: true } }),
    db.deliveryZone.upsert({ where: { postalCode: '87064' }, create: { postalCode: '87064', city: 'Corigliano-Rossano', feeCents: 0 }, update: {} }),
    db.adminUser.upsert({ where: { email }, update: { passwordHash }, create: { email, passwordHash } }),
  ]);

  const catalog = await db.product.findMany({ where: { id: { in: dataset.map(product => product.id) } }, orderBy: { sortOrder: 'asc' } });
  const now = new Date();
  for (const [day, count] of counts.entries()) {
    const date = dateFormatter.format(new Date(now.getTime() - (counts.length - 1 - day) * 86400000));
    for (let i = 0; i < count; i++) {
      const product = catalog[(day + i) % catalog.length];
      const totalCents = product.pricePerKgCents;
      const person = (day + i) % names.length;
      const createdAt = day === counts.length - 1 ? now : new Date(`${date}T10:00:00Z`);
      const idempotencyKey = `presentation-${date}-${i}`;
      await db.order.upsert({ where: { idempotencyKey }, update: {}, create: {
        id: randomUUID(), idempotencyKey,
        requestHash: createHash('sha256').update(randomUUID()).digest('hex'),
        guestTokenHash: createHash('sha256').update(randomUUID()).digest('hex'),
        customerName: names[person], phone: `000000000${person}`, fulfillment: 'PICKUP', pickupSnapshot: { address },
        status: day === counts.length - 1 ? statuses[i % statuses.length] : 'COMPLETED',
        paymentStatus: 'PAID', createdAt, paidAt: createdAt, subtotalCents: totalCents, totalCents, deliveryFeeCents: 0,
        items: { create: { productId: product.id, name: product.name, grams: 1000, pricePerKgCents: totalCents, totalCents } },
      } });
    }
  }
  console.log('Catalogo, ordini e accesso della presentazione pronti.');
} finally {
  await db.$disconnect();
}
