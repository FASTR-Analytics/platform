// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { isDeepEqual } from "./deps.ts";
import type { ProposalPreview } from "./deps.ts";
import type { OpApprovalCallData, OpCallResponse } from "./types.ts";

export type OpApprovalCall<TArgs, TOutput> = (
  args: TArgs,
  opts?: { proposalKey?: string },
) => Promise<OpCallResponse<OpApprovalCallData<TOutput>>>;

export type OpProposal = { preview: ProposalPreview; proposalKey: string };

export type OpApprovedCommit<TOutput> =
  | { changed: false; response: OpCallResponse<OpApprovalCallData<TOutput>> }
  | { changed: true; proposal: OpProposal };

// A person can approve after the kernel's TTL has dropped the key, so an
// expired commit proposes once more. The approval covers the preview the
// person saw, so a fresh key is committed only when its preview equals that
// one; a fresh preview that differs goes back to the caller uncommitted.
export async function commitApprovedProposal<TArgs, TOutput>(
  call: OpApprovalCall<TArgs, TOutput>,
  args: TArgs,
  approved: OpProposal,
): Promise<OpApprovedCommit<TOutput>> {
  const committed = await call(args, { proposalKey: approved.proposalKey });
  if (committed.success || committed.expired !== true) {
    return { changed: false, response: committed };
  }
  const fresh = await call(args);
  if (!fresh.success || fresh.data.status !== "pending") {
    return { changed: false, response: fresh };
  }
  if (!isDeepEqual(fresh.data.preview, approved.preview)) {
    return { changed: true, proposal: fresh.data };
  }
  return {
    changed: false,
    response: await call(args, { proposalKey: fresh.data.proposalKey }),
  };
}
