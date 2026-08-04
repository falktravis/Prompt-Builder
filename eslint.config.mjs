import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // no-explicit-any, no-unused-vars and exhaustive-deps used to be turned off
    // wholesale here — the three rules that would have caught several of the bugs
    // fixed in the P0/P1 blocks. Anything genuinely intentional now needs a
    // targeted eslint-disable-next-line with a reason, so it shows up in review.
    rules: {
      "@typescript-eslint/no-empty-object-types": "off",
      // Underscore-prefixed names are the conventional "deliberately unused" marker
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    ignores: [".next/**", "node_modules/**", "data/**"],
  },
];

export default eslintConfig;
