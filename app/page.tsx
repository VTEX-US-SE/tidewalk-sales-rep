import { redirect } from "next/navigation";
import { Suspense } from "react";

import { getMe } from "@/components/shell/server";

async function Gate(): Promise<null> {
  const me = await getMe();
  redirect(me.status === "ok" ? "/customers" : "/login");
}

/** Signed in → /customers, otherwise → /login. */
export default function Home() {
  return (
    <Suspense fallback={null}>
      <Gate />
    </Suspense>
  );
}
