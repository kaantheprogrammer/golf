// Yerel ağ adresi ve HTTPS sertifikası.
import dgram from 'node:dgram';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import selfsigned from 'selfsigned';

// Varsayılan ağ kartının adresi. UDP connect paket göndermez, yalnızca yolu seçer;
// böylece sanal kartlar (VPN, Hyper-V, WSL) yerine gerçek ağ bulunur.
export function lanAddress() {
  return new Promise((resolve) => {
    const s = dgram.createSocket('udp4');
    const fallback = () => {
      const all = Object.values(os.networkInterfaces()).flat();
      resolve(all.find((a) => a.family === 'IPv4' && !a.internal)?.address || '127.0.0.1');
    };
    s.once('error', () => { s.close(); fallback(); });
    s.connect(53, '192.0.2.1', () => {
      const { address } = s.address();
      s.close();
      if (address && address !== '0.0.0.0') resolve(address); else fallback();
    });
  });
}

// Telefonun hareket sensörü yalnızca HTTPS'te çalışır. Yerel ağ için kendinden
// imzalı sertifika üretilir ve .cert klasöründe saklanır.
export async function certificate(dir, ip) {
  const file = path.join(dir, 'cert.json');
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (saved.ip === ip && saved.expires > Date.now() + 864e5) return saved;
  } catch { /* yok ya da bozuk: yenisi üretilir */ }
  const expires = Date.now() + 365 * 864e5;
  const pems = await selfsigned.generate([{ name: 'commonName', value: 'Golf (yerel)' }], {
    keySize: 2048,
    algorithm: 'sha256',
    notAfterDate: new Date(expires),
    extensions: [
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true },
      { name: 'subjectAltName', altNames: [
        { type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }, { type: 7, ip },
      ] },
    ],
  });
  const out = { ip, expires, key: pems.private, cert: pems.cert };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(out), { mode: 0o600 });
  return out;
}
