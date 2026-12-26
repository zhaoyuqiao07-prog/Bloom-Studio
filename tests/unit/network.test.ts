import { describe, expect, it, vi } from 'vitest';

const fakeInterfaces = {
  lo0: [
    { family: 'IPv4', address: '127.0.0.1', internal: true },
    { family: 'IPv6', address: '::1', internal: true },
  ],
  en0: [
    { family: 'IPv4', address: '192.168.71.23', internal: false },
    { family: 'IPv6', address: 'fe80::1', internal: false },
    { family: 'IPv6', address: '240e:1234::1', internal: false },
  ],
  en1: [{ family: 'IPv4', address: '10.0.0.5', internal: false }],
  utun0: [{ family: 'IPv4', address: '10.8.0.2', internal: false }],
  docker0: [{ family: 'IPv4', address: '172.17.0.1', internal: false }],
  awdl0: [{ family: 'IPv4', address: '169.254.1.2', internal: false }],
};

vi.mock('node:os', () => ({
  default: { networkInterfaces: () => fakeInterfaces },
}));

import { lanIpv4Addresses } from '../../server/network';

describe('lanIpv4Addresses', () => {
  it('returns only physical, non-internal IPv4 addresses', () => {
    expect(lanIpv4Addresses()).toEqual(['192.168.71.23', '10.0.0.5']);
  });

  it('excludes loopback, link-local, virtual interfaces and IPv6', () => {
    const result = lanIpv4Addresses();
    expect(result).not.toContain('127.0.0.1');
    expect(result).not.toContain('169.254.1.2');
    expect(result).not.toContain('10.8.0.2');
    expect(result).not.toContain('172.17.0.1');
    expect(result.every((ip) => /^\d+\.\d+\.\d+\.\d+$/.test(ip))).toBe(true);
  });
});
