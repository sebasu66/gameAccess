/** Los iconos que se pueden poner en un marco (Seba, 2026-12-05): una lista corta, de la misma familia que los de la interfaz. */
import { Crown, Flame, Gamepad2, Ghost, Heart, Rocket, Shield, Skull, Star, Sword, Trophy, Zap, type LucideIcon } from "lucide-react";

export const ADORN_ICONS: Readonly<Record<string, LucideIcon>> = {
  star: Star, heart: Heart, gamepad: Gamepad2, trophy: Trophy, flame: Flame, zap: Zap, crown: Crown,
  skull: Skull, ghost: Ghost, sword: Sword, shield: Shield, rocket: Rocket,
};
export const ADORN_ICON_NAMES = Object.keys(ADORN_ICONS);
