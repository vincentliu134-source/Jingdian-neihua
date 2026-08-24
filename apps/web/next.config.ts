import type { NextConfig } from "next";

const isStaticExport = process.env.STATIC_EXPORT === "true";
const repositoryName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "";
const isGithubUserSite = repositoryName.endsWith(".github.io");
const githubBasePath =
  process.env.GITHUB_PAGES === "true" && repositoryName && !isGithubUserSite ? `/${repositoryName}` : "";
const allowedDevOrigins = process.env.NEXT_ALLOWED_DEV_ORIGINS?.split(",").filter(Boolean);

const nextConfig: NextConfig = {
  ...(allowedDevOrigins?.length ? { allowedDevOrigins } : {}),
  env: {
    NEXT_PUBLIC_BASE_PATH: githubBasePath
  },
  ...(isStaticExport
    ? {
        assetPrefix: githubBasePath || undefined,
        basePath: githubBasePath || undefined,
        images: { unoptimized: true },
        output: "export" as const,
        trailingSlash: true
      }
    : {}),
  transpilePackages: ["@jingdian/training", "@jingdian/types"],
  typedRoutes: true
};

export default nextConfig;
