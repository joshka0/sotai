/**
 * Round FORMS — server/forms/service.ts + the paired-creation/write path in
 * server/storage.ts. Real fs + real PG (server/db/testSchema.ts), same
 * conventions as server/tables/service.test.ts and server/officePages.test.ts.
 */
import { afterAll, beforeAll } from "vitest";
import { setUpTestSchema } from "../../db/testSchema.js";

  export let teardownSchema: () => Promise<void>;


export function fixture1():void {

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
  });

  afterAll(async () => {
    await teardownSchema();
  });
}
