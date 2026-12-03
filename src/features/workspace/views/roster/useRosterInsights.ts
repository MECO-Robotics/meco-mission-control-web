import { useEffect, useMemo, useState } from "react";

import { fetchRosterInsights } from "@/lib/auth/records/roster";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { RosterInsightsResponse } from "@/types/rosterInsights";

import { buildRosterInsightsFromBootstrap } from "@/lib/rosterInsights/model";
import {
  areRosterInsightsRowsInScope,
} from "./rosterInsightsScope";

export function useRosterInsights({
  bootstrap,
  projectId,
  seasonId,
}: {
  bootstrap: BootstrapPayload;
  projectId: string | null;
  seasonId: string | null;
}) {
  const fallbackInsights = useMemo(
    () => buildRosterInsightsFromBootstrap(bootstrap, { projectId, seasonId }),
    [bootstrap, projectId, seasonId],
  );
  const [remoteInsights, setRemoteInsights] = useState<RosterInsightsResponse | null>(null);

  useEffect(() => {
    let disposed = false;

    setRemoteInsights(null);

    fetchRosterInsights({ projectId, seasonId })
      .then((response) => {
        if (!disposed) {
          if (
            (projectId || seasonId) &&
            !areRosterInsightsRowsInScope(response, new Set(fallbackInsights.members.map(member => member.memberId)))
          ) {
            setRemoteInsights(null);
            return;
          }
          setRemoteInsights(response);
        }
      })
      .catch(() => {
        if (!disposed) {
          setRemoteInsights(null);
        }
      });

    return () => {
      disposed = true;
    };
  }, [fallbackInsights, projectId, seasonId]);

  return {
    insights: remoteInsights ?? fallbackInsights,
  };
}
