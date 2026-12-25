import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createSynthViteConfig } from '../ABDShared/Components/StandaloneHost/createSynthViteConfig.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(createSynthViteConfig({
  synthRoot: __dirname,
  devPort: 5360,
  bankModelId: 'roland-cm32l',
  sharedAssets: [
    'bender.png',
    'backgrounds/bg_tile512.webp',
    'models/roland-cm32.webp',
    'models/thumbs/roland-cm32.webp',
    'fx/models/roland_mt32_reverb.webp',
    'fx/models/thumbs/roland_mt32_reverb.webp',
  ],
  extraBanks: [{ src: '../WORKING FOLDER/ABDSynths/ABDRMT32/Banks/Factory/Roland_CM32L_V102.abdbank', dest: 'Roland_CM32L_V102.abdbank' }],
}));
