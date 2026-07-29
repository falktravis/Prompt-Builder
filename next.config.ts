import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
    // Emit .next/standalone so the Docker runtime stage can run `node server.js`
    // without carrying the full node_modules tree
    output: 'standalone',
    // better-sqlite3 is a native addon; keep it external so it is required at
    // runtime from node_modules rather than bundled
    serverExternalPackages: ['better-sqlite3'],
    sassOptions: {
        includePaths: [path.join(__dirname, 'src/styles')], // Corrected to 'src/styles'
        prependData: `
        @use "variables/colors" as colors; // Corrected path
        @use "variables/mixins" as mixins; // Corrected path
        @use "variables/typography" as typography; // Corrected path
        @use "global/reset"; // Corrected path
        @use "global/base"; // Corrected path
        `
    },
    // This is required to support PostHog trailing slash API requests
    skipTrailingSlashRedirect: true,
    trailingSlash: true, // Add this line
    devIndicators: false
};

export default nextConfig;
