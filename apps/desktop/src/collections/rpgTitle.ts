import rpgTitle from "../assets/arco/titulo-rpg.webp";

/** Las colecciones que se llaman «RPG» (o «RPG · …») llevan el logo dorado en vez del nombre escrito. */
const RPG_NAME = /^rpg(\s*·.*)?$/i;
export const titleLogo = (name: string) => (RPG_NAME.test(name.trim()) ? rpgTitle : undefined);
