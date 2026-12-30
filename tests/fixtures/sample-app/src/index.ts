import { helper } from "@shared/helper";
import defaultUtil, * as utils from "./utils";
import "./side-effect.js";
import chalk from "chalk";

export async function main(): Promise<void> {
  const barrel = await import("./barrel.js");
  console.log(chalk.green(helper()), defaultUtil(), utils, barrel);
}
