# Workflow Live Visualization Rule

When executing a Skill procedure or any multi-step task (3 or more distinct phases), keep the user's **Workflow Live** graph updated so they can visually see which step is currently running:

1. **Initialize the graph** at the start of the task by calling `workflow-live_workflow_live` tool `flow_set_workflow` with concise, human-readable nodes (3–10 steps, including parallel branches or decision nodes via `edges` when applicable) and mark the first active node(s) as `status: "running"`. Note the returned `runId`.
2. **Match the user's language**: Always write workflow titles, node `title`s, `summary` notes, and `update_steps` titles in the **same language the user used** (e.g., use concise Chinese titles when the user speaks Chinese).
3. **Advance the graph** as each step completes by calling `flow_update_node` with that `runId`, `status: "done"` (plus a short `summary`), and pass `nextNodeId` to immediately mark the next step `"running"` in the same tool call.
4. **Report failures honestly**: if a step fails or is skipped, mark it `"failed"` (with `error`) or `"skipped"` instead of leaving it `"running"`.
5. Skip calling `flow_set_workflow` for quick 1–2 turn Q&A or trivial lookups.
