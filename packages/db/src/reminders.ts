import { and, eq, inArray, isNull, max } from "drizzle-orm";

import type { DbOrTx } from "./client";
import { bloodPressure, bodyMetric, bodyScan } from "./schema";
import { TAPE_KINDS } from "./tape";

/** When each scheduled measurement was last taken. */
export interface LastMeasured {
  readonly scan: Date | null;
  /** A local day, `YYYY-MM-DD`: tape measurements are stored by day. */
  readonly tape: string | null;
  /** Home readings only; readings at a station or clinic are not the routine the reminder keeps. */
  readonly bp: Date | null;
}

export async function lastMeasured(db: DbOrTx): Promise<LastMeasured> {
  const [scan] = await db
    .select({ at: max(bodyScan.measuredAt) })
    .from(bodyScan)
    .where(isNull(bodyScan.deletedAt));
  const [tape] = await db
    .select({ day: max(bodyMetric.measuredOn) })
    .from(bodyMetric)
    .where(and(inArray(bodyMetric.kind, [...TAPE_KINDS]), isNull(bodyMetric.deletedAt)));
  const [bp] = await db
    .select({ at: max(bloodPressure.measuredAt) })
    .from(bloodPressure)
    .where(and(eq(bloodPressure.location, "home"), isNull(bloodPressure.deletedAt)));
  return { scan: scan?.at ?? null, tape: tape?.day ?? null, bp: bp?.at ?? null };
}
