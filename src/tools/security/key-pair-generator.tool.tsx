import KeyTool from './KeyTool.tsx';

export default function KeyPairGenerator() {
  return (
    <KeyTool
      id="key-pair"
      kinds={['ed25519', 'ecdsa', 'rsa', 'x25519']}
      formats={[{ value: 'pem', label: 'PEM' }, { value: 'jwk', label: 'JWK' }, { value: 'ssh', label: 'OpenSSH' }]}
      initial={{ kind: 'ed25519', format: 'pem' }}
    />
  );
}
