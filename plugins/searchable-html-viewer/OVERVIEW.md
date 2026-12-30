Open an HTML file in a Paseo file tab as a rendered page, and find text in it with Cmd+F (Ctrl+F on Windows and Linux). The built-in HTML preview has no find, so this panel adds one.

## Open a file

Open an `.html` or `.htm` file. In the "Open .html files with" dialog, select "Searchable HTML" and then "Use". Turn on "Don't ask me again" to open these files in this panel from then on. The built-in preview stays available.

## Find text

Press Cmd+F while you use the panel. The find bar opens at the top right.

- Matches are highlighted as you type. Upper and lower case are treated the same.
- Enter goes to the next match and Shift+Enter goes to the previous one. The bar shows your position and the total.
- Esc closes the bar.

A match can continue through inline formatting such as bold text, but not from one paragraph into the next. Hidden text is skipped. When the file changes, the page renders again and the same search runs again.

## What the page can do

Scripts in the page run, but they cannot fetch data from the network, load external images or fonts, or access the Paseo app. A script or link can still open another address in the panel, so open only files you trust. `localStorage` and `sessionStorage` work, but their contents are lost when the page closes or renders again. Links to other places in the same page scroll to them.

The panel remembers your scroll position when you switch tabs.

## Limits

Everything above works in the desktop app and in the browser. The mobile app only shows the page: it has no find and does not remember the scroll position.
