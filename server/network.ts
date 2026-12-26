import os from 'node:os';

/** Virtual / loopback interfaces that never represent a phone-reachable LAN address. */
const VIRTUAL_IFACE = /^(lo|utun|awdl|llw|docker|veth|br-|tun|tap|vmnet)/i;

/**
 * Non-internal IPv4 addresses on physical network interfaces, suitable for
 * scanning a gift QR from a phone on the same Wi-Fi without configuring
 * PUBLIC_BASE_URL.
 */
export function lanIpv4Addresses(): string[] {
  const out: string[] = [];
  for (const [name, entries] of Object.entries(os.networkInterfaces())) {
    if (VIRTUAL_IFACE.test(name)) continue;
    for (const addr of entries ?? []) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('127.') || addr.address.startsWith('169.254.')) continue;
      out.push(addr.address);
    }
  }
  return Array.from(new Set(out));
}
