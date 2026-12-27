/// <reference types="vite/client" />

declare namespace JSX {
  interface IntrinsicElements { "ga-affinity-chart": React.DetailedHTMLProps<React.HTMLAttributes<import("./components/ga/AffinityChart").GaAffinityChart>, import("./components/ga/AffinityChart").GaAffinityChart> & { class?: string };
  "ga-animated-icon": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & { active?: ""; on?: "hover" };
  "ga-hive-hex": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & { hue?: number | string; symbol?: string; lift?: number | string; art?: string; fit?: string; aspect?: string; left?: string; right?: string; off?: string; shape?: string; tint?: number | string };
  }
}
