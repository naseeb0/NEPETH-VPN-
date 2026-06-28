import { app } from 'electron';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { dirname, join } from 'path';

const FILE_NAME = 'profiles.json';

function getFilePath() {
  return join(app.getPath('userData'), FILE_NAME);
}

function makeId() {
  return `profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeNodeId(node) {
  const base = `${node.type}-${node.host}-${node.port}-${node.uuid || node.password || 'node'}`;
  return base.replace(/[^a-zA-Z0-9-_:.]/g, '_');
}

// Migrate flat v1 profiles (the profile WAS a node) to container v2.
function migrate(profile) {
  if (!profile || typeof profile !== 'object') return null;
  if (Array.isArray(profile.nodes)) return profile;
  if (profile.host) {
    return {
      id: profile.id || makeId(),
      name: profile.name || `${profile.type?.toUpperCase() || 'Proxy'} Profile`,
      nodes: [{ ...profile, id: profile.id || makeNodeId(profile) }],
      createdAt: profile.createdAt || new Date().toISOString()
    };
  }
  return null;
}

async function readAll() {
  try {
    const raw = await readFile(getFilePath(), 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(migrate).filter(Boolean);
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

export async function listProfiles() {
  return readAll();
}

export async function addProfile({ name, sourceUri, nodes }) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    throw new Error('Profile needs at least one node');
  }
  const list = await readAll();
  const entry = {
    id: makeId(),
    name: name?.trim() || nodes[0].name || `${nodes[0].type?.toUpperCase() || 'Proxy'} Profile`,
    ...(sourceUri ? { sourceUri } : {}),
    nodes: nodes.map((n) => ({ ...n, id: n.id || makeNodeId(n) })),
    createdAt: new Date().toISOString()
  };
  list.push(entry);
  await writeAll(list);
  return entry;
}

export async function updateProfile(id, { name, sourceUri, nodes }) {
  const list = await readAll();
  const idx = list.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error('Profile not found');
  const current = list[idx];
  const next = {
    ...current,
    ...(name !== undefined ? { name: name?.trim() || current.name } : {}),
    ...(sourceUri !== undefined ? { sourceUri } : {}),
    ...(Array.isArray(nodes) && nodes.length > 0
      ? { nodes: nodes.map((n) => ({ ...n, id: n.id || makeNodeId(n) })) }
      : {}),
    updatedAt: new Date().toISOString()
  };
  list[idx] = next;
  await writeAll(list);
  return next;
}

export async function deleteProfile(id) {
  const list = await readAll();
  const next = list.filter((p) => p.id !== id);
  await writeAll(next);
  return next;
}

export async function clearAllProfiles() {
  await writeAll([]);
  return [];
}
