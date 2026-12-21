import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createSharedBanksPlugin } from '../ABDShared/Assets/banks/serveSharedBanksPlugin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const sharedRoot = path.resolve(__dirname, '..', 'ABDShared');
const sharedAssetsRoot = path.resolve(sharedRoot, 'Assets');
const sharedAssetsDir = path.resolve(sharedAssetsRoot, 'assets');
const bankManagerWorkspaceRoot = path.resolve(__dirname, '..', 'ABDBankManager', 'packages', 'workspace', 'src');
const mcxBanksDir = path.resolve(__dirname, '..', 'ABDMCX0X', 'WebUI', 'dist', 'banks');
const localBanksDir = path.resolve(__dirname, 'Banks');

export default defineConfig({
  root: path.resolve(__dirname, 'WebUI'),
  base: './',
  resolve: {
    alias: {
      '@abdsynths/bank-manager-workspace': path.join(bankManagerWorkspaceRoot, 'index.js'),
    },
  },
  plugins: [
    {
      name: 'serve-and-copy-mt32-assets',
      configureServer(server) {
        const isInside = (fp, rootDir) => fp === rootDir || fp.startsWith(rootDir + path.sep);
        server.middlewares.use('/wasm', (req, res, next) => {
          const wasmRoot = path.resolve(__dirname, 'WebUI', 'src', 'wasm');
          const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
          const fp = path.resolve(wasmRoot, rel);
          if (isInside(fp, wasmRoot) && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
            res.setHeader('Content-Type', fp.endsWith('.wasm') ? 'application/wasm' : 'application/javascript; charset=utf-8');
            fs.createReadStream(fp).pipe(res);
            return;
          }
          next();
        });
        server.middlewares.use('/banks', (req, res, next) => {
          const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
          const candidates = [
            path.resolve(__dirname, rel),
            path.resolve(localBanksDir, rel),
            path.resolve(mcxBanksDir, rel),
            path.resolve(mcxBanksDir, 'PENDING', rel),
          ];
          const found = candidates.find((fp) => fs.existsSync(fp) && fs.statSync(fp).isFile());
          if (found) {
            res.setHeader('Content-Type', found.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream');
            fs.createReadStream(found).pipe(res);
            return;
          }
          next();
        });
        server.middlewares.use('/assets', (req, res, next) => {
          const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
          const pA = path.resolve(sharedAssetsDir, rel);
          const pB = path.resolve(sharedAssetsRoot, rel);
          const candidate = isInside(pA, sharedAssetsDir) && fs.existsSync(pA) && fs.statSync(pA).isFile()
            ? pA
            : (isInside(pB, sharedAssetsRoot) && fs.existsSync(pB) && fs.statSync(pB).isFile() ? pB : '');
          if (candidate) {
            const ext = path.extname(candidate).toLowerCase();
            res.setHeader('Content-Type', ext === '.webp' ? 'image/webp' : ext === '.png' ? 'image/png' : ext === '.svg' ? 'image/svg+xml' : 'application/octet-stream');
            fs.createReadStream(candidate).pipe(res);
            return;
          }
          next();
        });
      },
      closeBundle() {
        const distAssets = path.resolve(__dirname, 'WebUI', 'dist', 'assets');
        for (const rel of [
          path.join('models', 'roland-cm32.webp'),
          path.join('models', 'thumbs', 'roland-cm32.webp'),
          path.join('fx', 'models', 'roland_mt32_reverb.webp'),
          path.join('fx', 'models', 'thumbs', 'roland_mt32_reverb.webp'),
          path.join('backgrounds', 'bg_tile512.webp'),
          'bender.png',
        ]) {
          const pA = path.join(sharedAssetsDir, rel);
          const src = fs.existsSync(pA) ? pA : path.join(sharedAssetsRoot, rel);
          const dst = path.join(distAssets, rel);
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            fs.copyFileSync(src, dst);
          }
        }
        const icon32 = path.resolve(__dirname, 'Assets', 'icons', 'abdrmt32_32.png');
        if (fs.existsSync(icon32)) {
          fs.mkdirSync(distAssets, { recursive: true });
          fs.copyFileSync(icon32, path.join(distAssets, 'abdrmt32_32.png'));
        }
        const srcWasm = path.resolve(__dirname, 'WebUI', 'src', 'wasm');
        const dstWasm = path.resolve(__dirname, 'WebUI', 'dist', 'wasm');
        if (fs.existsSync(srcWasm)) {
          fs.mkdirSync(dstWasm, { recursive: true });
          for (const entry of fs.readdirSync(srcWasm)) {
            const fp = path.join(srcWasm, entry);
            if (fs.statSync(fp).isFile()) fs.copyFileSync(fp, path.join(dstWasm, entry));
          }
        }
        const srcBank = fs.existsSync(path.join(__dirname, 'Roland_CM32L_V102.abdbank'))
          ? path.join(__dirname, 'Roland_CM32L_V102.abdbank')
          : path.join(mcxBanksDir, 'PENDING', 'Roland_CM32L_V102.abdbank');
        const dstBank = path.resolve(__dirname, 'WebUI', 'dist', 'banks', 'Roland_CM32L_V102.abdbank');
        if (fs.existsSync(srcBank)) {
          fs.mkdirSync(path.dirname(dstBank), { recursive: true });
          fs.copyFileSync(srcBank, dstBank);
        }
      },
    },
    createSharedBanksPlugin('roland-cm32l', path.resolve(__dirname, 'WebUI', 'dist')),
  ],
  build: {
    outDir: path.resolve(__dirname, 'WebUI', 'dist'),
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
  server: {
    port: 5360,
    strictPort: true,
    fs: { allow: [path.resolve(__dirname, '..')] },
  },
});
