import KeyTool from './KeyTool.tsx';

export default function SshKeyGenerator() {
  return <KeyTool id="ssh-key" kinds={['ed25519', 'ecdsa', 'rsa']} formats={[{ value: 'ssh', label: 'OpenSSH' }]} initial={{ kind: 'ed25519', format: 'ssh', bits: 4096 }} art />;
}
