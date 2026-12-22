import { connection } from "next/server";

/** Serialize one request-time clock snapshot for server/client timer parity. */
export async function readServerClock(): Promise<number> {
  await connection();
  return Date.now();
}
