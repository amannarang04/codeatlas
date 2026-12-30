import { getUser } from "./services/userService.js";
import { logInfo } from "./utils/logger.js";

logInfo(`Loaded user: ${getUser("42").name}`);
