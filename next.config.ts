import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Silence the "multiple lockfiles" workspace root warning by explicitly
  // pinning tracing to this project directory.
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
