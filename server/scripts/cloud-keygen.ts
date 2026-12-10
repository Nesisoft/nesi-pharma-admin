/**
 * Make the key pair for commands to the cloud (src/utils/cloudCommands.ts;
 * phase 5 step 2). It is not the licence key: keep the two apart.
 *
 *   npm run cloud:keygen -- <private-key-file>
 *
 * Writes the private key (PKCS#8 PEM) to <private-key-file>, which must not
 * exist yet and must be outside both repositories, and prints:
 * - the value for the cloud's ADMIN_COMMAND_PUBLIC_KEYS (its public key);
 * - what to set here: CLOUD_COMMAND_KEY (the private key file's contents)
 *   and CLOUD_URL.
 *
 * Anyone who has the private key can send the cloud commands as this
 * platform: keep the file safe. To move to a new key, add its public key to
 * the cloud's list first, then switch this server to it, then remove the old
 * one there.
 */
import fs from 'fs';
import path from 'path';
import { generateKeyPairSync } from 'crypto';
import { keyId, publicKeyText } from '../src/utils/licenceToken';

const target = process.argv[2];
if (!target) {
  console.error('Usage: npm run cloud:keygen -- <private-key-file>');
  process.exit(1);
}
const file = path.resolve(target);
const repos = path.resolve(__dirname, '..', '..', '..');
if (file.startsWith(path.join(repos, 'nesi-pharma-admin') + path.sep) || file.startsWith(path.join(repos, 'nesi-pharma') + path.sep)) {
  console.error('Put the private key outside both repositories.');
  process.exit(1);
}
if (fs.existsSync(file)) {
  console.error(`${file} already exists: it may be the key the cloud trusts now. Choose another file.`);
  process.exit(1);
}

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, pem, { mode: 0o600, flag: 'wx' });

console.log(`Private key ${keyId(publicKey)} written to ${file}`);
console.log('');
console.log("The cloud: add this to ADMIN_COMMAND_PUBLIC_KEYS (commas between keys):");
console.log(`  ${publicKeyText(publicKey)}`);
console.log('');
console.log('This server (Render): set CLOUD_COMMAND_KEY to the contents of the private key file');
console.log("(paste it as it is, or on one line with \\n between the lines), and CLOUD_URL to the cloud's address.");
