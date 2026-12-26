# Sannstat applets

Source of <https://rojanka.github.io>. GitHub Pages rebuilds the site on every push to `main`.

## Edit the text of a page

Each page is one Markdown file in the top folder, such as `central-limit-theorem.md`. Write above and below the `{% include applets/… %}` line, which marks where the applet appears. Put formulas between double dollar signs, as in `$$\bar{x}$$`, both inline and on a line of their own.

## Add an applet

1. Create `my-applet.md` with the front matter below. The index page lists it under its topic automatically; the topics are set in `_config.yml`.

   ```
   ---
   layout: default
   title: My applet
   topic: Probability
   ---
   {% include applets/my-applet.html %}
   ```

2. Put the controls and plot containers in `_includes/applets/my-applet.html`.
3. Put the code in `assets/js/applets/my-applet.js`. It can import the shared files in `assets/js/`. Load it from the HTML file with an `import` line, as the existing applets do, so that browsers fetch the new version after a change.

## Preview locally

Run `bundle install` once and then `bundle exec jekyll serve`.
