/** Noms des liens de parenté (packages/core/src/kinship-names.ts), dans la langue de l'interface. */
import * as core from "@stemma84/core";
import { getLocale } from "../i18n.ts";

const lang = (): core.KinshipLanguage => (getLocale() === "en" ? "en" : "fr");

export const kinshipName = (up: number, down: number, half: boolean, sex: string) => core.kinshipName(up, down, half, sex, lang());
export const article = (name: string, sex: string) => core.article(name, sex, lang());
export const ofThe = (name: string, sex: string) => core.ofThe(name, sex, lang());
export const coupleKinshipName = (up: number, down: number, half: boolean, senior: string) => core.coupleKinshipName(up, down, half, senior, lang());
export const rootKinshipName = (up: number, down: number, half: boolean, sex: string, peerSex: string | null) => core.rootKinshipName(up, down, half, sex, peerSex, lang());
export const multipleBirthName = (sexes: string[]) => core.multipleBirthName(sexes, lang());
