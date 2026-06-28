import { app } from 'electron';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { dirname, join } from 'path';

const FILE_NAME = 'policies.json';

function getFilePath() {
  return join(app.getPath('userData'), FILE_NAME);
}

function normalizeDomain(input) {
  let value = String(input || '').trim().toLowerCase();
  if (!value) return '';
  value = value.replace(/^https?:\/\//, '');
  value = value.split('/')[0];
  value = value.replace(/:\d+$/, '');
  if (!/^[a-z0-9.*-]+$/.test(value)) return '';
  return value;
}

async function readAll() {
  try {
    const raw = await readFile(getFilePath(), 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

async function writeAll(list) {
  const filePath = getFilePath();
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(list, null, 2), 'utf-8');
}

function makeId() {
  return `policy-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function listPolicies() {
  return readAll();
}

export async function addPolicy(domain) {
  const normalized = normalizeDomain(domain);
  if (!normalized) {
    throw new Error('Invalid domain. Use e.g. example.com or *.example.com');
  }

  const list = await readAll();
  if (list.some((p) => p.domain === normalized)) {
    throw new Error(`${normalized} is already bypassed`);
  }

  const entry = {
    id: makeId(),
    domain: normalized,
    addedAt: new Date().toISOString()
  };
  list.push(entry);
  await writeAll(list);
  return entry;
}

export async function removePolicy(id) {
  const list = await readAll();
  const next = list.filter((p) => p.id !== id);
  await writeAll(next);
  return next;
}

export async function getBypassDomains() {
  const list = await readAll();
  return list.map((p) => p.domain).filter(Boolean);
}
