/** The pictures of the repository library, as "<set>/<kind>/<file>"; empty in a build (vite.config.ts). */
declare module "virtual:picture-library" {
  const files: string[];
  export default files;
}
