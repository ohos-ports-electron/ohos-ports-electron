# Radix UI for Electron-OH

Release identity: `@ohos-ports-electron/radix-ui@1.9.1-electron-oh.0`.
Based on the unmodified public JavaScript and types from `radix-ui@1.9.1` (MIT).
This distribution changes package identity, repository metadata and this README;
its upstream component implementations and dependencies are retained.

```sh
npm install @ohos-ports-electron/radix-ui@electron-oh react react-dom
```

```js
import { Dialog, Accordion, Tabs } from '@ohos-ports-electron/radix-ui';
```

Validation scope: standalone HarmonyOS Node and Electron-OH 34 / 37.
The port recipe and hash-bound device evidence are in
[the contribution repository](https://github.com/ohos-ports-electron/ohos-ports-electron/tree/main/ports/radix-ui/1.9.1).
Node interactive tests use a jsdom fixture (not a native DOM); Electron additionally
runs actual Chromium interactions. Node uses the documented jitless runtime mode.
This is a React DOM library, not an ArkUI component library. Test dependencies,
Electron runtimes, HAPs and the Node runtime are not included in this npm package.

---

[![Radix Primitives Logo](https://raw.githubusercontent.com/radix-ui/primitives/main/primitives.png)](https://radix-ui.com/primitives)

# Radix Primitives

**An open-source UI component library for building high-quality, accessible design systems and web apps.**

Radix Primitives is a low-level UI component library with a focus on accessibility, customization and developer experience. You can use these components either as the base layer of your design system, or adopt them incrementally.

---

## Documentation

For full documentation, visit [radix-ui.com/docs/primitives](https://radix-ui.com/docs/primitives).

## Releases

For changelog, visit [radix-ui.com/docs/primitives/overview/releases](https://radix-ui.com/docs/primitives/overview/releases).

---

## Community

- [Discord](https://discord.com/invite/7Xb99uG) - To get involved with the Radix community, ask questions and share tips.
- [Twitter](https://twitter.com/radix_ui) - To receive updates, announcements, blog posts, and general Radix tips.

## Thanks

<a href="https://www.chromatic.com/"><img src="https://user-images.githubusercontent.com/321738/84662277-e3db4f80-af1b-11ea-88f5-91d67a5e59f6.png" width="153" height="30" alt="Chromatic" /></a>

Thanks to [Chromatic](https://www.chromatic.com/) for providing the visual testing platform that helps us review UI changes and catch visual regressions.

---

## License

Licensed under the MIT License, Copyright © 2022-present [WorkOS](https://workos.com).
