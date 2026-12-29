import { connect } from "node:net";
import { resetPassword } from "../src/auth/accounts.ts";
import { getDatabase, usesLocalDatabase } from "../src/db/client.ts";

/*
 * For whoever runs the app: gives an account a new random password, since there are no reset emails.
 * Usage: pnpm run reset-password you@example.com
 */

const APP_PORT = 3000;

const isAppRunning = () =>
  new Promise<boolean>((resolve) => {
    const socket = connect(APP_PORT, "localhost");
    socket.once("connect", () => (socket.destroy(), resolve(true)));
    socket.once("error", () => resolve(false));
  });

const [email] = process.argv.slice(2);
if (!email) {
  console.error("Usage: pnpm run reset-password you@example.com");
  process.exit(1);
}
// The local database can be damaged if two programs open it at once.
if (usesLocalDatabase() && (await isAppRunning())) {
  console.error(`Stop the app first. Something is running on port ${APP_PORT}.`);
  process.exit(1);
}

const password = await resetPassword(await getDatabase(), email);
if (!password) {
  console.error("There is no account with that email.");
  process.exit(1);
}
console.log(`New password: ${password}\nLog in with it, then change it on the Account page.`);
process.exit();
