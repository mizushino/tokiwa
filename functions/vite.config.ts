import { readFileSync } from 'fs';
import { builtinModules } from 'module';
import { resolve } from 'path';

import type { Plugin, UserConfig } from 'vite-plus';
import { defineConfig } from 'vite-plus';

interface PackageJson {
  name: string;
  version: string;
  engines?: Record<string, string>;
  dependencies?: Record<string, string>;
}

interface PackageLock {
  packages: Record<string, { version?: string }>;
}

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const pkg = readJson<PackageJson>(resolve(__dirname, 'package.json'));

// `dependencies` lists exactly the runtime packages installed by Firebase on
// deploy; they stay external. Everything else (devDependencies and transitive
// deps such as `uuid`) is bundled into `lib/index.cjs`.
const external = Object.keys(pkg.dependencies ?? {});
const isExternal = (id: string): boolean =>
  external.some((pkg) => id === pkg || id.startsWith(`${pkg}/`)) ||
  id.startsWith('node:') ||
  builtinModules.includes(id);

// Emits `lib/package.json`, the manifest of the deployable package
// (`firebase.json` uses `functions/lib` as the functions source). Runtime
// dependencies are pinned to the versions resolved in the root workspace
// lockfile, so the deployed code runs against what was built and tested.
// `npm run prepare:deploy` then generates `lib/package-lock.json` from it.
const deployManifest = (): Plugin => ({
  name: 'functions-deploy-manifest',
  generateBundle() {
    const lock = readJson<PackageLock>(resolve(__dirname, '../package-lock.json'));
    const dependencies = Object.fromEntries(
      external.map((name) => {
        const version =
          lock.packages[`functions/node_modules/${name}`]?.version ?? lock.packages[`node_modules/${name}`]?.version;
        if (!version) {
          throw new Error(`${name} is not installed; run \`npm install\` from the repository root`);
        }
        return [name, version];
      })
    );
    const manifest = {
      name: pkg.name,
      version: pkg.version,
      private: true,
      main: 'index.cjs',
      engines: pkg.engines,
      dependencies,
    };
    this.emitFile({
      type: 'asset',
      fileName: 'package.json',
      source: `${JSON.stringify(manifest, null, 2)}\n`,
    });
  },
});

const lint = JSON.parse(readFileSync(resolve(__dirname, 'oxlint-rules.json'), 'utf8'));

// Firebase Cloud Functions build.
// SSR/node target: our own source (and the aliased `@firestore` sources) are
// bundled, while runtime dependencies stay external and are installed by
// Firebase from the generated `lib/package.json` on deploy. Output is a
// CommonJS bundle at `lib/index.cjs`.
export default defineConfig({
  lint,
  plugins: [deployManifest()],
  resolve: {
    alias: {
      '@firestore': resolve(__dirname, '../firestore/src'),
      src: resolve(__dirname, 'src'),
    },
  },
  ssr: {
    // Bundle all dependencies except the ones marked external below.
    noExternal: true,
  },
  build: {
    ssr: resolve(__dirname, 'src/index.ts'),
    target: 'node24',
    outDir: 'lib',
    emptyOutDir: true,
    sourcemap: true,
    minify: 'oxc',
    rollupOptions: {
      external: isExternal,
      output: {
        format: 'cjs',
        entryFileNames: 'index.cjs',
      },
    },
  },
}) as UserConfig;
