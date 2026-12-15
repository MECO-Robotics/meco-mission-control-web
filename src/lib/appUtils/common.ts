import type { BootstrapPayload } from "@/types/bootstrap";
import type { MemberRecord } from "@/types/recordsOrganization";
import { uniqueIds } from "@/lib/recordIds";

function normalizeEmail(value: string | null | undefined) {
  return value?.trim().toLowerCase() ?? "";
}

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});

const USD_CURRENCY_FORMATTER = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function toErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return "Something went wrong while checking your session.";
}

export function getDefaultSubsystemId({ subsystems }: Pick<BootstrapPayload, "subsystems">) {
  return (
    subsystems.find((subsystem) => subsystem.isCore && !subsystem.isArchived)?.id ??
    subsystems.find((subsystem) => !subsystem.isArchived)?.id ??
    subsystems.find((subsystem) => subsystem.isCore)?.id ??
    subsystems[0]?.id ??
    ""
  );
}

export function formatDate(value: string) {
  return SHORT_DATE_FORMATTER.format(new Date(`${value}T00:00:00`));
}

export function formatCurrency(value: number | undefined) {
  if (typeof value !== "number") return "Pending";
  return USD_CURRENCY_FORMATTER.format(value);
}

export function dateDiffInDays(start: string, end: string) {
  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);
  return Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
}

export function splitList(value: string) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export function joinList(values: string[]) {
  return values.join(", ");
}

export function findMemberForSessionUser(
  members: BootstrapPayload["members"],
  sessionUser: { email: string } | null | undefined,
) {
  const sessionEmail = normalizeEmail(sessionUser?.email);
  if (!sessionEmail) {
    return null;
  }

  return members.find((member) => normalizeEmail(member.email) === sessionEmail) ?? null;
}

function isLocalDevelopmentRole(role: unknown): role is "student" | "mentor" {
  return role === "student" || role === "mentor";
}

export function resolveSignedInMemberForSessionUser(
  members: BootstrapPayload["members"],
  sessionUser:
    | {
        accountId?: string;
        email: string;
        name?: string;
        picture?: string | null;
        role?: unknown;
      }
    | null
    | undefined,
): MemberRecord | null {
  const rosterMember = findMemberForSessionUser(members, sessionUser);
  if (rosterMember) {
    return rosterMember;
  }

  if (
    (sessionUser?.accountId !== "local-dev" &&
      !sessionUser?.accountId?.startsWith("local-dev-")) ||
    !isLocalDevelopmentRole(sessionUser.role)
  ) {
    return null;
  }

  const activeSeasonIds = uniqueIds(members.flatMap((member) => getMemberActiveSeasonIds(member)));

  return {
    activeSeasonIds,
    elevated: sessionUser.role === "mentor",
    email: sessionUser.email,
    id: sessionUser.accountId,
    name: sessionUser.name ?? sessionUser.email,
    photoUrl: sessionUser.picture ?? undefined,
    role: sessionUser.role,
    seasonId: activeSeasonIds[0] ?? members[0]?.seasonId ?? "",
  };
}

export function getRosterLinkedMemberId(
  members: BootstrapPayload["members"],
  member: Pick<MemberRecord, "id"> | null | undefined,
) {
  const memberId = member?.id;
  if (!memberId) {
    return null;
  }

  return members.some((candidate) => candidate.id === memberId) ? memberId : null;
}

export function getMemberActiveSeasonIds(
  member: Pick<BootstrapPayload["members"][number], "seasonId" | "activeSeasonIds">,
) {
  const seasonIds = uniqueIds([...(member.activeSeasonIds ?? []), member.seasonId]);
  return seasonIds.length > 0 ? seasonIds : [member.seasonId];
}

export function isStudentRole(role: unknown): role is "student" | "lead" {
  return role === "student" || role === "lead";
}

export function isMemberActiveInSeason(
  member: Pick<BootstrapPayload["members"][number], "seasonId" | "activeSeasonIds">,
  seasonId: string,
) {
  return getMemberActiveSeasonIds(member).includes(seasonId);
}

export function getPartDefinitionActiveSeasonIds(
  partDefinition: Pick<BootstrapPayload["partDefinitions"][number], "seasonId" | "activeSeasonIds">,
) {
  const seasonIds = uniqueIds([...(partDefinition.activeSeasonIds ?? []), partDefinition.seasonId]);
  return seasonIds.length > 0 ? seasonIds : [partDefinition.seasonId];
}

export function isPartDefinitionActiveInSeason(
  partDefinition: Pick<BootstrapPayload["partDefinitions"][number], "seasonId" | "activeSeasonIds">,
  seasonId: string,
) {
  return getPartDefinitionActiveSeasonIds(partDefinition).includes(seasonId);
}

export function normalizeIteration(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value >= 1 ? Math.trunc(value) : 1;
}

export function formatIterationVersion(value: number | null | undefined) {
  return `v${normalizeIteration(value)}`;
}

export function buildIterationOptions(
  iterations: Array<number | null | undefined>,
  selectedIteration: number | null | undefined,
) {
  const highestIteration = Math.max(
    normalizeIteration(selectedIteration),
    ...iterations.map(normalizeIteration),
  );
  const optionCount = Math.max(5, highestIteration + 1);

  return Array.from({ length: optionCount }, (_, index) => index + 1);
}
