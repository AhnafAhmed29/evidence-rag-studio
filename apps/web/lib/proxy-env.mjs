import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// The local launcher accepts two proxy settings. Backend dotenv values are not
// exported to the Node environment, and explicitly supplied values take priority.
export function configureProxyEnvironment(filename, environment = process.env) {
  let values;
  try {
    values = parseEnv(readFileSync(filename, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }
  for (const name of ["BACKEND_INTERNAL_URL", "ERS_PROXY_SECRET"]) {
    if (environment[name] === undefined && values[name] !== undefined) {
      environment[name] = values[name];
    }
  }
}
