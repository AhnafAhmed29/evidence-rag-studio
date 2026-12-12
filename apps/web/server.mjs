// Capture the actual TCP peer before Next.js turns the request into a Web Request.
// Never accept a browser-supplied client-address or proxy-authentication header.
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import next from "next";
import { configureProxyEnvironment } from "./lib/proxy-env.mjs";

const env = fileURLToPath(new URL("../../.env", import.meta.url));
configureProxyEnvironment(env);
const { values } = parseArgs({
  options: {
    dev: { type: "boolean", default: false },
    hostname: { type: "string", default: "127.0.0.1" },
    port: { type: "string", default: process.env.PORT ?? "3000" },
  },
});
const hostname = values.hostname;
const port = Number(values.port);
const app = next({ dev: values.dev, hostname, port });
await app.prepare();
const handle = app.getRequestHandler();
const server = createServer((request, response) => {
  const peer = request.socket.remoteAddress ?? "";
  // IPv4-mapped IPv6 sockets are normalized for stable limiter keys.
  request.headers["x-ers-client-ip"] = peer.replace(/^::ffff:/, "");
  delete request.headers["x-ers-proxy-secret"];
  delete request.headers["x-forwarded-for"];
  void handle(request, response);
});
server.on("upgrade", app.getUpgradeHandler());
server.listen(port, hostname, () => {
  console.log(`Evidence RAG Studio: http://${hostname}:${port}`);
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => void app.close().finally(() => process.exit(0)));
  });
}
