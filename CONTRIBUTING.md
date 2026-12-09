# Contributing

1. Fork the repository and create a focused branch.
2. Keep production endpoints, keys, account files, and private data out of commits.
3. Run `corepack pnpm check` and `corepack pnpm test` before opening a pull request.
4. Describe player-visible behavior and privacy implications in the pull request.

New scripts should keep story facts server-authoritative and avoid exposing one
player's private clues to another player.
