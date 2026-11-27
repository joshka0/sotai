import { afterAll, beforeAll } from "vitest";
import { setUpTestSchema } from "../db/testSchema.js";

  export let teardownSchema: () => Promise<void>;


export function fixture6():void {

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
  });

  afterAll(async () => {
    await teardownSchema();
  });
}
