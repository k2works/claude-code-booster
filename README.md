# claude-code-booster

## What's this

AI Agent Development Support Tool

## Install

```
npm install @k2works/claude-code-booster
```

## Usage

- Initialize/copy all assets to your project root:
```sh
npx boost
```

- Update only .claude and docs directories in an existing project:
```sh
npx boost --update
```

### What gets updated with --update
- .claude: prompts, commands, and config shipped with this package
- docs: documentation templates

### Notes
- Existing files under .claude and docs will be overwritten.
- Other files are left untouched.

### Keeping project-specific notes (PROJECT.md)

The skills shipped here are intentionally generic — they do not assume a language,
framework, or directory layout. Concrete paths and commands differ per project, so
**do not edit `SKILL.md` to record them**: it is overwritten on the next `--update`.

Put them in a `PROJECT.md` next to the skill instead:

```
.claude/skills/creating-manual/
├── SKILL.md     # shipped by this package — overwritten on update
└── PROJECT.md   # yours — never touched, because it does not exist upstream
```

Files that exist only in your project are left alone (the copy step never deletes
extraneous files), so `PROJECT.md` survives every update. The generated `CLAUDE.md`
already instructs the agent to read `PROJECT.md` alongside `SKILL.md` and to treat
`PROJECT.md` as authoritative when the two disagree — no wiring is needed on your side.

### Generating an AI-DLC template repository

Generate the starting point of a template repository for projects that use
[AI-DLC (aidlc-workflows)](https://github.com/awslabs/aidlc-workflows). The knowledge and rules its agents read
come from the guides shipped in this package:

```sh
npx boost --aidlc-template [dir] [--space <name>] [--force]
```

- `dir` defaults to `aidlc-template`; the command stops if `dir` is not empty, unless `--force` is given.
- `--space` sets the AI-DLC space name (default `default`).
- Nothing else in the current project is copied or changed.

What it generates:

```
<dir>/
├── README.md                        # how to use the template
├── .aidlc-template.json             # generated files and the guide-to-agent mapping
└── aidlc/spaces/<space>/
    ├── memory/team.md, project.md   # rules: only the practices a reviewer would reject a stage for
    └── knowledge/
        ├── documents/booster/       # the guides themselves
        ├── aidlc-shared/            # index of guides every agent reads
        └── aidlc-*-agent/           # index of guides for each agent
```

The mapping from guides to agents is `lib/aidlc-content/booster/mapping.json`. The generator in
`lib/aidlc-template/` uses only Node.js built-ins and does not depend on the rest of this package, so it can
build a template from another set of guides:

```sh
node lib/aidlc-template/cli.js --content <dir with mapping.json> --out <dir>
```

The `generating-aidlc-template` skill guides the follow-up work that needs judgement: summarising guides into
short per-agent knowledge files and reviewing the rules, with your approval at each step.

## Development

```
npm install
npm start
```

## License

MIT. Copyright (c) [k2works](http://feross.org).
