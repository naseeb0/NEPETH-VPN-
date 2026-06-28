import { Buffer } from 'buffer';
import YAML from 'yaml';

function decodeBase64(input) {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64').toString('utf-8');
}

function parseBoolean(input) {
  if (input === null || input === undefined) return false;
  const normalized = String(input).toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

function normalizeNodeId(node) {
  const base = `${node.type}-${node.host}-${node.port}-${node.uuid || node.password || 'node'}`;
  return base.replace(/[^a-zA-Z0-9-_:.]/g, '_');
}

function looksLikeClashYaml(input) {
  return /(^|\n)\s*proxies\s*:/i.test(input);
}

function mapClashProxy(proxy) {
  if (!proxy || typeof proxy !== 'object') return null;

  const type = String(proxy.type || '').toLowerCase();
  if (!type) return null;

  if (!['vmess', 'vless', 'trojan'].includes(type)) {
    return {
      id: `unsupported-${type}-${proxy.name || 'node'}`,
      type,
      name: proxy.name || 'Unsupported Node',
      unsupportedReason: `Unsupported protocol ${type}`
    };
  }

  const wsOpts = proxy['ws-opts'] || proxy.wsOpts || proxy.ws_opts || {};
  const wsHeaders = wsOpts.headers || {};
  const grpcOpts = proxy['grpc-opts'] || proxy.grpcOpts || {};
  const realityOpts = proxy['reality-opts'] || proxy.realityOpts || {};
  const alpnValue = Array.isArray(proxy.alpn) ? proxy.alpn.join(',') : proxy.alpn || '';
  const tls = Boolean(proxy.tls);
  const allowInsecure = Boolean(proxy['skip-cert-verify']);
  const hasReality = Boolean(realityOpts['public-key'] || realityOpts.publicKey || realityOpts.public_key);
  const security = hasReality ? 'reality' : tls ? 'tls' : 'none';

  const node = {
    type,
    name: proxy.name || `${type.toUpperCase()} Node`,
    host: proxy.server,
    port: Number(proxy.port || (tls ? 443 : 80)),
    uuid: type === 'vmess' || type === 'vless' ? proxy.uuid : undefined,
    password: type === 'trojan' ? proxy.password : undefined,
    alterId: Number(proxy.alterId || proxy.alterid || 0),
    encryption: proxy.encryption || proxy.cipher || (type === 'vless' ? 'none' : undefined),
    flow: proxy.flow || '',
    network: proxy.network || (grpcOpts['grpc-service-name'] ? 'grpc' : wsOpts.path ? 'ws' : 'tcp'),
    path: wsOpts.path || '',
    hostHeader: wsHeaders.Host || wsHeaders.host || '',
    sni: proxy.sni || proxy.servername || '',
    alpn: alpnValue,
    tls: security === 'tls',
    security,
    allowInsecure,
    serviceName: grpcOpts['grpc-service-name'] || grpcOpts.serviceName || '',
    fingerprint: proxy['client-fingerprint'] || proxy.fingerprint || '',
    publicKey: realityOpts['public-key'] || realityOpts.publicKey || realityOpts.public_key || '',
    shortId: realityOpts['short-id'] || realityOpts.shortId || realityOpts.short_id || '',
    spiderX: realityOpts['spider-x'] || realityOpts.spiderX || realityOpts.spider_x || ''
  };

  node.id = normalizeNodeId(node);
  return node;
}

function parseClashYaml(text) {
  const doc = YAML.parse(text);
  const proxies = Array.isArray(doc?.proxies) ? doc.proxies : [];
  return proxies.map(mapClashProxy).filter(Boolean);
}

function parseVmess(line) {
  const payload = line.slice('vmess://'.length);
  const json = JSON.parse(decodeBase64(payload));
  const tls = json.tls === 'tls';
  const node = {
    type: 'vmess',
    name: json.ps || 'VMess Node',
    host: json.add,
    port: Number(json.port || 443),
    uuid: json.id,
    alterId: Number(json.aid || 0),
    encryption: json.scy || 'auto',
    network: json.net || 'tcp',
    path: json.path || '',
    hostHeader: json.host || '',
    sni: json.sni || '',
    tls,
    security: tls ? 'tls' : 'none'
  };

  node.id = normalizeNodeId(node);
  return node;
}

function parseVlessOrTrojan(line) {
  const url = new URL(line);
  const type = url.protocol.replace(':', '');
  const params = url.searchParams;
  const security = params.get('security') || (type === 'trojan' ? 'tls' : 'none');
  const tls = security === 'tls';
  const allowInsecure =
    parseBoolean(params.get('allowInsecure')) ||
    parseBoolean(params.get('insecure')) ||
    parseBoolean(params.get('skip-cert-verify'));

  const node = {
    type,
    name: decodeURIComponent(url.hash.replace('#', '')) || `${type.toUpperCase()} Node`,
    host: url.hostname,
    port: Number(url.port || (tls ? 443 : 80)),
    uuid: type === 'vless' ? url.username : undefined,
    password: type === 'trojan' ? url.username : undefined,
    encryption: params.get('encryption') || (type === 'vless' ? 'none' : undefined),
    flow: params.get('flow') || '',
    network: params.get('type') || 'tcp',
    path: params.get('path') || '',
    hostHeader: params.get('host') || '',
    sni: params.get('sni') || '',
    alpn: params.get('alpn') || '',
    serviceName: params.get('serviceName') || params.get('service') || '',
    fingerprint: params.get('fp') || params.get('fingerprint') || '',
    publicKey: params.get('pbk') || params.get('publicKey') || params.get('public-key') || '',
    shortId: params.get('sid') || params.get('shortId') || params.get('short-id') || '',
    spiderX: params.get('spx') || params.get('spiderX') || params.get('spider-x') || '',
    tls,
    security,
    allowInsecure
  };

  if (security && !['tls', 'none', 'reality'].includes(security)) {
    node.unsupportedReason = `Security mode ${security} is not supported yet`;
  }

  if (security === 'reality' && type !== 'vless') {
    node.unsupportedReason = 'Reality is only supported for VLESS nodes.';
  }

  node.id = normalizeNodeId(node);
  return node;
}

function normalizeInput(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('://')) return trimmed;

  try {
    const decoded = decodeBase64(trimmed);
    return decoded.includes('://') ? decoded : trimmed;
  } catch (error) {
    return trimmed;
  }
}

export function parseProxyUri(uri) {
  const line = String(uri || '').trim();
  if (!line) throw new Error('Empty URI');

  if (line.startsWith('vmess://')) return parseVmess(line);
  if (line.startsWith('vless://') || line.startsWith('trojan://')) return parseVlessOrTrojan(line);

  throw new Error('Unsupported URI scheme. Use vless://, vmess://, or trojan://');
}

export function parseSubscription(raw) {
  const normalized = normalizeInput(raw);
  if (!normalized) return [];

  if (looksLikeClashYaml(normalized)) {
    return parseClashYaml(normalized);
  }

  const lines = normalized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const nodes = [];

  for (const line of lines) {
    try {
      if (line.startsWith('vmess://')) {
        nodes.push(parseVmess(line));
        continue;
      }

      if (line.startsWith('vless://') || line.startsWith('trojan://')) {
        nodes.push(parseVlessOrTrojan(line));
        continue;
      }
    } catch (error) {
      nodes.push({
        id: `invalid-${nodes.length + 1}`,
        type: 'invalid',
        name: 'Invalid Node',
        error: error.message
      });
    }
  }

  return nodes;
}
