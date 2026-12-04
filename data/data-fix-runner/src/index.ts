#!/usr/bin/env tsx
/* eslint-disable @typescript-eslint/no-floating-promises */
import { main } from "./cli";

(async () => {
  process.exit(await main());
})();
