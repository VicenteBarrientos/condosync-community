"use client";

import { useEffect, useRef } from "react";

/** Envía automáticamente el formulario POST (token_ws) que Webpay Plus exige para redirigir. */
export function AutoSubmitWebpay({ url, token }: { url: string; token: string }) {
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    formRef.current?.submit();
  }, []);

  return (
    <form ref={formRef} method="POST" action={url} className="hidden">
      <input type="hidden" name="token_ws" value={token} />
    </form>
  );
}
