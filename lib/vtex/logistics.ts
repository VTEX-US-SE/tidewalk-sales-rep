import "server-only";

import type { WarehouseNames } from "../domain/simulation";
import { cached } from "../server/cache";
import { vtexGet } from "./http";

// Logistics API: GET /api/logistics/pvt/configuration/warehouses (app key).
// Used only to name the warehouse the simulation picked ("New York DC (East)").
export function warehouseNames(): Promise<WarehouseNames> {
  return cached("warehouses", 600_000, async () => {
    const list = await vtexGet<{ id: string; name: string }[]>("/api/logistics/pvt/configuration/warehouses", { kind: "appKey" });
    return Object.fromEntries((list ?? []).map((w) => [w.id, w.name]));
  });
}
