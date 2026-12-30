import path from "node:path";
const math = require("./math.cjs");

export function helper(): string {
  return path.join("a", String(math.add(1, 2)));
}
