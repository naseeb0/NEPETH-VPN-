import { spawn } from 'child_process';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import { app } from 'electron';
import fs from 'fs';
import tls from 'tls';
import crypto from 'crypto';
import { getBypassDomains } from '../storage/policies.js';

let xrayProcess = null;
let currentNode = null;
/** True only while we are deliberately killing the Xray child (stop VPN, app quit, start error). */
let intentionalStop = false;

const getXrayPath = () => {
  if (process.env.XRAY_BIN) return process.env.XRAY_BIN;

  if (process.platform === 'win32') {
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const localApp = process.env.LOCALAPPDATA || '';
    const winPaths = [
      join(programFiles, 'xray', 'xray.exe'),
      join(localApp, 'Programs', 'xray', 'xray.exe'),
      'xray.exe'
    ];
    for (const p of winPaths) {
      if (p === 'xray.exe' || fs.existsSync(p)) return p;
    }
    return 'xray.exe';
  }

  const commonPaths = [
    '/opt/homebrew/bin/xray',
    '/usr/local/bin/xray',
    'xray'
  ];

  for (const p of commonPaths) {
    if (fs.existsSync(p)) return p;
  }
  return 'xray';
};

const XRAY_BIN = getXrayPath();
export const LOCAL_SOCKS_PORT = 10808;
export const LOCAL_HTTP_PORT = 10809;

function buildStreamSettings(node) {
  const security = node.security || (node.tls ? 'tls' : 'none');
  const settings = {
    network: node.network || 'tcp',
    security
  };

  if (security === 'tls') {
    const tlsSettings = {
      serverName: node.sni || node.host
    };

    // Note: xray 25.x+ removed `allowInsecure` (migrated to `pinnedPeerCertSha256`),
    // so we don't pass it. Nodes that genuinely need cert-skip will fail at TLS
    // handshake with a clear error instead of crashing xray on startup.

    if (node.alpn) {
      tlsSettings.alpn = node.alpn.split(',').map((v) => v.trim()).filter(Boolean);
    }

    if (node.fingerprint) {
      tlsSettings.fingerprint = node.fingerprint;
    }

    settings.tlsSettings = tlsSettings;
  }

  if (security === 'reality') {
    settings.realitySettings = {
      serverName: node.sni || node.host,
      fingerprint: node.fingerprint || undefined,
      publicKey: node.publicKey || undefined,
      shortId: node.shortId || undefined,
      spiderX: node.spiderX || undefined
    };
  }

  if (settings.network === 'ws') {
    settings.wsSettings = {
      path: node.path || '/',
      headers: node.hostHeader ? { Host: node.hostHeader } : {}
    };
  }

  if (settings.network === 'grpc') {
    settings.grpcSettings = {
      serviceName: node.serviceName || ''
    };
  }

  return settings;
}

function buildOutbound(node) {
  if (node.type === 'vless') {
    return {
      tag: 'proxy',
      protocol: 'vless',
      settings: {
        vnext: [
          {
            address: node.host,
            port: node.port,
            users: [
              {
                id: node.uuid,
                encryption: node.encryption || 'none',
                flow: node.flow || undefined
              }
            ]
          }
        ]
      },
      streamSettings: buildStreamSettings(node)
    };
  }

  if (node.type === 'vmess') {
    return {
      tag: 'proxy',
      protocol: 'vmess',
      settings: {
        vnext: [
          {
            address: node.host,
            port: node.port,
            users: [
              {
                id: node.uuid,
                alterId: node.alterId || 0,
                security: node.encryption || 'auto'
              }
            ]
          }
        ]
      },
      streamSettings: buildStreamSettings(node)
    };
  }

  if (node.type === 'trojan') {
    return {
      tag: 'proxy',
      protocol: 'trojan',
      settings: {
        servers: [
          {
            address: node.host,
            port: node.port,
            password: node.password
          }
        ]
      },
      streamSettings: buildStreamSettings(node)
    };
  }

  throw new Error(`Unsupported protocol: ${node.type}`);
}

function buildRouting(bypassDomains) {
  const domainRules = (bypassDomains || [])
    .map((d) => String(d || '').trim().toLowerCase())
    .filter(Boolean)
    .map((d) => (d.startsWith('*.') ? `domain:${d.slice(2)}` : `domain:${d}`));

  if (domainRules.length === 0) return null;

  return {
    domainStrategy: 'AsIs',
    rules: [
      {
        type: 'field',
        domain: domainRules,
        outboundTag: 'direct'
      }
    ]
  };
}

function buildXrayConfig(node, bypassDomains) {
  // Keep config minimal: geoip/geosite rules require .dat files and can make Xray exit
  // or mis-route on installs without bundled geo files. We only use plain "domain:"
  // matchers for bypass rules — those work without any geo data. All other traffic uses
  // the first outbound (the proxy).
  const config = {
    log: {
      loglevel: 'warning'
    },
    inbounds: [
      {
        tag: 'socks-in',
        listen: '127.0.0.1',
        port: LOCAL_SOCKS_PORT,
        protocol: 'socks',
        settings: {
          auth: 'noauth',
          udp: true
        }
      },
      {
        tag: 'http-in',
        listen: '127.0.0.1',
        port: LOCAL_HTTP_PORT,
        protocol: 'http',
        settings: {
          allowTransparent: false
        }
      }
    ],
    outbounds: [
      buildOutbound(node),
      {
        tag: 'direct',
        protocol: 'freedom',
        settings: {}
      }
    ]
  };

  const routing = buildRouting(bypassDomains);
  if (routing) config.routing = routing;

  return config;
}

/**
 * Trust-on-first-use certificate pin.
 *
 * Modern Xray (25.x+/26.x) removed `allowInsecure` and replaced it with
 * `pinnedPeerCertSha256`. Many third-party nodes use a faked SNI or a self-signed
 * certificate, so standard verification fails and the tunnel never establishes.
 * We connect once from the user's own network, read the exact certificate the server
 * presents, and pin its SHA-256 — so Xray accepts precisely that cert (and nothing else).
 *
 * Returns a 64-char lowercase hex digest, or null if the probe could not complete.
 */
function probeCertSha256Hex(host, port, servername) {
  return new Promise((resolve) => {
    let settled = false;
    let socket;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      try { if (socket) socket.destroy(); } catch { /* ignore */ }
      resolve(value);
    };
    try {
      socket = tls.connect(
        {
          host,
          port: Number(port),
          servername: servername || host,
          rejectUnauthorized: false,
          timeout: 6000
        },
        () => {
          try {
            const cert = socket.getPeerCertificate(true);
            const hex = cert && cert.raw && cert.raw.length
              ? crypto.createHash('sha256').update(cert.raw).digest('hex')
              : null;
            finish(hex);
          } catch {
            finish(null);
          }
        }
      );
      socket.once('error', () => finish(null));
      socket.once('timeout', () => finish(null));
    } catch {
      finish(null);
    }
  });
}

async function writeConfig(node) {
  const userData = app.getPath('userData');
  const configPath = join(userData, 'xray-config.json');
  let bypassDomains = [];
  try {
    bypassDomains = await getBypassDomains();
  } catch (err) {
    console.error('[nepeth] Failed to load bypass policies:', err.message);
  }
  const config = buildXrayConfig(node, bypassDomains);

  // Skip-cert-verify nodes (faked SNI / self-signed) need cert pinning since this Xray
  // build removed `allowInsecure`. Probe the real cert and pin it before launching.
  const security = node.security || (node.tls ? 'tls' : 'none');
  if (security === 'tls' && node.allowInsecure) {
    const pin = await probeCertSha256Hex(node.host, node.port, node.sni || node.host);
    const proxy = config.outbounds.find((o) => o.tag === 'proxy');
    if (pin && proxy?.streamSettings?.tlsSettings) {
      proxy.streamSettings.tlsSettings.pinnedPeerCertSha256 = pin;
      console.log(`[nepeth] Pinned ${node.host} certificate (sha256 ${pin.slice(0, 12)}…) for skip-verify node`);
    } else {
      console.warn(
        `[nepeth] Could not reach ${node.host}:${node.port} to pin its certificate — ` +
          'the node may be offline/unreachable, so the TLS handshake (and the tunnel) may fail.'
      );
    }
  }

  await writeFile(configPath, JSON.stringify(config, null, 2), 'utf-8');
  return configPath;
}

export async function startXray(node, { onStatus } = {}) {
  if (!node) {
    throw new Error('No node selected');
  }

  if (node.unsupportedReason) {
    throw new Error(node.unsupportedReason);
  }

  if (xrayProcess) {
    throw new Error('Xray is already running');
  }

  intentionalStop = false;
  const configPath = await writeConfig(node);

  return new Promise((resolve, reject) => {
    const child = spawn(XRAY_BIN, ['run', '-config', configPath], {
      stdio: ['ignore', 'pipe', 'pipe'],
      // Stay attached to Electron; avoid orphan/daemon edge cases on some platforms
      detached: false
    });

    xrayProcess = child;
    currentNode = node;

    let resolved = false;

    // Xray logs "Xray X.Y.Z started" to stderr when ready
    const STARTUP_TIMEOUT_MS = 6000;
    const startupTimer = setTimeout(() => {
      if (!resolved) {
        // Process is running but no startup message seen yet — assume ready
        resolved = true;
        if (onStatus) onStatus('connected');
        resolve(true);
      }
    }, STARTUP_TIMEOUT_MS);

    function handleOutput(data) {
      const text = data.toString();
      if (!resolved && /started/i.test(text)) {
        resolved = true;
        clearTimeout(startupTimer);
        if (onStatus) onStatus('connected');
        resolve(true);
      }
    }

    child.stdout.on('data', (data) => {
      console.log(`Xray OUT: ${data}`);
      handleOutput(data);
    });

    child.stderr.on('data', (data) => {
      console.error(`Xray ERR: ${data}`);
      handleOutput(data);
    });

    child.once('error', (error) => {
      clearTimeout(startupTimer);
      if (!resolved) {
        resolved = true;
        xrayProcess = null;
        currentNode = null;
        reject(error);
      } else {
        // Error after startup — process died unexpectedly
        intentionalStop = false;
        xrayProcess = null;
        currentNode = null;
        if (onStatus) onStatus('disconnected', { unexpectedExit: true, reason: error.message });
      }
    });

    child.on('close', (code, signal) => {
      clearTimeout(startupTimer);
      const sigPart = signal ? ` signal=${signal}` : '';
      const deliberate = intentionalStop;
      intentionalStop = false;
      if (deliberate) {
        console.log(`[nepeth] Xray process ended after deliberate stop (code ${code}${sigPart})`);
      } else {
        console.log(
          `[nepeth] Xray process exited: code=${code}${sigPart} — if you did not click Disconnect, the app may have quit (⌘Q), dev hot-reload restarted Electron, or the OS stopped the process.`
        );
      }
      if (!resolved) {
        resolved = true;
        xrayProcess = null;
        currentNode = null;
        reject(new Error(`Xray process exited (code ${code}) before becoming ready. Is xray installed? Try: brew install xray`));
      } else {
        xrayProcess = null;
        currentNode = null;
        if (onStatus) onStatus('disconnected', { unexpectedExit: !deliberate, exitCode: code, signal });
      }
    });
  });
}

export function stopXray(reason = 'unspecified') {
  if (xrayProcess) {
    console.log(`[nepeth] Requesting Xray stop (${reason})`);
    intentionalStop = true;
    xrayProcess.kill();
    xrayProcess = null;
    currentNode = null;
    return true;
  }
  return false;
}

export function getXrayStatus() {
  return xrayProcess ? 'connected' : 'disconnected';
}

export function getCurrentNode() {
  return currentNode;
}
