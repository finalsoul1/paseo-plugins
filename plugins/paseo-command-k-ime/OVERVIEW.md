Makes the Command Center (⌘K, or Ctrl+K on Windows and Linux) work well with Korean. Results update while you are still composing a syllable, and you can search by initial consonants or by a partly typed syllable.

## How it searches

- While composing: Paseo waits until a composition ends before it updates the search. This plugin passes Korean text to the search as you type it. Chinese, Japanese and other input methods keep Paseo's normal behavior.
- Initial consonants: `ㅅㅈ` finds `설정`.
- Partial syllables: `젬`, which appears midway through typing `제목`, already finds `제목`.
- Spaces in titles are ignored for these two kinds of match, so `한글검색` finds `한글 검색`.
- Paseo's own search runs first. Korean matching is tried only when Paseo finds no match in a title or subtitle.

There is nothing to set up.

## Limitations

- Works in the desktop app and on the web, not in the mobile apps.
- Initial-consonant and partial-syllable search does not cover files or archived agents. It covers archived workspaces only when the app has already loaded them.
- When the spacing of the query differs from the title, the highlight can be one or two characters short.
- Titles stored as decomposed Unicode, as some macOS file names are, do not match by initial consonants or partial syllables.
- Paseo has no plugin API for changing how search matches. The plugin downloads the app's own script again, finds the internal search functions in it, and replaces them while the plugin is enabled. This was checked on Paseo 0.23.0. If a Paseo update moves those functions, the plugin logs a console warning and turns off initial-consonant and partial-syllable search. Searching while composing and Paseo's own search keep working.

The plugin sends no search text or other data anywhere.
