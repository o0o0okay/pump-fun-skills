const http = require("http");
const srv = http.createServer((req, res) => {
  console.log("CAPTURED-REQUEST: " + req.method + " " + req.url);
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ mint: "captured", complete: false, pump_swap_pool: null, token_program: "x", bonding_curve: "y" }));
});
srv.listen(8899, "127.0.0.1", () => console.log("READY"));
setTimeout(() => process.exit(0), 25000);
