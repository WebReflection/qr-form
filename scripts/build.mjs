import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const barcodeDist = resolve(root, 'node_modules/@webreflection/barcode/dist');
const tscBin = resolve(root, 'node_modules/.bin/tsc');

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

// Generate and type-check JSDoc TypeScript declarations via tsc
const emitTypes = async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'qr-form-dts-'));
  try {
    execFileSync(
      tscBin,
      [
        '--allowJs',
        '--checkJs',
        '--declaration',
        '--emitDeclarationOnly',
        '--stripInternal',
        '--strict',
        '--target', 'es2022',
        '--lib', 'esnext,dom,dom.iterable',
        '--module', 'nodenext',
        '--moduleResolution', 'nodenext',
        '--outDir', tmp,
        resolve(root, 'index.js'),
        resolve(root, 'format.js'),
      ],
      { cwd: root, stdio: 'inherit' }
    );

    const [indexDts, formatDts] = await Promise.all([
      readFile(join(tmp, 'index.d.ts'), 'utf8'),
      readFile(join(tmp, 'format.d.ts'), 'utf8'),
    ]);

    // Inline format.d.ts declarations into dist/index.d.ts so dist/ has no dangling ./format.js ref
    return indexDts.replace(
      /import\s*\{[^}]*\}\s*from\s*['"]\.\/format\.js['"];\r?\nexport\s*\{[^}]*\};\r?\n/,
      `${formatDts.trimEnd()}\n`
    );
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
};

const indexDts = await emitTypes();

await Promise.all([
  // Bundle & minify index.js (+ format.js, @webreflection/utils/map, @webreflection/barcode/main)
  build({
    entryPoints: [resolve(root, 'index.js')],
    outfile: resolve(dist, 'index.js'),
    bundle: true,
    format: 'esm',
    target: 'esnext',
    minify: true,
    treeShaking: true,
    legalComments: 'none',
  }),

  // Minify default scanner UI stylesheet
  build({
    entryPoints: [resolve(barcodeDist, 'css.css')],
    outfile: resolve(dist, 'css.css'),
    minify: true,
    legalComments: 'none',
  }),

  // Emit self-contained index.d.ts
  writeFile(resolve(dist, 'index.d.ts'), indexDts, 'utf8'),

  // Copy pre-compiled worker, worker types, and wasm artifacts verbatim
  cp(resolve(barcodeDist, 'worker.js'), resolve(dist, 'worker.js')),
  cp(resolve(barcodeDist, 'worker.d.ts'), resolve(dist, 'worker.d.ts')),
  cp(resolve(barcodeDist, 'wasm.wasm'), resolve(dist, 'wasm.wasm')),
]);

const files = ['index.js', 'index.d.ts', 'css.css', 'worker.js', 'worker.d.ts', 'wasm.wasm'];
const sizes = await Promise.all(
  files.map(async f => `${f} (${((await stat(resolve(dist, f))).size / 1024).toFixed(1)} KB)`)
);
console.log('Built dist/:', sizes.join(', '));
