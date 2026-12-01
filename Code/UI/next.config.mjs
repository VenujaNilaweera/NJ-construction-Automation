/** @type {import('next').NextConfig} */
// Static export: Electron loads the generated /out folder, no Next.js server in production.
const nextConfig = { output: 'export', trailingSlash: true, images: { unoptimized: true } };
export default nextConfig;
