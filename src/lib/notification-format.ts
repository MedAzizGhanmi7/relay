import type { ActivityPart, ActivityTone } from "@/lib/activity-format";

export type NotificationIconKey =
  | "acknowledged"
  | "resolved"
  | "reopened"
  | "carried"
  | "unknown";

export type NotificationDescriptionInput = {
  type: string;
  actorName: string | null;
  itemTitle: string | null;
  handoffId: string | null;
  handoffSequence: number | null;
  handoffTitle: string | null;
};

export type NotificationDescriptor = {
  parts: ActivityPart[];
  icon: NotificationIconKey;
  tone: ActivityTone;
};

/**
 * Turn a notification row into a readable sentence with links. Metadata is
 * never rendered raw: missing titles, actors, or handoffs fall back to plain
 * language.
 */
export function describeNotification(
  input: NotificationDescriptionInput,
  context: { slug: string },
): NotificationDescriptor {
  const actor = input.actorName?.trim() || "A former teammate";
  const itemTitle = input.itemTitle?.trim();
  const item = itemTitle ? `“${itemTitle}”` : "an item";
  const handoffTitle = input.handoffTitle?.trim();
  const base = `/app/${context.slug}`;

  const handoffLabel =
    input.handoffSequence !== null && handoffTitle
      ? `Handoff #${input.handoffSequence} “${handoffTitle}”`
      : input.handoffSequence !== null
        ? `Handoff #${input.handoffSequence}`
        : handoffTitle
          ? `the handoff “${handoffTitle}”`
          : "a handoff";

  const handoffPart: ActivityPart = input.handoffId
    ? {
        type: "link",
        value: handoffLabel,
        href: `${base}/handoffs/${input.handoffId}`,
      }
    : { type: "text", value: handoffLabel };

  const parts: ActivityPart[] = [{ type: "entity", value: actor }];

  switch (input.type) {
    case "item.acknowledged":
    case "item.resolved":
    case "item.reopened": {
      const verb =
        input.type === "item.acknowledged"
          ? "acknowledged"
          : input.type === "item.resolved"
            ? "resolved"
            : "reopened";
      parts.push(
        { type: "text", value: ` ${verb} ` },
        { type: "entity", value: item },
        { type: "text", value: " in " },
        handoffPart,
        { type: "text", value: "." },
      );
      return {
        parts,
        icon: verb,
        tone: verb === "reopened" ? "signal" : "positive",
      };
    }

    case "item.carried": {
      parts.push(
        { type: "text", value: " carried " },
        { type: "entity", value: item },
        { type: "text", value: " forward into " },
        handoffPart,
        { type: "text", value: "." },
      );
      return { parts, icon: "carried", tone: "signal" };
    }

    default: {
      parts.push({
        type: "text",
        value: " has an update on one of your items.",
      });
      return { parts, icon: "unknown", tone: "muted" };
    }
  }
}

export function notificationPartsToText(parts: ActivityPart[]): string {
  return parts.map((part) => part.value).join("");
}
