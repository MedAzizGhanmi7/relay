import { ACTIVITY_ACTIONS } from "@/lib/activity";

export type ActivityIconKey =
  | "workspace"
  | "invite"
  | "join"
  | "handoffCreated"
  | "handoffCompleted"
  | "itemCreated"
  | "acknowledged"
  | "resolved"
  | "reopened"
  | "carried"
  | "unknown";

export type ActivityTone = "neutral" | "positive" | "signal" | "muted";

export type ActivityPart =
  | { type: "text"; value: string }
  | { type: "entity"; value: string }
  | { type: "link"; value: string; href: string };

export type ActivityHandoffRef = {
  id: string;
  sequence: number;
  title: string;
};

export type ActivityDescriptor = {
  parts: ActivityPart[];
  icon: ActivityIconKey;
  tone: ActivityTone;
};

export type ActivityDescriptionInput = {
  action: string;
  actorName: string | null;
  metadata: Record<string, unknown>;
  handoffId: string | null;
};

export type ActivityDescribeContext = {
  slug: string;
  handoffs: Record<string, ActivityHandoffRef>;
};

const PRIORITIES = new Set(["low", "medium", "high", "urgent"]);
const ROLES = new Set(["owner", "member"]);

function text(value: string): ActivityPart {
  return { type: "text", value };
}

function entity(value: string): ActivityPart {
  return { type: "entity", value };
}

function link(value: string, href: string): ActivityPart {
  return { type: "link", value, href };
}

function readString(
  metadata: Record<string, unknown>,
  key: string,
): string | null {
  const value = metadata[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function readNumber(
  metadata: Record<string, unknown>,
  key: string,
): number | null {
  const value = metadata[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readRole(metadata: Record<string, unknown>): string | null {
  const role = readString(metadata, "role");
  return role && ROLES.has(role) ? role : null;
}

function plural(count: number, singular: string): string {
  return count === 1 ? singular : `${singular}s`;
}

export function describeActivity(
  input: ActivityDescriptionInput,
  context: ActivityDescribeContext,
): ActivityDescriptor {
  const actor = input.actorName?.trim() || "A former teammate";
  const base = `/app/${context.slug}`;
  const metadata = input.metadata ?? {};

  const resolveRef = (id: string | null): ActivityHandoffRef | null =>
    id ? (context.handoffs[id] ?? null) : null;

  const labelFor = (
    ref: ActivityHandoffRef | null,
    fallbackSequence: number | null = null,
    fallbackTitle: string | null = null,
  ): string => {
    const sequence = ref?.sequence ?? fallbackSequence;
    const title = ref?.title ?? fallbackTitle;
    if (sequence !== null && title) return `Handoff #${sequence} “${title}”`;
    if (sequence !== null) return `Handoff #${sequence}`;
    if (title) return `the handoff “${title}”`;
    return "a handoff";
  };

  const handoffPart = (
    ref: ActivityHandoffRef | null,
    fallbackSequence: number | null = null,
    fallbackTitle: string | null = null,
  ): ActivityPart => {
    const label = labelFor(ref, fallbackSequence, fallbackTitle);
    if (ref) {
      return link(label, `${base}/handoffs/${ref.id}`);
    }
    return text(label);
  };

  const parts: ActivityPart[] = [entity(actor)];

  switch (input.action) {
    case ACTIVITY_ACTIONS.workspaceCreated: {
      const workspaceName = readString(metadata, "workspaceName");
      parts.push(text(" created the workspace"));
      if (workspaceName) {
        parts.push(text(" "), entity(workspaceName));
      }
      parts.push(text("."));
      return { parts, icon: "workspace", tone: "neutral" };
    }

    case ACTIVITY_ACTIONS.workspaceRenamed: {
      const previousName = readString(metadata, "previousName");
      const nextName = readString(metadata, "name");
      parts.push(text(" renamed the workspace"));
      if (previousName && nextName) {
        parts.push(
          text(" from "),
          entity(`“${previousName}”`),
          text(" to "),
          entity(`“${nextName}”`),
        );
      } else if (nextName) {
        parts.push(text(" to "), entity(`“${nextName}”`));
      }
      parts.push(text("."));
      return { parts, icon: "workspace", tone: "neutral" };
    }

    case ACTIVITY_ACTIONS.memberInvited: {
      const role = readRole(metadata);
      parts.push(
        text(
          role
            ? ` invited a new ${role} to the `
            : " invited a new teammate to the ",
        ),
        link("team", `${base}/team`),
        text("."),
      );
      return { parts, icon: "invite", tone: "neutral" };
    }

    case ACTIVITY_ACTIONS.memberRoleChanged: {
      const targetName = readString(metadata, "targetName");
      const role = readRole(metadata);
      parts.push(
        text(" changed "),
        entity(targetName ?? "a teammate"),
        text(role ? `'s role to ${role}.` : "'s role."),
      );
      return { parts, icon: "join", tone: "neutral" };
    }

    case ACTIVITY_ACTIONS.memberRemoved: {
      const targetName = readString(metadata, "targetName");
      parts.push(
        text(" removed "),
        entity(targetName ?? "a teammate"),
        text(" from the "),
        link("team", `${base}/team`),
        text("."),
      );
      return { parts, icon: "join", tone: "muted" };
    }

    case ACTIVITY_ACTIONS.inviteRotated: {
      parts.push(
        text(" replaced a pending invite link for the "),
        link("team", `${base}/team`),
        text(" with a fresh one."),
      );
      return { parts, icon: "invite", tone: "neutral" };
    }

    case ACTIVITY_ACTIONS.inviteRevoked: {
      parts.push(
        text(" revoked a pending invite link for the "),
        link("team", `${base}/team`),
        text("."),
      );
      return { parts, icon: "invite", tone: "muted" };
    }

    case ACTIVITY_ACTIONS.memberJoined: {
      const role = readRole(metadata);
      const rolePhrase =
        role === "owner" ? " as an owner" : role === "member" ? " as a member" : "";
      parts.push(
        text(" joined the "),
        link("team", `${base}/team`),
        text(`${rolePhrase}.`),
      );
      return { parts, icon: "join", tone: "positive" };
    }

    case ACTIVITY_ACTIONS.handoffCreated: {
      const metaHandoffId = readString(metadata, "handoffId");
      const ref =
        resolveRef(input.handoffId) ?? resolveRef(metaHandoffId);
      const itemCount = readNumber(metadata, "itemCount") ?? 0;
      const carriedCount = readNumber(metadata, "carriedItemCount") ?? 0;
      parts.push(
        text(" created "),
        handoffPart(
          ref,
          readNumber(metadata, "sequence"),
          readString(metadata, "title"),
        ),
        text(` with ${itemCount} ${plural(itemCount, "item")}`),
      );
      if (carriedCount > 0) {
        parts.push(
          text(
            `, carrying forward ${carriedCount} unresolved ${plural(carriedCount, "item")}`,
          ),
        );
      }
      parts.push(text("."));
      return { parts, icon: "handoffCreated", tone: "signal" };
    }

    case ACTIVITY_ACTIONS.handoffCompleted: {
      const oldRef = resolveRef(input.handoffId);
      const newRef = resolveRef(
        readString(metadata, "supersededByHandoffId"),
      );
      const carriedCount = readNumber(metadata, "carriedItemCount") ?? 0;
      parts.push(text(" completed "), handoffPart(oldRef));
      if (newRef) {
        if (carriedCount > 0) {
          parts.push(
            text(
              ` and carried forward ${carriedCount} unresolved ${plural(carriedCount, "item")} into `,
            ),
            handoffPart(newRef),
          );
        } else {
          parts.push(text(" and handed the shift over to "), handoffPart(newRef));
        }
      } else if (carriedCount > 0) {
        parts.push(
          text(
            ` and carried forward ${carriedCount} unresolved ${plural(carriedCount, "item")}`,
          ),
        );
      }
      parts.push(text("."));
      return { parts, icon: "handoffCompleted", tone: "neutral" };
    }

    case ACTIVITY_ACTIONS.itemCreated: {
      const title = readString(metadata, "title");
      const ref =
        resolveRef(input.handoffId) ??
        resolveRef(readString(metadata, "handoffId"));
      const priority = readString(metadata, "priority");
      parts.push(
        text(" added "),
        entity(title ? `“${title}”` : "an item"),
        text(" to "),
        handoffPart(
          ref,
          readNumber(metadata, "handoffSequence"),
          null,
        ),
      );
      if (priority && PRIORITIES.has(priority)) {
        parts.push(text(` with ${priority} priority`));
      }
      parts.push(text("."));
      return { parts, icon: "itemCreated", tone: "signal" };
    }

    case ACTIVITY_ACTIONS.itemAcknowledged:
    case ACTIVITY_ACTIONS.itemResolved:
    case ACTIVITY_ACTIONS.itemReopened: {
      const verb =
        input.action === ACTIVITY_ACTIONS.itemAcknowledged
          ? "acknowledged"
          : input.action === ACTIVITY_ACTIONS.itemResolved
            ? "resolved"
            : "reopened";
      const title = readString(metadata, "title");
      const ref =
        resolveRef(input.handoffId) ??
        resolveRef(readString(metadata, "handoffId"));
      parts.push(
        text(` ${verb} `),
        entity(title ? `“${title}”` : "an item"),
      );
      if (ref || readNumber(metadata, "handoffSequence") !== null) {
        parts.push(
          text(" in "),
          handoffPart(ref, readNumber(metadata, "handoffSequence"), null),
        );
      }
      parts.push(text("."));
      return {
        parts,
        icon: verb,
        tone: verb === "reopened" ? "signal" : "positive",
      };
    }

    case ACTIVITY_ACTIONS.itemCarriedForward: {
      const title = readString(metadata, "title");
      const fromRef = resolveRef(readString(metadata, "fromHandoffId"));
      const toRef =
        resolveRef(readString(metadata, "toHandoffId")) ??
        resolveRef(input.handoffId);
      parts.push(
        text(" carried "),
        entity(title ? `“${title}”` : "an item"),
        text(" forward"),
      );
      if (fromRef) {
        parts.push(text(" from "), handoffPart(fromRef));
      }
      if (toRef) {
        parts.push(text(" into "), handoffPart(toRef));
      }
      parts.push(text("."));
      return { parts, icon: "carried", tone: "signal" };
    }

    default: {
      parts.push(text(" updated the workspace."));
      return { parts, icon: "unknown", tone: "muted" };
    }
  }
}

/** Flatten a descriptor to plain text (used by summaries and tests). */
export function activityPartsToText(parts: ActivityPart[]): string {
  return parts.map((part) => part.value).join("");
}
