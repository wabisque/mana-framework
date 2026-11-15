# @mana-js/parser

Mana's parsers: templates, the JavaScript in template expressions (without `eval`), and `.mana` files, each
giving a tree with every node's place in the source, and what they know about directives, HTML's tags and
script syntax.

It's one of the packages [Mana](../../README.md) is made of. An app installs
[`@mana-js/mana`](../mana/README.md), which includes it, and imports from there; this package is for a tool
that needs only this part.

## What it exports

`TemplateParser`, `ScriptParser` and `FileParser` (with their lexers and stages), `ParseError`, and the
helpers for directives, tags and operators.

What it exports at `./internal/…` is for Mana's other packages, isn't part of its API, and can change in any
release.

How to use it: [Templates](../../docs/guide/02-templates.md), in Mana's guide.
