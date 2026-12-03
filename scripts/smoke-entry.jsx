// Entry point: install browser globals first, then load the real test body.
// The dynamic import guarantees setup.js runs before any app module evaluates.
import "./smoke-setup.js";

await import("./smoke.jsx");
