import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BrandBackground } from "@/components/brand-background";

export default function NotFound() {
  return (
    <BrandBackground>
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md text-center">
          <p className="text-5xl font-bold text-gray-200">404</p>
          <h1 className="mt-2 text-xl font-bold text-gray-900">No encontramos esta página</h1>
          <p className="mt-2 text-sm text-gray-500">
            Puede que el enlace esté roto o que el contenido ya no exista.
          </p>
          <Link href="/edificios" className={cn(buttonVariants(), "mt-6")}>
            Volver al dashboard
          </Link>
        </div>
      </div>
    </BrandBackground>
  );
}
