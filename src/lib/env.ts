export type ServerEnvName =
  | "DATABASE_URL"
  | "ADMIN_PASSWORD"
  | "ADMIN_SESSION_SECRET"
  | "SITE_URL"
  | "ORDER_EMAIL"
  | "FROM_EMAIL"
  | "RESEND_API_KEY";

const viteEnvironment = import.meta.env ?? {};

const buildEnvironment: Record<ServerEnvName, string | undefined> = {
  DATABASE_URL: viteEnvironment.DATABASE_URL,
  ADMIN_PASSWORD: viteEnvironment.ADMIN_PASSWORD,
  ADMIN_SESSION_SECRET: viteEnvironment.ADMIN_SESSION_SECRET,
  SITE_URL: viteEnvironment.SITE_URL,
  ORDER_EMAIL: viteEnvironment.ORDER_EMAIL,
  FROM_EMAIL: viteEnvironment.FROM_EMAIL,
  RESEND_API_KEY: viteEnvironment.RESEND_API_KEY,
};

export function getServerEnv(name: ServerEnvName): string | undefined {
  return process.env[name] || buildEnvironment[name];
}
