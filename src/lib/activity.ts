export const ACTIVITY_ACTIONS = {
  workspaceCreated: "workspace.created",
  memberInvited: "member.invited",
  memberJoined: "member.joined",
  handoffCreated: "handoff.created",
  handoffCompleted: "handoff.completed",
  itemCreated: "item.created",
  itemAcknowledged: "item.acknowledged",
  itemResolved: "item.resolved",
  itemReopened: "item.reopened",
  itemCarriedForward: "item.carried_forward",
} as const;

export type ActivityAction =
  (typeof ACTIVITY_ACTIONS)[keyof typeof ACTIVITY_ACTIONS];
