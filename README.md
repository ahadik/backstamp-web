# backstamp-web

The marketing site for [Backstamp](https://github.com/ahadik/backstamp), a free Mac app that batch-sets dates, locations and film details on film scans and digital photos. It is live at **https://backstamp.app**.

The site is one static page with no build step: plain HTML, CSS and JavaScript.

## Layout

| Path | What it is |
| --- | --- |
| `index.html` | The whole page. |
| `assets/css/styles.css` | All styles. Colours, type and spacing are tokens at the top of the file. |
| `assets/js/main.js` | Download link, hero scroll animation and the coded product demos. |
| `assets/img/`, `assets/fonts/` | Images and self-hosted fonts (Work Sans, Geist Mono). |
| `tools/` | Local preview server and the visual comment tool. Not deployed. |
| `infra/` | AWS template and deploy script. Not deployed. |
| `brief.md` | The original product brief for the site. |

## Run it locally

You need Python 3. Nothing to install.

```sh
python3 tools/dev.py
```

Open http://127.0.0.1:4173/. Pass a port number as an argument to use a different port.

You can also open `index.html` directly in a browser, but then the comment tool is not available.

## Comment on the page

The preview server adds a comment overlay to the page. The overlay exists only locally; it is never part of the deployed site.

1. Press **C** (or click **Comment** in the bottom-left bar), then click anything on the page.
2. Type the comment and save. A numbered pin marks the spot.
3. Ask Claude Code to "address the comments". It makes the changes and replies in each thread.

How threads work:

- Once a comment has a reply, your earlier messages are locked. Add a follow-up in the same thread to reopen it.
- Resolved threads are hidden by default. **Show resolved** in the bottom bar brings them back.
- Comments are saved in `.comments/comments.json`, which git ignores.

## How the download button works

The button always points at the newest release, with no site update needed. On page load, `main.js` asks the GitHub API for the latest release of `ahadik/backstamp` and links every download button to its `.dmg` file (Apple silicon build preferred). If that request fails, the buttons fall back to the GitHub releases page.

On phones, the main button becomes "Send the link to my Mac", since the app cannot be installed there.

## Deploy

The site is hosted on AWS: a private S3 bucket served by CloudFront over HTTPS, with the certificate and DNS in Route 53. Everything is defined in `infra/site.yml` as one CloudFormation stack, `backstamp-web`, in `us-east-1`.

You need the AWS CLI and an `admin` profile that can manage S3, CloudFront, ACM, Route 53 and CloudFormation.

```sh
aws sso login --profile admin   # if the session has expired
infra/deploy.sh site            # upload the site and clear the CDN cache
```

Use `infra/deploy.sh` with no argument only when `infra/site.yml` has changed. It updates the stack first, then uploads the site.

Notes:

- Only `index.html`, `assets/`, `favicon.ico`, `robots.txt` and `sitemap.xml` are uploaded.
- Set `AWS_PROFILE` to deploy with a different profile.
- Assets are cached by browsers for up to a day, so a hard refresh may be needed to see a style or script change straight away.
- `www.backstamp.app` and plain `http://` redirect to `https://backstamp.app/`.

## Credits

- Map imagery in the demos: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Fonts: Work Sans and Geist Mono, both under the SIL Open Font License.
