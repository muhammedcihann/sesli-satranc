import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(projectRoot, 'node_modules', 'stockfish');
const destination = join(projectRoot, 'public', 'stockfish');
await mkdir(destination, { recursive: true });
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  await copyFile(join(source, 'bin', file), join(destination, file));
}
await copyFile(join(source, 'Copying.txt'), join(destination, 'Copying.txt'));
console.log('Stockfish lite WASM copied to public/stockfish.');
