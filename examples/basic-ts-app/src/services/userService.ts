import { logInfo } from "../utils/logger.js";

export interface User {
  id: string;
  name: string;
}

export function getUser(id: string): User {
  logInfo(`Fetching user ${id}`);
  return { id, name: "Ada Lovelace" };
}
