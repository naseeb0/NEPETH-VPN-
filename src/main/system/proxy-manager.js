import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

function escapeForDoubleQuotes(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$')
    .replace(/`/g, '\\`');
}

function buildShellCommand(args) {
  const escapedArgs = args.map((arg) => `"${escapeForDoubleQuotes(arg)}"`);
  return `networksetup ${escapedArgs.join(' ')}`;
}

async function runNetworksetup(args) {
  try {
    const { stdout } = await execFileAsync('networksetup', args);
    return stdout;
  } catch (error) {
    const message = `${error.stderr || ''} ${error.stdout || ''} ${error.message || ''}`;
    if (/not authorized|privileges|administrator/i.test(message)) {
      const command = buildShellCommand(args);
      await execFileAsync('osascript', [
        '-e',
        `do shell script "${command}" with administrator privileges`
      ]);
      return '';
    }
    throw error;
  }
}

async function listNetworkServices() {
  const stdout = await runNetworksetup(['-listallnetworkservices']);
  return stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('An asterisk'))
    .filter((line) => !line.startsWith('*'));
}

async function getDefaultInterface() {
  try {
    const { stdout } = await execFileAsync('route', ['get', 'default']);
    const match = stdout.match(/interface: (\S+)/);
    return match ? match[1] : null;
  } catch (error) {
    return null;
  }
}

async function getNetworkServiceOrder() {
  const stdout = await runNetworksetup(['-listnetworkserviceorder']);
  const lines = stdout.split('\n');
  const services = [];
  let current = null;

  for (const line of lines) {
    const nameMatch = line.match(/^\(\d+\)\s+(.*)$/);
    if (nameMatch) {
      current = { name: nameMatch[1], device: '' };
      services.push(current);
      continue;
    }

    const deviceMatch = line.match(/Device: (\S+)/);
    if (deviceMatch && current) {
      current.device = deviceMatch[1];
    }
  }

  return services;
}

async function getActiveNetworkService() {
  const iface = await getDefaultInterface();
  const services = await getNetworkServiceOrder();

  if (iface) {
    const match = services.find((service) => service.device === iface);
    if (match) return match.name;
  }

  if (services.length > 0) return services[0].name;
  const all = await listNetworkServices();
  return all[0] || null;
}

/** Nepeth local SOCKS — used to detect our own proxy in status checks */
const NEPETH_SOCKS_HOST = '127.0.0.1';
const NEPETH_SOCKS_PORT = '10808';

async function applyProxyToService(service, enabled, host, port, httpPort) {
  if (enabled) {
    await runNetworksetup(['-setsocksfirewallproxy', service, host, String(port)]);
    await runNetworksetup(['-setsocksfirewallproxystate', service, 'on']);
    await runNetworksetup(['-setwebproxy', service, host, httpPort]);
    await runNetworksetup(['-setwebproxystate', service, 'on']);
    await runNetworksetup(['-setsecurewebproxy', service, host, httpPort]);
    await runNetworksetup(['-setsecurewebproxystate', service, 'on']);
  } else {
    await runNetworksetup(['-setsocksfirewallproxystate', service, 'off']);
    await runNetworksetup(['-setwebproxystate', service, 'off']);
    await runNetworksetup(['-setsecurewebproxystate', service, 'off']);
  }
}

function parseNetworksetupOutput(text) {
  const lines = text.split('\n');
  const result = {};
  for (const line of lines) {
    const index = line.indexOf(':');
    if (index === -1) continue;
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim();
    result[key] = value;
  }
  return result;
}

export async function getSystemProxyStatus() {
  if (process.platform !== 'darwin') {
    return { supported: false, enabled: false, reason: 'System proxy is only implemented for macOS.' };
  }

  const services = await listNetworkServices();
  if (services.length === 0) {
    return { supported: true, enabled: false, reason: 'No network services found.' };
  }

  const matching = [];
  for (const service of services) {
    try {
      const stdout = await runNetworksetup(['-getsocksfirewallproxy', service]);
      const info = parseNetworksetupOutput(stdout);
      const socksOn = info.Enabled && info.Enabled.toLowerCase() === 'yes';
      const server = (info.Server || '').trim();
      const port = String(info.Port || '').trim();
      if (socksOn && server === NEPETH_SOCKS_HOST && port === NEPETH_SOCKS_PORT) {
        matching.push(service);
      }
    } catch {
      /* ignore per-service failures */
    }
  }

  if (matching.length > 0) {
    return {
      supported: true,
      enabled: true,
      service: matching.join(', '),
      host: NEPETH_SOCKS_HOST,
      port: NEPETH_SOCKS_PORT
    };
  }

  const fallback = await getActiveNetworkService();
  let host = '';
  let port = '';
  if (fallback) {
    try {
      const stdout = await runNetworksetup(['-getsocksfirewallproxy', fallback]);
      const info = parseNetworksetupOutput(stdout);
      host = info.Server || '';
      port = info.Port || '';
    } catch {
      /* ignore */
    }
  }

  return {
    supported: true,
    enabled: false,
    service: fallback || services[0],
    host,
    port
  };
}

export async function setSystemProxy(enabled, host, port) {
  if (process.platform !== 'darwin') {
    return { supported: false, enabled: false, reason: 'System proxy is only implemented for macOS.' };
  }

  const services = await listNetworkServices();
  if (services.length === 0) {
    return { supported: true, enabled: false, reason: 'No network services found.' };
  }

  // HTTP inbound is always SOCKS port + 1 (10808 → 10809)
  const httpPort = String(Number(port) + 1);

  const failures = [];
  for (const service of services) {
    try {
      await applyProxyToService(service, enabled, host, port, httpPort);
    } catch (err) {
      failures.push(`${service}: ${err.message || String(err)}`);
    }
  }

  if (enabled && failures.length === services.length) {
    throw new Error(
      `Could not enable proxy on any interface (${failures.slice(0, 3).join('; ')}). Grant admin if prompted.`
    );
  }

  const ok = services.length - failures.length;
  const label =
    ok === services.length
      ? `all ${services.length} services`
      : `${ok}/${services.length} services (${failures.length} skipped)`;

  return { supported: true, enabled: Boolean(enabled), service: label };
}
