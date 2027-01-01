# Backend and Supabase schema compatibility

The backend API handlers currently query legacy `ss_*` tables. The checked-in
migrations do not create or reference any `ss_*` tables. No database schema
changes have been made for this deployment work.

## Tables expected by backend handlers

| Expected table | Handler usage |
| --- | --- |
| `ss_people` | Account/profile lookup, people search, workspace, leaderboard, and admin |
| `ss_skills` | Skill CRUD, workspace, and assistant resource selection |
| `ss_exchanges` | Exchange CRUD, workspace, and admin |
| `ss_sessions` | Session CRUD, workspace, and admin |
| `ss_messages` | Message history and send |
| `ss_activity` | Notifications, activity feed, reports, and leaderboard scoring |
| `ss_resources` | Curated assistant learning-resource catalog |
| `ss_posts` | Community posts, comments, and admin moderation |

Some of these queries also rely on legacy-specific columns such as `owner`,
`person_id`, `demo`, `sender`, `recipient`, `host`, and `happened_at`.

## Tables created by checked-in migrations

- Migration 001: `profiles`, `skills`, `user_skills`, `exchange_requests`,
  `conversations`, `conversation_members`, `messages`, `sessions`, `reviews`,
  and `notifications`.
- Migrations 004 and 005: `learning_resources`. Migration 005 converts the
  session-oriented resource table from 004 into an exchange-oriented upload
  table; it is not the curated `ss_resources` catalog.
- Migration 009: `account_recovery`.
- Migrations 002, 003, and 006–008 seed catalog data, alter existing tables,
  or define functions/policies; they do not create replacements for the
  missing `ss_*` tables.

## Reconciliation still required

| Legacy handler query | Nearest migrated table(s) | Remaining incompatibility |
| --- | --- | --- |
| `ss_people` | `profiles` | Different field names and identity shape; handlers expect `owner`, `name`, and other legacy columns. |
| `ss_skills` | `skills`, `user_skills` | Catalog and user-skill data are normalized separately; query columns and IDs differ. |
| `ss_exchanges` | `exchange_requests` | Column names differ (`sender`/`recipient` vs. `sender_id`/`receiver_id`), and handlers expect additional legacy fields such as `demo`. |
| `ss_sessions` | `sessions` | Column names differ (`host`/`partner`/`duration` vs. `host_id`/`partner_id`/`duration_minutes`); handlers also rely on `demo`. |
| `ss_messages` | `messages`, `conversation_members`, `conversations` | The migrated model is conversation-based and does not expose the handler's direct `sender`/`recipient` and `demo` shape. |
| `ss_activity` | `notifications`, `reviews` (partial concepts only) | No migrated table supports the activity feed, credit totals, reports, and demo filtering expected by handlers. |
| `ss_posts` | None | No community-post table is created by the migrations. |
| `ss_resources` | `learning_resources` (not equivalent) | Migrations cover file uploads, not the curated skill/position catalog queried by the assistant. |

Signup and recovery use `account_recovery` and the
`store_account_recovery_answer` / `verify_account_recovery_answer` RPCs from
migration 009. Those dependencies do match the checked-in migration.

Do not apply table renames or destructive migrations based on this report.
Choose and review an explicit compatibility layer or a separately planned
schema migration before enabling handlers against the migrated schema.
