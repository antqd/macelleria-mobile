import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../..', import.meta.url));
const stage = resolve(process.argv[2] ?? join(root, 'dist/vercel'));
const admin = join(root, 'apps/admin');
const api = join(root, 'packages/api');
const nextStatic = join(admin, '.next/static');
const logo = (await readdir(join(nextStatic, 'media'))).find(file => /^longhorn\..+\.png$/.test(file));
if (!logo) throw new Error('Logo admin mancante. Compila prima Next.js.');

await mkdir(dirname(stage), { recursive: true });
await mkdir(stage);
await Promise.all(['api', 'prisma', 'public/_next', 'server'].map(directory => mkdir(join(stage, directory), { recursive: true })));
await Promise.all([
  cp(join(admin, 'public/shop'), join(stage, 'public/shop'), { recursive: true }),
  cp(join(admin, '.next/server/app/index.html'), join(stage, 'public/admin.html')),
  cp(nextStatic, join(stage, 'public/_next/static'), { recursive: true }),
  cp(join(api, 'prisma/schema.prisma'), join(stage, 'prisma/schema.prisma')),
  cp(join(root, 'scripts/vercel/gateway.mjs'), join(stage, 'api/gateway.mjs')),
]);

for (const file of await readdir(join(api, 'src'))) {
  if (!file.endsWith('.ts') || file.endsWith('.test.ts') || file === 'index.ts') continue;
  const source = await readFile(join(api, 'src', file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    fileName: file,
  });
  await writeFile(join(stage, 'server', file.replace(/\.ts$/, '.js')), outputText);
}

const apiPackage = JSON.parse(await readFile(join(api, 'package.json'), 'utf8'));
const hostedPackage = {
  name: 'macelleria-chiappetta', private: true, type: 'module', engines: { node: '22.x' },
  scripts: { postinstall: 'prisma generate' }, dependencies: apiPackage.dependencies, devDependencies: apiPackage.devDependencies,
};
const routes = ['store', 'admin', 'images'].map(scope => ({
  source: `/gateway/${scope}/:path*`, destination: `/api/gateway?scope=${scope}&route=:path*`,
}));
const config = {
  framework: null, outputDirectory: 'public', regions: ['fra1'],
  redirects: [{ source: '/', destination: '/shop', permanent: false }],
  headers: [{ source: '/:path*', headers: [
    { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
  ] }],
  rewrites: [
    { source: '/shop', destination: '/shop/index.html' },
    { source: '/admin', destination: '/admin.html' },
    { source: '/_next/image', destination: `/_next/static/media/${logo}` },
    ...routes,
  ],
};
await Promise.all([
  writeFile(join(stage, 'package.json'), `${JSON.stringify(hostedPackage, null, 2)}\n`),
  writeFile(join(stage, 'vercel.json'), `${JSON.stringify(config, null, 2)}\n`),
]);
console.log(`Pacchetto Vercel pronto in ${stage}`);
