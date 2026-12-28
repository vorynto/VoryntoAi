import js from "@eslint/js";
import ts from "typescript-eslint";
export default ts.config(js.configs.recommended, ts.configs.recommended, { languageOptions: { globals: { process: "readonly", fetch: "readonly", Buffer: "readonly", URL: "readonly", console: "readonly", setTimeout: "readonly", clearTimeout: "readonly", AbortSignal: "readonly", AbortController: "readonly", Response: "readonly", Request: "readonly" } } });
