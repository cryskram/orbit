export interface Env {
  BUCKET: R2Bucket;
  ASSETS: Fetcher;
  ACCESS_AUD: string;
  ACCESS_TEAM_DOMAIN: string;
  SHARE_SECRET: string;
  DEV_AUTH_BYPASS?: string;
}
