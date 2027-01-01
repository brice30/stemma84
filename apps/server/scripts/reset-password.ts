/**
 * Resets the password of an account, from the server itself (for the owner
 * who lost it: there is no e-mail reset). Prints a temporary password that
 * must be changed at the next sign-in, and signs the account out everywhere.
 *
 *   npm run reset-password -w @stemma84/server -- <sign-in name> [--disable-2fa] [--cut-access]
 *
 * --cut-access : retire aussi les accès de l'IA et les portables reliés (dans cet arbre).
 * In Docker, in the container: su-exec node npm run reset-password -w @stemma84/server -- <name>
 * The server can keep running.
 */
import path from "node:path";
import { loadConfig } from "../src/config.ts";
import { openDatabase } from "../src/db/database.ts";
import { cutOtherAccess, deleteAllSessions, disableTotp, findUserByName, setPassword } from "../src/auth/accounts.ts";
import { audit } from "../src/auth/audit.ts";
import { randomToken } from "../src/security/crypto.ts";

const username = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!username) {
  console.error("Usage: npm run reset-password -w @stemma84/server -- <sign-in name> [--disable-2fa] [--cut-access]");
  process.exit(1);
}
const config = loadConfig();
const db = openDatabase(path.join(config.dataDir, "stemma84.db"));
const user = findUserByName(db, username);
if (!user) {
  console.error(`No account named "${username}".`);
  process.exit(1);
}
const temporary = randomToken(12);
await setPassword(db, user.id, temporary, true);
deleteAllSessions(db, user.id);
if (process.argv.includes("--disable-2fa")) disableTotp(db, user.id);
const cut = process.argv.includes("--cut-access") ? cutOtherAccess(db, user.id) : null;
audit(db, { action: "password_reset_from_server", userId: user.id, username: user.username, detail: { disable2fa: process.argv.includes("--disable-2fa"), ...(cut !== null && { cut }) } });
db.close();
console.log(`Temporary password for ${user.username}: ${temporary}`);
console.log("It must be changed at the next sign-in.");
console.log(cut === null ? "AI access and linked laptops still work: add --cut-access to remove them too." : `AI access and linked laptops removed: ${cut}.`);
