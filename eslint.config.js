import js from "@eslint/js";
import pluginVue from "eslint-plugin-vue";
import configPrettier from "eslint-config-prettier";
import globals from "globals";

// Flat config (ESLint 9+). Foco em correção (não formatação — isso é do
// Prettier, e `eslint-config-prettier` desliga as regras conflitantes).
export default [
  { ignores: ["dist/**", "node_modules/**", "public/**"] },
  js.configs.recommended,
  ...pluginVue.configs["flat/essential"],
  configPrettier,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        // Injetado pelo CEF do FiveM.
        GetParentResourceName: "readonly",
      },
    },
    rules: {
      // Resources costumam ter componentes de palavra única (Home, Item…).
      "vue/multi-word-component-names": "off",
      "no-unused-vars": "warn",
      // Pedante: acusa `let r = 0` reatribuído em todos os branches (init
      // defensivo, não bug). Padrão usado no useColors/Select.
      "no-useless-assignment": "off",
    },
  },
];
