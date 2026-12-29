/** @type {import('next').NextConfig} */
const nextConfig = {
  // @parallax/shared ships TypeScript source, so Next must compile it.
  transpilePackages: ["@parallax/shared"],
  webpack(config) {
    // The shared package uses NodeNext-style `./x.js` imports that point at `./x.ts`.
    config.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return config;
  },
};

export default nextConfig;
