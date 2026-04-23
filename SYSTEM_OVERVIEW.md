# System Overview

## Current Architecture

This project is a Feishu personal assistant bot with a split design:

- deterministic local handlers for high-confidence commands
- Hermes for open-ended conversation and light assistant behavior

The current runtime path is:

1. Feishu long connection receives `im.message.receive_v1`
2. the bot deduplicates events and skips stale events
3. incoming text is saved locally
4. deterministic commands are handled locally first
5. if no deterministic command matches, the bot calls Hermes CLI
6. the bot replies to Feishu using the official SDK reply API

## What Uses AI Now

The following paths currently use Hermes:

- normal free-form chat that does not match a fixed command
- general assistant replies
- lightweight conversational answers
- post-processing enrichment for `note: ...`

In those cases, the bot runs:

- `hermes -p feishu-assistant chat -q ... -Q`

So AI is currently used mainly as a fallback conversational layer.

## Prompt-First Rule

For the baby assistant path, the runtime should follow this rule:

- p2p messages and group `@bot` messages should use the same AI intent-classification logic
- do not rely on keyword-only heuristics as the first decision step when deciding "save as record" vs "answer as request"
- first ask the local model to classify the intent when the message is not an explicit deterministic command
- only after classification decide whether to save a baby record or continue normal reply flow

If the local model misclassifies:

- first improve the prompt and classification instructions
- do not immediately add more hard-coded phrase exclusions unless prompt tuning proves insufficient

The goal is:

- keep single chat and group chat behavior consistent
- keep deterministic commands stable
- keep AI judgment as the first layer for ambiguous baby messages

## What Does Not Use AI Now

The following paths are currently deterministic and local:

- `使用说明`
- `idea: ...`
- `todo: ...`
- `reference: ...`
- `灵感列表`
- `待办记录`
- `今日日报`
- `archive <keyword>`

These actions are handled by local code and local files, not Hermes reasoning.

Their behavior today is:

- save structured records
- list records
- archive records
- generate a fixed-format daily report
- return usage instructions

`note: ...` is now hybrid:

- deterministic local save first
- optional Hermes enrichment second

## Current Data Storage

Local data is stored under `data/`:

- `data/raw-messages.jsonl`
  stores raw incoming messages
- `data/items.jsonl`
  stores structured items like idea/todo/notes/reference
- `data/reports/YYYY-MM-DD.md`
  stores generated daily reports
- `data/state.json`
  stores runtime state like report target chat and processed event ids

## Current `note:` Behavior

`note:` now uses a two-step flow:

1. save the original text locally first
2. then call Hermes for lightweight enrichment

The enriched fields currently include:

- short summary
- extracted TODOs
- extracted possible ideas

The original text remains the source of truth.
If Hermes enrichment fails, the note is still kept locally.

## What Is Reasonable To Add Next

The next step should not be "let AI control everything".

The most reasonable upgrade is:

### 1. Extend AI Post-Processing Beyond `note:`

The `note:` path now has lightweight enrichment.

Reasonable follow-up behavior:

- `idea: ...`
  - save first
  - optionally generate short summary and tags
- `reference: ...`
  - save first
  - optionally generate short conclusion

This keeps deterministic storage stable while gradually improving usefulness.

### 2. Confirmation Flow For Archive

The user preference says completed items should be archived only after confirmation.

Current behavior:

- `archive <keyword>` archives immediately

Recommended change:

- first show matched item
- ask for confirmation
- archive only after explicit confirmation

### 3. Better Daily Report Content

Current report is fixed-format and deterministic, which is good.

A reasonable enhancement is:

- keep the structure script-generated
- optionally append one short AI-generated section such as:
  - key focus today
  - possible follow-ups

But the main report structure should remain script-owned.

### 4. Session-Aware Recall

Right now local structured storage exists, but recall is still basic.

A reasonable next step is:

- support richer retrieval over stored ideas/todos/notes/reference
- improve "what have I stored before?" queries
- still keep retrieval deterministic first

## What Should Not Be Added Yet

These would be premature right now:

- full autonomous AI memory pipeline for every message
- vector database / heavy RAG stack
- deep research workflow
- multi-step AI orchestration for every note
- replacing deterministic storage with pure AI classification

## Recommended Next Iteration

The most reasonable next implementation is:

1. keep current deterministic commands
2. keep the new `note:` enrichment flow stable
3. add archive confirmation
4. improve retrieval over stored items
5. optionally extend lightweight enrichment to `idea:` and `reference:`

This continues to increase usefulness without weakening reliability.
