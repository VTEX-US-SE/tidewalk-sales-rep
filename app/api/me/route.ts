import { handler, json, requireRep } from "@/lib/server/api";

export const GET = handler(async () => {
  const { rep } = await requireRep({ revalidate: true });
  return json({ rep });
});
