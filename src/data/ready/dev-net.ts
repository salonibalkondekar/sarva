import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const net = 'M12 3v6M5 21v-4h14v4M12 13v4M8 9h8v4H8z';
const key = 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z';

const tools: Record<string, ReadyInfo> = {
  'subnet-calculator': t('subnet-calculator', 'Work out a subnet from an address and prefix or mask: network, broadcast, usable range, host count, wildcard and reverse zone. Step to the next subnet.', net),
  'subnet-splitter': t('subnet-splitter', 'Cut a network into equal subnets, or into sizes you need (VLSM), biggest first, with what’s left free. Save the plan as CSV.', net),
  'ip-range-to-cidr': t('ip-range-to-cidr', 'Turn IP ranges into the fewest CIDR blocks, or merge a messy list of ranges and CIDRs into a tidy one. IPv4 and IPv6.', net),
  'ipv6-calculator': t('ipv6-calculator', 'Read an IPv6 prefix: full and short forms, first and last address, how many /64s it holds, its kind and reverse zone, plus EUI-64 from a MAC.', net),
  'ip-address-converter': t('ip-address-converter', 'Write an IP address every way: dotted, number, hex, binary, octal, IPv4-mapped IPv6 and reverse DNS. Reads any of them back too.', net),
  'chmod-calculator': t('chmod-calculator', 'Tick boxes or type 755 or rwxr-xr-x to get the chmod command both ways, with setuid, setgid, sticky, changes like u+x, and umask.', key),
};

export default tools;
