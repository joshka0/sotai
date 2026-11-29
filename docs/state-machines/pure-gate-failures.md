# State-machine pure capability gate

Status: implementation exists. Independent challenge tests remain open.

- Permit deterministic arrays, iteration, comparison, and immutable records.
- Reject clock access, timers, randomness, environment, logging, and network APIs.
- Reject Node and browser modules, including unused imports.
- Reject dynamic imports and imports of ungated repository files.
- Reject ambient host declarations introduced outside the allowed environment.
- Keep the application build separate from the restricted compilation.
- Run the restricted compilation in the main typecheck command.

The gate uses a restricted compiler environment. It does not use source text matching.
The author has not written the independent tests for this gate.
