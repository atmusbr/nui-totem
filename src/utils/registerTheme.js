import fetchNui from "./fetchNui";
import useColors from "./useColors";
import { theme } from "@stores/theme";

/**
 * Busca o tema (cores) no server e aplica as variáveis CSS, derivando tons de
 * hover, detectando escala de cinza e preenchendo o estado reativo `theme`.
 *
 * @param {Record<string, { rgb?: boolean, fromTo?: boolean, hover?: boolean, grayscaleCheck?: boolean, variable?: string, default?: any }>} config
 */
export default async function registerTheme(config) {
  const { hexToRgb, rgbToHsl, hslToRgb, darkenColor } = useColors;

  // Falha no callback "Theme" (ausente/erro) não pode quebrar o tema: cai no
  // fallback de defaults abaixo.
  let response;
  try {
    response = await fetchNui("Theme", {}, "vrp");
  } catch {
    response = null;
  }

  if (!response) {
    response = {
      main: "#5865f2",
      mainText: "#ffffff",
      ...Object.fromEntries(
        Object.entries(config).map(([key, conf]) => [key, conf.default]),
      ),
    };
  }

  const baseTo = rgbToHsl(31, 6, 3);
  const baseFrom = rgbToHsl(18, 4, 2);
  const resourceName =
    typeof GetParentResourceName === "function"
      ? GetParentResourceName()
      : "nui-fallback";

  const getDeep = (obj, path) =>
    path.reduce(
      (acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined),
      obj,
    );

  for (const key in config) {
    const conf = config[key];
    if (!conf) continue;

    const parts = key.split("-");
    let value = getDeep(response, parts);

    if (conf.rgb && parts[0] && response.scripts?.[resourceName]?.[parts[0]]) {
      const scriptValue = getDeep(response.scripts[resourceName], parts);
      if (typeof scriptValue === "string") value = scriptValue;
    }

    if (value == null || value === "") value = conf.default;
    if (conf.variable) theme.value[conf.variable] = value;
    if (typeof value !== "string") continue;

    const rgb = hexToRgb(value);
    if (!rgb) continue;
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);

    if (conf.rgb) {
      document.documentElement.style.setProperty(
        `--${key}`,
        `${rgb.r} ${rgb.g} ${rgb.b}`,
      );
    }
    if (conf.fromTo) {
      const from = hslToRgb(
        hsl.h,
        hsl.s === 0 ? hsl.s : baseFrom.s,
        baseFrom.l,
      );
      const to = hslToRgb(hsl.h, hsl.s === 0 ? hsl.s : baseTo.s, baseTo.l);
      document.documentElement.style.setProperty(
        "--from",
        `${from.r} ${from.g} ${from.b}`,
      );
      document.documentElement.style.setProperty(
        "--to",
        `${to.r} ${to.g} ${to.b}`,
      );
    }
    if (conf.grayscaleCheck && hsl.s === 0) theme.value.grayscale = true;
    if (conf.hover) {
      const darkened = darkenColor(rgb.r, rgb.g, rgb.b, 20);
      if (darkened) {
        document.documentElement.style.setProperty(
          `--${key}Hover`,
          `${darkened.r} ${darkened.g} ${darkened.b}`,
        );
      }
    }
  }
}
