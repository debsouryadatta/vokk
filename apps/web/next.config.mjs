/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@vokk/shared", "remotion", "@remotion/player"],
  serverExternalPackages: ["better-sqlite3"],
  typedRoutes: true
};

export default nextConfig;
