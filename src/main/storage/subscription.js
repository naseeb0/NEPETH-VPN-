import { app } from 'electron';
import { readFile, writeFile, mkdir, unlink } from 'fs/promises';
import { dirname, join } from 'path';

const FILE_NAME = 'subscription.json';

function getFilePath() {
  return join(app.getPath('userData'), FILE_NAME);
}

export async function getSubscription() {
  try {
    const raw = await readFile(getFilePath(), 'utf-8');
    const parsed = JSON.parse(raw);
    return typeof parsed?.url === 'string' ? parsed.url : '';
  } catch (err) {
    if (err.code === 'ENOENT') return '';
    throw err;
  }
}

export async function saveSubscription(url) {
  const value = String(url || '').trim();
  const filePath = getFilePath();
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(
    filePath,
    JSON.stringify({ url: value, savedAt: new Date().toISOString() }, null, 2),
    'utf-8'
  );
  return value;
}

export async function clearSubscription() {
  try {
    await unlink(getFilePath());
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  return true;
}
