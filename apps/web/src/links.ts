/** Adresses publiques du projet (À propos, aide). Les mêmes sont dans desktop/main.cjs et desktop/installer.nsh. */
import { getLocale } from "./i18n.ts";

const REPO = "https://github.com/brice30/stemma84";
const english = () => getLocale() === "en";
export const SOURCE_URL = REPO;
export const ISSUES_URL = `${REPO}/issues`;
export const wikiUrl = () => (english() ? `${REPO}/wiki/English` : `${REPO}/wiki`);
/** La page de don. La même adresse est dans README.md et README.en.md, où mènent l'application Windows et son installateur. */
export const DONATE_URL = "https://ko-fi.com/brice_stemma84";

/** Dans l'application Windows : sa fenêtre reconnaît cette adresse et cherche une mise à jour (desktop/main.cjs). */
export const DESKTOP_APP = /\bElectron\//.test(navigator.userAgent);
export const UPDATE_LINK = "stemma84:mise-a-jour";
