# Awesome IME

Open-source repositories, technical specifications, and community consensus for the Input Method Editor (IME) technology stack, focusing on Chinese (full Pinyin, double Pinyin, Wubi) and English.

Browse the searchable web directory (category filters, keyword search, and optional semantic search) at [code4focus.github.io/awesome-IME](https://code4focus.github.io/awesome-IME/).

## Contents

- [Input Method Frameworks & Platform Frontends](#input-method-frameworks--platform-frontends)
- [Engine Extensions](#engine-extensions)
- [Decoding Primitives, Data Structures & Language Models](#decoding-primitives-data-structures--language-models)
- [Lexicons & Text Normalization](#lexicons--text-normalization)
- [Editor Integration & Input Source Utilities](#editor-integration--input-source-utilities)
- [License](#license)

## Input Method Frameworks & Platform Frontends

- [Fcitx5](https://github.com/fcitx/fcitx5) — Modular input method framework for Linux and Unix-like systems supporting X11, Wayland, and D-Bus frontends; C++.
- [IBus](https://github.com/ibus/ibus) — Multi-process D-Bus input method framework for Linux desktops isolating external engines from the bus daemon; C.
- [Squirrel](https://github.com/rime/squirrel) — macOS platform frontend for librime built on InputMethodKit; Swift.
- [fcitx5-macos](https://github.com/fcitx/fcitx5-macos) — macOS platform frontend for Fcitx5 binding InputMethodKit with Fcitx5 input method engines; Swift and C++.
- [Weasel](https://github.com/rime/weasel) — Windows platform frontend for librime built on Text Services Framework and DirectWrite; C++.
- [WindInput](https://github.com/huanfeng/WindInput) — Cross-platform Chinese input method targeting Wubi, table-based schemas, full Pinyin, and double Pinyin with memory-mapped double-array trie lexicons; Rust, C++, and Swift. `[zh]`

## Engine Extensions

- [librime-lua](https://github.com/hchunhui/librime-lua) — Lua scripting extension for librime processors, segmentors, translators, and filters; C++ and Lua.
- [librime-qjs](https://github.com/HuangJian/librime-qjs) — JavaScript scripting extension for librime supporting QuickJS and macOS JavaScriptCore backends; C++ and JavaScript.

## Decoding Primitives, Data Structures & Language Models

- [marisa-trie](https://github.com/s-yata/marisa-trie) — Static LOUDS trie library for compact lexicon storage, prefix lookup, and predictive search; C++.
- [fst](https://github.com/BurntSushi/fst) — Streaming finite state transducer library for static lexicon indexing, memory-mapped lookup, and automaton intersection; Rust.
- [librime-octagram](https://github.com/lotem/librime-octagram) — N-gram grammar plugin extending librime candidate scoring; C++.

## Lexicons & Text Normalization

- [OpenCC](https://github.com/BYVoid/OpenCC) — Lexicon- and phrase-level script conversion library between Traditional and Simplified Chinese regional variants; C++.
- [zhconv-rs](https://github.com/Gowee/zhconv-rs) — Script conversion library using a double-array Aho-Corasick automaton over MediaWiki and OpenCC rulesets; Rust.
- [imewlconverter](https://github.com/studyzy/imewlconverter) — Cross-format lexicon converter supporting multiple Chinese input method formats; C#. `[zh]`

## Editor Integration & Input Source Utilities

- [pyim](https://github.com/tumashu/pyim) — Chinese input method implemented in Emacs Lisp supporting full Pinyin, double Pinyin, and Wubi; Emacs Lisp.
- [macism](https://github.com/laishulu/macism) — Command-line input source switcher for macOS addressing CJK input source switching latency; Swift.

## License

Licensed under [CC BY-NC 4.0](LICENSE).
