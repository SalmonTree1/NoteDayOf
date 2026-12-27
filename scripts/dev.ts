// Start API + web together and stop both on Ctrl+C so no orphaned dev servers are left behind.
const children = [
  Bun.spawn(["bun", "run", "dev:api"], { stdio: ["inherit", "inherit", "inherit"] }),
  Bun.spawn(["bun", "run", "dev:web"], { stdio: ["inherit", "inherit", "inherit"] }),
];

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      child.kill("SIGTERM");
    } catch {
      // already exited
    }
  }
  process.exit(0);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
await Promise.all(children.map((child) => child.exited));
