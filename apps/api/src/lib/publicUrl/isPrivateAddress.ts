/**
 * @atlas
 * @kind validator
 * @partOf feature:webhooks, feature:integrations
 */
import { BlockList, isIP } from 'node:net';

const privateSubnets: [network: string, prefix: number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
  ['::', 96],
  ['::ffff:0:0:0', 96],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001::', 32],
  ['2001:2::', 48],
  ['2001:10::', 28],
  ['2001:20::', 28],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8],
];

const addressFamily = (address: string) => (isIP(address) === 4 ? 'ipv4' : 'ipv6');

// why: BlockList checks an IPv4-mapped IPv6 address against the IPv4 subnets, in either spelling.
const privateAddresses = new BlockList();
for (const [network, prefix] of privateSubnets)
  privateAddresses.addSubnet(network, prefix, addressFamily(network));

export const isPrivateAddress = (address: string): boolean =>
  isIP(address) !== 0 && privateAddresses.check(address, addressFamily(address));
