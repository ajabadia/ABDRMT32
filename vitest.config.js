import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const bankManagerWorkspaceRoot = path.resolve(__dirname, '..', 'ABDBankManager', 'packages', 'workspace', 'src');

export default defineConfig({
  resolve: {
    alias: {
      '@abdsynths/bank-manager-workspace': path.join(bankManagerWorkspaceRoot, 'index.js'),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['WebUI/src/**/*.test.js', 'Tests/**/*.test.js'],
  },
});
