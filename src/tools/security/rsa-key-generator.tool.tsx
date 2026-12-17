import KeyTool from './KeyTool.tsx';

export default function RsaKeyGenerator() {
  return (
    <KeyTool
      id="rsa-key"
      kinds={['rsa']}
      showKind={false}
      formats={[{ value: 'pem', label: 'PKCS#8' }, { value: 'pkcs1', label: 'PKCS#1' }, { value: 'jwk', label: 'JWK' }, { value: 'ssh', label: 'OpenSSH' }]}
      initial={{ kind: 'rsa', bits: 3072, format: 'pem' }}
    />
  );
}
