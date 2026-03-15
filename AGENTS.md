# AI-DLC and Spec-Driven Development

Kiro-style Spec Driven Development implementation on AI-DLC (AI Development Life Cycle).

## Project Context

### Paths
- Steering: `.kiro/steering/`
- Specs: `.kiro/specs/`
- Commands: `.cursor/commands/` (e.g. `status-check.md` → `/status-check`)
- Task docs: `docs/` (detailed task breakdowns, e.g. `docs/sentinel-curator-dao/`)

### Steering vs Specification
- **Steering** (`.kiro/steering/`) - Guide AI with project-wide rules and context
- **Specs** (`.kiro/specs/`) - Formalize development process for individual features

### Active Specifications
- Check `.kiro/specs/` for active specifications
- Use `/kiro:spec-status [feature-name]` to check progress

## Development Guidelines
- Think in English, generate responses in English (or Japanese when user rules require it).

---

## Commit Rules (Mandatory)

When creating or suggesting commits, **always** follow the conventions in **`CONVENTIONAL_COMMIT.md`**.

**Cursor** (so that commit message generation and suggestions use this format):
- **Project**: `.cursor/rules/commit-messages.mdc` is set to `alwaysApply: true`. Use `@Cursor Rules` in chat to attach it when asking for a commit message.
- **Legacy**: `.cursorrules` in the project root repeats a short commit directive (still supported; may be read by more flows).
- **User Rule** (optional): In **Cursor Settings → Rules**, add a global rule such as: *"When suggesting commit messages, use Conventional Commits: type(scope): subject under 50 chars. Types: feat, fix, docs, style, refactor, test, chore."* This helps when the Git panel sparkle (✨) is used, since that path may not load project rules.

### Format
```
<type>(<scope>): <subject>

<body>   (optional)
<footer> (optional)
```

### Requirements
- **Type** (required): One of `feat` | `fix` | `docs` | `style` | `refactor` | `test` | `chore`
- **Scope** (optional): e.g. `cli`, `core`, `api`, or module name
- **Subject** (required): Short summary, **under 50 characters**
- Keep commit messages **short**; use body only when a detailed explanation is needed

### Type reference (from CONVENTIONAL_COMMIT.md)
| Type     | Meaning |
| -------- | ------- |
| feat     | New feature (user-visible) |
| fix      | Bug fix |
| docs     | Documentation only |
| style    | Formatting, no behavior change |
| refactor | Code structure improvement |
| test     | Test code |
| chore    | Build, deps, CI, tooling |

---

## Task Alignment (docs and specs)

When implementing features or making code changes:

1. **Refer to task docs**
   - Read `docs/sentinel-curator-dao/README.md` for overview and document index
   - Use phase task files (e.g. `docs/sentinel-curator-dao/tasks-01-phase-1-setup.md`, `tasks-02-phase-2-database.md`) for step-by-step implementation
   - Align with `.kiro/specs/sentinel-curator-dao/` (requirements.md, design.md, tasks.md)

2. **Respect task structure**
   - Implement in the order implied by phases (Phase 1 → 2 → …) unless the user requests otherwise
   - Fulfill **実施内容** and **完了条件** described in each task before marking it done

3. **Update task status**
   - When a task or subtask is completed, update the corresponding checkbox in `.kiro/specs/sentinel-curator-dao/tasks.md` (e.g. `[ ]` → `[x]`)
   - Optionally sync or note progress in any docs task file if the project uses them for tracking

4. **No skipping phases**
   - Design requires approved requirements; Tasks require approved design
   - Do not skip phases in the spec workflow

---

## Workflow

### Phase 0: Steering (Optional)
- `/kiro:steering` - Create/update steering documents
- `/kiro:steering-custom` - Custom steering for specific contexts

### Phase 1: Specification Creation
1. `/kiro/spec-init [detailed description]` - Initialize spec
2. `/kiro/spec-requirements [feature]` - Generate requirements
3. `/kiro/spec-design [feature]` - Interactive design (requires requirements review)
4. `/kiro/spec-tasks [feature]` - Interactive tasks (requires requirements + design review)

### Phase 2: Progress Tracking
- `/kiro:spec-status [feature]` - Check progress and phase alignment
- `/status-check` - Verify implementation status (backend, frontend, DB, contract), then update `docs/sentinel-curator-dao/STATUS.md` and `PROGRESS.md`

---

## Development Rules (Summary)
1. **Consider steering** before major development (optional for small changes)
2. **Follow 3-phase approval**: Requirements → Design → Tasks → Implementation
3. **Approval required** at each phase (human review)
4. **Update task status** when completing work (in `.kiro/specs/.../tasks.md`)
5. **Keep steering current** after significant changes
6. **Check spec compliance** with `/kiro:spec-status`
7. **Commits**: Always use Conventional Commits and short subject; see `CONVENTIONAL_COMMIT.md`
8. **Tasks**: Follow and update docs/specs task files when implementing

---

## Steering Configuration

### Active Steering Files
- `product.md`: Product context and business objectives
- `tech.md`: Technology stack and architecture
- `structure.md`: File organization and code patterns

### Custom Steering
- **Always** / **Conditional** / **Manual** (e.g. `@filename.md`)
