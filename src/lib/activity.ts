export const ACTIVITY_ACTIONS = {
  workspaceCreated: "workspace.created",
  workspaceRenamed: "workspace.renamed",
  memberInvited: "member.invited",
  memberJoined: "member.joined",
  memberRoleChanged: "member.role_changed",
  memberRemoved: "member.removed",
  inviteRotated: "invite.rotated",
  inviteRevoked: "invite.revoked",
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
