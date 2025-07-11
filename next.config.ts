import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
    // This is required to support PostHog trailing slash API requests
    skipTrailingSlashRedirect: true,
    trailingSlash: true, // Add this line
};

export default nextConfig;
