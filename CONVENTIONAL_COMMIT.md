# Conventional Commit Message

## Structure

```txt
<type>(<scope>): <subject>

<body>

<footer>
```

## Detail of element

| part | require? | input | detail |
| ---- | -------- | ----- | ------ |
| <type> | o | `feat|fix|docs|style|refactor|test` | kind of commit |
| chore(<scope>) |  | `cli|core|api` etc... | scope or module influenced changes |
| <subject> | o | text (< 50) | summary of changes |
| <body> |  | text | detailed explanation |
| <footer> |  | status and number of related issue | |

### Type

| Type | Full Type | Meaning and Usage |
| ---- | --------- | ----------------- |
| feat | New Feature | The addition of a new feature visible to the user. Used for functional changes like adding a new API endpoint or a new CLI subcommand. This is the basis for a minor version upgrade in SemVer (e.g., v1.0.0 → v1.1.0). |
|  fix | Bug Fix | Fixing a bug that occurred in production or correcting unintended behavior. Used for commits that fix operational issues. This is the basis for a patch version upgrade in SemVer (e.g., v1.0.0 → v1.0.1). |
| docs | Documentation | Changes only to documentation outside of code. Used for updates to READMEs, tutorials, technical documents, etc. Does not affect code logic. |
| style | Code Style | Changes related to formatting that do not alter the code's behavior. Used for changes like spacing, indentation, semicolon usage, or applying a formatter—changes typically handled by ESLint or Prettier. |
| refactor | Refactoring | Improvements to code structure that are neither new features nor bug fixes. Used for internal code cleanup and rewriting to improve readability or performance. |
| test | Tests | Adding or modifying test code. Used for creating or updating unit tests, integration tests, E2E tests, etc. Does not affect production code. |
| chore | Chores/Background Tasks | Changes related to the build process, helper tools, or dependencies. Used for project maintenance changes like updating .gitignore, updating package manager lock files (e.g., package-lock.json), or modifying CI/CD configurations. |