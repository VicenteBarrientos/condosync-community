import * as dotenv from "dotenv";
import { defineConfig } from "prisma/config";

dotenv.config();
dotenv.config({ path: ".env.local", override: true });

function urlDirectaParaMigraciones() {
  const url = process.env["DIRECT_URL"] ?? process.env["DATABASE_URL"];

  // Prisma Client usa el pooler de Neon en runtime, pero Prisma Migrate necesita
  // una conexión directa para que los advisory locks pertenezcan a su sesión real.
  return url?.replace("-pooler.", ".");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: urlDirectaParaMigraciones(),
  },
});
