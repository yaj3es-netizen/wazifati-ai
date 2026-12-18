import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  ...next,
  ...ts,
  {
    ignores: [".next/**", "node_modules/**", "test-results/**", "playwright-report/**", "next-env.d.ts"],
  },
  {
    rules: {
      // RTL: forbid physical-direction Tailwind utilities; use logical ones (ms-/me-/ps-/pe-/start-/end-).
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/(^|\\s)-?(ml|mr|pl|pr|left|right|rounded-l|rounded-r|border-l|border-r|text-left|text-right)-/]",
          message: "Use CSS logical utilities (ms-, me-, ps-, pe-, start-, end-, text-start, text-end) for RTL.",
        },
      ],
    },
  },
];

export default config;
