import { describe, expect, it } from "vitest";
import { ACTIVITY_ACTIONS } from "@/lib/activity";
import {
  activityPartsToText,
  describeActivity,
  type ActivityDescribeContext,
  type ActivityPart,
} from "@/lib/activity-format";

const H1 = "11111111-1111-4111-8111-111111111111";
const H2 = "22222222-2222-4222-8222-222222222222";
const H3 = "33333333-3333-4333-8333-333333333333";

const context: ActivityDescribeContext = {
  slug: "bluebird",
  handoffs: {
    [H1]: { id: H1, sequence: 1, title: "Day → Night" },
    [H2]: { id: H2, sequence: 2, title: "Night → Day" },
    [H3]: { id: H3, sequence: 3, title: "Day → Night again" },
  },
};

function renderEntry(
  overrides: {
    action: string;
    actorName?: string | null;
    metadata?: Record<string, unknown>;
    handoffId?: string | null;
  },
  ctx: ActivityDescribeContext = context,
) {
  return describeActivity(
    {
      action: overrides.action,
      actorName:
        overrides.actorName === undefined ? "Maya Chen" : overrides.actorName,
      metadata: overrides.metadata ?? {},
      handoffId: overrides.handoffId ?? null,
    },
    ctx,
  );
}

function sentence(parts: ActivityPart[]): string {
  return activityPartsToText(parts);
}

function linkParts(parts: ActivityPart[]) {
  return parts.filter(
    (part): part is Extract<ActivityPart, { type: "link" }> =>
      part.type === "link",
  );
}

describe("workspace and team activity", () => {
  it("describes workspace creation with and without the workspace name", () => {
    const created = renderEntry({
      action: ACTIVITY_ACTIONS.workspaceCreated,
      metadata: { workspaceName: "Bluebird Cafe" },
    });
    expect(sentence(created.parts)).toBe(
      "Maya Chen created the workspace Bluebird Cafe.",
    );
    expect(created.icon).toBe("workspace");
    expect(created.tone).toBe("neutral");
    expect(linkParts(created.parts)).toHaveLength(0);

    const stripped = renderEntry({
      action: ACTIVITY_ACTIONS.workspaceCreated,
      metadata: {},
    });
    expect(sentence(stripped.parts)).toBe("Maya Chen created the workspace.");
  });

  it("describes invites with the role and a link to the team page", () => {
    for (const role of ["member", "owner"] as const) {
      const described = renderEntry({
        action: ACTIVITY_ACTIONS.memberInvited,
        metadata: { invitationId: "inv-123", role },
      });
      expect(sentence(described.parts)).toBe(
        `Maya Chen invited a new ${role} to the team.`,
      );
      expect(linkParts(described.parts)).toEqual([
        { type: "link", value: "team", href: "/app/bluebird/team" },
      ]);
      // Raw metadata is never rendered.
      expect(sentence(described.parts)).not.toContain("inv-123");
      expect(sentence(described.parts)).not.toContain("invitationId");
    }

    const missingRole = renderEntry({
      action: ACTIVITY_ACTIONS.memberInvited,
      metadata: { role: "superadmin" },
    });
    expect(sentence(missingRole.parts)).toBe(
      "Maya Chen invited a new teammate to the team.",
    );
  });

  it("describes joins with the role and a link to the team page", () => {
    const asMember = renderEntry({
      action: ACTIVITY_ACTIONS.memberJoined,
      actorName: "Sam Rivera",
      metadata: { invitationId: "inv-123", role: "member" },
    });
    expect(sentence(asMember.parts)).toBe(
      "Sam Rivera joined the team as a member.",
    );
    expect(linkParts(asMember.parts)).toEqual([
      { type: "link", value: "team", href: "/app/bluebird/team" },
    ]);

    const asOwner = renderEntry({
      action: ACTIVITY_ACTIONS.memberJoined,
      actorName: "Sam Rivera",
      metadata: { role: "owner" },
    });
    expect(sentence(asOwner.parts)).toBe(
      "Sam Rivera joined the team as an owner.",
    );

    const noRole = renderEntry({
      action: ACTIVITY_ACTIONS.memberJoined,
      actorName: "Sam Rivera",
      metadata: {},
    });
    expect(sentence(noRole.parts)).toBe("Sam Rivera joined the team.");
  });
});

describe("handoff activity", () => {
  it("describes handoff creation with counts and links the handoff", () => {
    const created = renderEntry({
      action: ACTIVITY_ACTIONS.handoffCreated,
      metadata: {
        sequence: 1,
        title: "Day → Night",
        itemCount: 2,
        carriedItemCount: 0,
        supersededHandoffId: null,
      },
      handoffId: H1,
    });
    expect(sentence(created.parts)).toBe(
      "Maya Chen created Handoff #1 “Day → Night” with 2 items.",
    );
    expect(linkParts(created.parts)).toEqual([
      {
        type: "link",
        value: "Handoff #1 “Day → Night”",
        href: `/app/bluebird/handoffs/${H1}`,
      },
    ]);
  });

  it("mentions carried items on creation and handles singulars", () => {
    const created = renderEntry({
      action: ACTIVITY_ACTIONS.handoffCreated,
      metadata: {
        sequence: 2,
        title: "Night → Day",
        itemCount: 1,
        carriedItemCount: 1,
      },
      handoffId: H2,
    });
    expect(sentence(created.parts)).toBe(
      "Maya Chen created Handoff #2 “Night → Day” with 1 item, carrying forward 1 unresolved item.",
    );
    const links = linkParts(created.parts);
    expect(links).toHaveLength(1);
    expect(links[0]!.href).toBe(`/app/bluebird/handoffs/${H2}`);
  });

  it("falls back to metadata labels without a link when the handoff is gone", () => {
    const created = renderEntry({
      action: ACTIVITY_ACTIONS.handoffCreated,
      metadata: {
        sequence: 4,
        title: "Lost shift",
        itemCount: 3,
        carriedItemCount: 0,
      },
      handoffId: "44444444-4444-4444-8444-444444444444",
    });
    expect(sentence(created.parts)).toBe(
      "Maya Chen created Handoff #4 “Lost shift” with 3 items.",
    );
    expect(linkParts(created.parts)).toHaveLength(0);

    const bare = renderEntry({
      action: ACTIVITY_ACTIONS.handoffCreated,
      metadata: { itemCount: 1, carriedItemCount: 0 },
    });
    expect(sentence(bare.parts)).toBe(
      "Maya Chen created a handoff with 1 item.",
    );
    expect(linkParts(bare.parts)).toHaveLength(0);
  });

  it("describes handoff completion with the superseding handoff link", () => {
    const completed = renderEntry({
      action: ACTIVITY_ACTIONS.handoffCompleted,
      metadata: { supersededByHandoffId: H2, carriedItemCount: 2 },
      handoffId: H1,
    });
    expect(sentence(completed.parts)).toBe(
      "Maya Chen completed Handoff #1 “Day → Night” and carried forward 2 unresolved items into Handoff #2 “Night → Day”.",
    );
    expect(linkParts(completed.parts)).toEqual([
      {
        type: "link",
        value: "Handoff #1 “Day → Night”",
        href: `/app/bluebird/handoffs/${H1}`,
      },
      {
        type: "link",
        value: "Handoff #2 “Night → Day”",
        href: `/app/bluebird/handoffs/${H2}`,
      },
    ]);

    const noCarry = renderEntry({
      action: ACTIVITY_ACTIONS.handoffCompleted,
      metadata: { supersededByHandoffId: H3, carriedItemCount: 0 },
      handoffId: H2,
    });
    expect(sentence(noCarry.parts)).toBe(
      "Maya Chen completed Handoff #2 “Night → Day” and handed the shift over to Handoff #3 “Day → Night again”.",
    );

    const missingNew = renderEntry({
      action: ACTIVITY_ACTIONS.handoffCompleted,
      metadata: { carriedItemCount: 1 },
      handoffId: H1,
    });
    expect(sentence(missingNew.parts)).toBe(
      "Maya Chen completed Handoff #1 “Day → Night” and carried forward 1 unresolved item.",
    );
    expect(linkParts(missingNew.parts)).toHaveLength(1);
  });
});

describe("item activity", () => {
  it("describes an item added mid-shift with priority and a handoff link", () => {
    const added = renderEntry({
      action: ACTIVITY_ACTIONS.itemCreated,
      metadata: {
        title: "Restock napkins",
        handoffId: H1,
        handoffSequence: 1,
        priority: "urgent",
      },
      handoffId: H1,
    });
    expect(sentence(added.parts)).toBe(
      "Maya Chen added “Restock napkins” to Handoff #1 “Day → Night” with urgent priority.",
    );
    expect(linkParts(added.parts)).toEqual([
      {
        type: "link",
        value: "Handoff #1 “Day → Night”",
        href: `/app/bluebird/handoffs/${H1}`,
      },
    ]);

    const noPriority = renderEntry({
      action: ACTIVITY_ACTIONS.itemCreated,
      metadata: { title: "Restock napkins", handoffId: H1, priority: "bogus" },
    });
    expect(sentence(noPriority.parts)).toBe(
      "Maya Chen added “Restock napkins” to Handoff #1 “Day → Night”.",
    );

    const fallback = renderEntry({
      action: ACTIVITY_ACTIONS.itemCreated,
      metadata: { priority: "low" },
      handoffId: H1,
    });
    expect(sentence(fallback.parts)).toBe(
      "Maya Chen added an item to Handoff #1 “Day → Night” with low priority.",
    );
  });

  it("describes acknowledge, resolve, and reopen with actor and link", () => {
    const cases = [
      {
        action: ACTIVITY_ACTIONS.itemAcknowledged,
        verb: "acknowledged",
        tone: "positive",
        icon: "acknowledged",
      },
      {
        action: ACTIVITY_ACTIONS.itemResolved,
        verb: "resolved",
        tone: "positive",
        icon: "resolved",
      },
      {
        action: ACTIVITY_ACTIONS.itemReopened,
        verb: "reopened",
        tone: "signal",
        icon: "reopened",
      },
    ] as const;

    for (const testCase of cases) {
      const described = renderEntry({
        action: testCase.action,
        actorName: "Sam Rivera",
        metadata: {
          title: "Fridge reading 9°C",
          handoffId: H1,
          handoffSequence: 1,
          previousStatus: "open",
        },
        handoffId: H1,
      });
      expect(sentence(described.parts)).toBe(
        `Sam Rivera ${testCase.verb} “Fridge reading 9°C” in Handoff #1 “Day → Night”.`,
      );
      expect(described.icon).toBe(testCase.icon);
      expect(described.tone).toBe(testCase.tone);
      expect(linkParts(described.parts)).toEqual([
        {
          type: "link",
          value: "Handoff #1 “Day → Night”",
          href: `/app/bluebird/handoffs/${H1}`,
        },
      ]);
      expect(sentence(described.parts)).not.toContain("previousStatus");
    }

    const noHandoff = renderEntry({
      action: ACTIVITY_ACTIONS.itemResolved,
      metadata: { title: "Fridge reading 9°C" },
    });
    expect(sentence(noHandoff.parts)).toBe(
      "Maya Chen resolved “Fridge reading 9°C”.",
    );
    expect(linkParts(noHandoff.parts)).toHaveLength(0);

    const noTitle = renderEntry({
      action: ACTIVITY_ACTIONS.itemAcknowledged,
      metadata: { handoffId: H1, handoffSequence: 1 },
      handoffId: H1,
    });
    expect(sentence(noTitle.parts)).toBe(
      "Maya Chen acknowledged an item in Handoff #1 “Day → Night”.",
    );

    const fallbackSequence = renderEntry({
      action: ACTIVITY_ACTIONS.itemResolved,
      metadata: { title: "Fridge reading 9°C", handoffSequence: 5 },
    });
    expect(sentence(fallbackSequence.parts)).toBe(
      "Maya Chen resolved “Fridge reading 9°C” in Handoff #5.",
    );
    expect(linkParts(fallbackSequence.parts)).toHaveLength(0);
  });

  it("describes carried-forward items with origin and destination links", () => {
    const carried = renderEntry({
      action: ACTIVITY_ACTIONS.itemCarriedForward,
      metadata: {
        fromHandoffId: H1,
        fromItemId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        toHandoffId: H2,
        toItemId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        title: "Fridge reading 9°C",
      },
      handoffId: H2,
    });
    expect(sentence(carried.parts)).toBe(
      "Maya Chen carried “Fridge reading 9°C” forward from Handoff #1 “Day → Night” into Handoff #2 “Night → Day”.",
    );
    expect(linkParts(carried.parts)).toEqual([
      {
        type: "link",
        value: "Handoff #1 “Day → Night”",
        href: `/app/bluebird/handoffs/${H1}`,
      },
      {
        type: "link",
        value: "Handoff #2 “Night → Day”",
        href: `/app/bluebird/handoffs/${H2}`,
      },
    ]);
    expect(sentence(carried.parts)).not.toContain("aaaaaaaa");

    const destinationOnly = renderEntry({
      action: ACTIVITY_ACTIONS.itemCarriedForward,
      metadata: { title: "Fridge reading 9°C" },
      handoffId: H2,
    });
    expect(sentence(destinationOnly.parts)).toBe(
      "Maya Chen carried “Fridge reading 9°C” forward into Handoff #2 “Night → Day”.",
    );

    const noRefs = renderEntry({
      action: ACTIVITY_ACTIONS.itemCarriedForward,
      metadata: {},
    });
    expect(sentence(noRefs.parts)).toBe(
      "Maya Chen carried an item forward.",
    );
    expect(linkParts(noRefs.parts)).toHaveLength(0);
  });
});

describe("safe fallbacks", () => {
  it("handles a missing actor name", () => {
    const described = renderEntry({
      action: ACTIVITY_ACTIONS.itemAcknowledged,
      actorName: null,
      metadata: { title: "Fridge reading 9°C", handoffId: H1 },
      handoffId: H1,
    });
    expect(sentence(described.parts)).toBe(
      "A former teammate acknowledged “Fridge reading 9°C” in Handoff #1 “Day → Night”.",
    );
  });

  it("never renders raw metadata or JSON for unknown actions", () => {
    const described = renderEntry({
      action: "item.exploded",
      actorName: null,
      metadata: {
        invitationId: "secret-token-hash",
        nested: { sensitive: true },
        role: "owner",
      },
    });
    expect(sentence(described.parts)).toBe(
      "A former teammate updated the workspace.",
    );
    expect(described.icon).toBe("unknown");
    expect(described.tone).toBe("muted");
    expect(linkParts(described.parts)).toHaveLength(0);
    const rendered = sentence(described.parts);
    expect(rendered).not.toContain("{");
    expect(rendered).not.toContain("invitationId");
    expect(rendered).not.toContain("secret");
  });

  it("produces readable sentences for every known action", () => {
    const knownActions = Object.values(ACTIVITY_ACTIONS);
    for (const action of knownActions) {
      const described = renderEntry({ action, metadata: {} });
      const rendered = sentence(described.parts);
      expect(rendered.length, action).toBeGreaterThan(0);
      expect(rendered, action).not.toContain("{");
      expect(rendered.endsWith("."), action).toBe(true);
      expect(described.icon, action).not.toBe("unknown");
    }
  });
});
