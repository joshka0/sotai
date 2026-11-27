import '../assistant-bedrock/isolate.mjs';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@aws-sdk/client-bedrock-runtime' || specifier.includes('/@aws-sdk/client-bedrock-runtime/')) {
      fs.appendFileSync(process.env.BEDROCK_GATE_EGRESS_RECEIPT, JSON.stringify({ kind: 'bedrock-module-load' }) + '\n');
    }

    return nextResolve(specifier, context);
  },
});
