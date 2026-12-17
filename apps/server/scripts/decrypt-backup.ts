/**
 * Decrypts a password-protected backup archive (".tar.chiffre") into a plain
 * TAR file, readable with 7-Zip or tar. The password is asked for, not given
 * on the command line (it would stay in the shell history).
 *
 *   npm run decrypt-backup -w @stemma84/server -- <archive.tar.chiffre> [output.tar]
 */
import { createInterface } from "node:readline/promises";
import { decryptFile } from "../src/backup/archive.ts";

const [input, output] = process.argv.slice(2);
if (!input) {
  console.error("Usage: npm run decrypt-backup -w @stemma84/server -- <archive.tar.chiffre> [output.tar]");
  process.exit(1);
}
const target = output ?? input.replace(/\.chiffre$/, "").replace(/(\.tar)?$/, ".tar");
const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = await rl.question("Mot de passe de la sauvegarde : ");
rl.close();
await decryptFile(input, target, password);
console.log(`Archive déchiffrée : ${target}`);
