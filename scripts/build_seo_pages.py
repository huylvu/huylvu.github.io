#!/usr/bin/env python3
"""Build crawlable research, CV, blog, and sitemap pages for GitHub Pages."""

from __future__ import annotations

import datetime
import html
import json
import re
from pathlib import Path
from urllib.parse import quote

import mistune


ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "https://huylvu.github.io"
AUTHOR_ID = f"{BASE_URL}/#huy-le-vu"
markdown = mistune.create_markdown(escape=False)


def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def nice_date(value: object) -> str:
    return datetime.date.fromisoformat(str(value)).strftime("%-d %B %Y")


def json_ld(data: dict[str, object]) -> str:
    return json.dumps(data, ensure_ascii=False, indent=2).replace("</", "<\\/")


def write_output(path: Path, content: str) -> None:
    normalized = "\n".join(line.rstrip() for line in content.splitlines()) + "\n"
    path.write_text(normalized)


def page_head(*, title: str, description: str, canonical: str, page_type: str = "website") -> str:
    image = f"{BASE_URL}/site/share.jpg"
    return f"""        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta name="description" content="{esc(description)}">
        <meta name="author" content="Huy Le Vu">
        <link rel="canonical" href="{esc(canonical)}">
        <meta property="og:title" content="{esc(title)}">
        <meta property="og:description" content="{esc(description)}">
        <meta property="og:type" content="{esc(page_type)}">
        <meta property="og:url" content="{esc(canonical)}">
        <meta property="og:image" content="{image}">
        <meta property="og:site_name" content="Huy Le Vu">
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:title" content="{esc(title)}">
        <meta name="twitter:description" content="{esc(description)}">
        <meta name="darkreader-lock">
        <title>{esc(title)}</title>
        <link rel="icon" type="image/jpeg" href="/avt.jpg">
        <link rel="stylesheet" type="text/css" href="/style.css?v=20261223">
        <link rel="stylesheet" type="text/css" href="/site/site.css?v=25">
        <script>(function(){{var s=null;try{{s=localStorage.getItem('theme')}}catch(e){{}}if(s==='dark'||(!s&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.setAttribute('data-theme','dark')}})();</script>"""


END = """        <footer class="end"><a href="/">Huy Le Vu</a><a href="/research/">Research</a><a href="/blog/">Blog</a><a href="/cv/">CV</a><a href="mailto:huymaeco@gmail.com">huymaeco@gmail.com</a></footer>
        <script src="/site/crowd.js?v=15"></script>
        <script src="/site/site.js?v=14"></script>"""


def mast(title: str, sub: str, head: int, low: bool = False, extra: str = "", back: str = "/") -> str:
    """Masthead: the same crowd as the homepage, held on one person."""
    inner = "" if low else f'<div class="title"><h1>{esc(title)}</h1><p>{esc(sub)}</p>{extra}</div>'
    return f"""        <header class="mast{' low' if low else ''}" data-mast data-head="{head}" data-side="R">
            <canvas id="crowd" aria-hidden="true"></canvas>
            <nav class="bar" aria-label="Main"><a class="to" href="{back}">← Back</a><a class="me" href="/">Huy Le Vu</a><a href="/research/">Research</a><a href="/blog/">Blog</a><a href="/cv/">CV</a><button id="theme" type="button">Dark</button></nav>
            {inner}
        </header>"""


def coauthors_html(coauthors: list[dict[str, object]]) -> str:
    if not coauthors:
        return ""
    names = []
    for author in coauthors:
        name = esc(author.get("name"))
        url = author.get("url")
        names.append(f'<a href="{esc(url)}">{name}</a>' if url else name)
    return "with " + ", ".join(names)


def paper_html(paper: dict[str, object]) -> str:
    title = esc(paper.get("title"))
    url = paper.get("url")
    title_html = f'<a href="{esc(url)}">{title}</a>' if url else f"<span>{title}</span>"
    details = []
    coauthors = coauthors_html(paper.get("coauthors", []))
    if coauthors:
        details.append(coauthors)
    if paper.get("note"):
        details.append(esc(paper["note"]))
    journal = esc(paper.get("journal"))
    if journal:
        publication = f'<span class="journal">{journal}</span>'
        if paper.get("volume"):
            publication += f", {esc(paper['volume'])}"
        if paper.get("date"):
            publication += f", {esc(paper['date'])}"
        details.append(publication + ".")

    abstract = ""
    if paper.get("abstract"):
        abstract = f"""
                <div class="abstract-row">
                    <button type="button" class="abstract-toggle" aria-expanded="false">+ Abstract</button>
                    <div class="abstract-content"><p>{esc(paper['abstract'])}</p></div>
                </div>"""
    return f"""            <article class="paper-item">
                {title_html}
                <div class="paper-details">{'<br>'.join(details)}</div>{abstract}
            </article>"""


def book_html(book: dict[str, object]) -> str:
    title = esc(book.get("title"))
    url = book.get("url")
    title_html = f'<a href="{esc(url)}">{title}</a>' if url else f"<span>{title}</span>"
    return f"""            <article class="paper-item">
                {title_html}
                <div class="paper-details">{book.get('description', '')}</div>
            </article>"""


def project_html(project: dict[str, object]) -> str:
    items = []
    for item in project.get("items", []):
        content = item.get("description") or item.get("abstract")
        indicator = '<span class="toggle-indicator" aria-hidden="true">▼</span>' if content else ""
        toggle_class = " project-toggle" if content else ""
        toggle_attrs = ' role="button" tabindex="0" aria-expanded="false"' if content else ""
        desc = ""
        if content:
            desc = f'<div class="project-desc-content"><p>{esc(content)}</p></div>'
        items.append(
            f'<div class="project-entry"><p class="project-item{toggle_class}"{toggle_attrs}>'
            f'<span class="project-year">{esc(item.get("year"))}:</span> '
            f'{esc(item.get("title"))}{indicator}</p>{desc}</div>'
        )
    return f"""            <article class="paper-item">
                <a class="project-org-link" href="{esc(project.get('org_url'))}">{esc(project.get('organization'))}</a>
                <div class="paper-details">{''.join(items)}</div>
            </article>"""


def build_research() -> None:
    data = json.loads((ROOT / "research/research.json").read_text())
    sections = [
        ("Selected Papers", data.get("selected_papers", []), paper_html),
        ("Working Papers", data.get("working_papers", []), paper_html),
        ("Selected Work in Progress", data.get("work_in_progress", []), paper_html),
        ("Books", data.get("books", []), book_html),
        ("Other Projects", data.get("projects", []), project_html),
    ]
    section_html = "\n".join(
        f"""        <section>
            <h2>{esc(heading)}</h2>
            <div class="papers-list">\n{chr(10).join(renderer(item) for item in items)}\n            </div>
        </section>"""
        for heading, items, renderer in sections
    )
    listed_papers = data.get("selected_papers", []) + data.get("working_papers", [])
    schema = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": "Research by Huy Le Vu",
        "url": f"{BASE_URL}/research/",
        "about": {"@id": AUTHOR_ID},
        "mainEntity": {
            "@type": "ItemList",
            "itemListElement": [
                {
                    "@type": "ScholarlyArticle",
                    "position": index,
                    "name": paper.get("title"),
                    **({"url": paper["url"]} if paper.get("url") else {}),
                    "author": {"@id": AUTHOR_ID},
                }
                for index, paper in enumerate(listed_papers, start=1)
            ],
        },
    }
    description = "Publications, working papers, books, and applied economics projects by Huy Le Vu."
    output = f"""<!DOCTYPE html>
<html lang="en">
    <head>
{page_head(title='Research — Huy Le Vu', description=description, canonical=f'{BASE_URL}/research/')}
        <script type="application/ld+json">
{json_ld(schema)}
        </script>
    </head>
    <body class="site">
{mast("Research", "Papers, working papers, books and projects in applied and development economics.", 29)}
        <main class="sheet">
{section_html}
        </main>
{END}
    </body>
</html>
"""
    write_output(ROOT / "research/index.html", output)


def cv_rows(rows: list[dict[str, str]]) -> str:
    out = []
    for row in rows:
        what = f"<strong>{esc(row['what'])}</strong>" if row.get("what") else ""
        where = f"<span>{esc(row['where'])}</span>" if row.get("where") else ""
        note = f"<span>{esc(row['note'])}</span>" if row.get("note") else ""
        out.append(f'<li><span class="when">{esc(row.get("year"))}</span><div>{what}{where}{note}</div></li>')
    return '<ul class="cv-rows">' + "".join(out) + "</ul>"


def build_cv() -> None:
    cv = json.loads((ROOT / "cv/cv.json").read_text())
    papers = json.loads((ROOT / "research/research.json").read_text())

    def listed(key: str) -> str:
        # abstracts live on the research page
        return "".join(paper_html({k: v for k, v in p.items() if k != "abstract"}) for p in papers.get(key, []))

    books = "".join(book_html(b) for b in papers.get("books", []))
    pdf = '<a class="get" href="/docs/cv/CV_HuyLeVu.pdf" download>Download PDF</a>'
    blocks = [
        ("Research interests", f"<p>{esc(cv['interests'])}</p>"),
        ("Education", cv_rows(cv["education"])),
        ("Experience", cv_rows(cv["experience"])),
        ("Publications", listed("selected_papers")),
        ("Working papers", listed("working_papers")),
        ("Work in progress", listed("work_in_progress")),
        ("Books and translations", books),
        ("Selected projects", cv_rows(cv["projects"])),
        ("Awards", cv_rows(cv["awards"])),
        ("Conferences", cv_rows(cv["conferences"])),
        ("Teaching and service", cv_rows(cv["service"])),
        ("Skills and languages", cv_rows(cv["skills"])),
    ]
    sections = "\n".join(f"        <section><h2>{esc(h)}</h2><div>{body}</div></section>" for h, body in blocks)
    schema = {"@context": "https://schema.org", "@type": "ProfilePage", "name": "CV of Huy Le Vu", "url": f"{BASE_URL}/cv/", "mainEntity": {"@id": AUTHOR_ID, "@type": "Person", "name": "Huy Le Vu"}}
    output = f"""<!DOCTYPE html>
<html lang="en">
    <head>
{page_head(title='CV — Huy Le Vu', description='Curriculum vitae of Huy Le Vu: education, experience, publications and projects in applied and development economics.', canonical=f'{BASE_URL}/cv/')}
        <script type="application/ld+json">
{json_ld(schema)}
        </script>
    </head>
    <body class="site">
{mast("Curriculum vitae", f"Updated {cv['updated']}", 18, extra=f'<p>{pdf}</p>')}
        <main class="sheet cv">
{sections}
            <p class="cv-end">{pdf}</p>
        </main>
{END}
    </body>
</html>
"""
    write_output(ROOT / "cv/index.html", output)


def simple_page(path: str, title: str, sub: str, description: str, head: int, body: str, extra: str = "") -> None:
    output = f"""<!DOCTYPE html>
<html lang="en">
    <head>
{page_head(title=f'{title} — Huy Le Vu', description=description, canonical=f'{BASE_URL}/{path}/')}
    </head>
    <body class="site">
{mast(title, sub, head, back="/#builds")}
        <main class="sheet wide">
{body}
        </main>
{END}{extra}
    </body>
</html>
"""
    write_output(ROOT / path / "index.html", output)


def build_galleries() -> None:
    script = '\n        <script src="/site/gallery.js?v=1"></script>'

    def grid(rows: list[dict[str, object]], prompt: bool) -> str:
        out = []
        for row in rows:
            images = row["images"]
            more = f'<span class="more">{len(images)} images</span>' if len(images) > 1 else ""
            data = esc(json.dumps([{"src": i["src"], "alt": i["alt"]} for i in images], ensure_ascii=False))
            caption = f'<p class="full" hidden>{esc(row["text"])}</p>' if prompt else f'<p class="full">{esc(row["text"])}</p>'
            out.append(f"""            <figure class="shot"{' data-prompt' if prompt else ''} data-images="{data}">
                <button type="button" aria-label="Open {esc(row['title'])}"><img src="{esc(images[0]['thumb'])}" alt="{esc(images[0]['alt'])}" loading="lazy">{more}</button>
                <figcaption><h2>{esc(row['title'])}</h2>{caption}</figcaption>
            </figure>""")
        return '            <div class="shots">\n' + "\n".join(out) + "\n            </div>"

    maps = json.loads((ROOT / "other/map/maps.json").read_text())
    simple_page("other/map", "Maps", "Maps of Vietnam, and a few favourites from elsewhere.", "Maps of Vietnam and elsewhere collected by Huy Le Vu.", 21, grid(maps, False), script)
    prompts = json.loads((ROOT / "other/prompt/prompts.json").read_text())
    simple_page("other/prompt", "Prompt gallery", "Images made with AI. Open one to read and copy its prompt.", "Images made with AI, with the prompts behind them, collected by Huy Le Vu.", 25, grid(prompts, True), script)
    rows = []
    for app in json.loads((ROOT / "other/app/apps.json").read_text()):
        name = f'<a href="{esc(app["url"])}">{esc(app["name"])}</a>' if app["url"] else esc(app["name"])
        shots = "".join(f'<img src="{esc(i["src"])}" alt="{esc(i["alt"])}" loading="lazy">' for i in app["images"])
        rows.append(f'            <article class="tool"><h2>{name}</h2><div><p>{esc(app["text"])}</p>{f"<div class=screens>{shots}</div>" if shots else ""}</div></article>')
    simple_page("other/app", "Apps", "Research tools, trackers and a few side projects.", "Apps and interactive research tools by Huy Le Vu.", 26, "\n".join(rows))


STORIES = {
    "tobacco": ("Asking 414 shops — Huy Le Vu", "What a pack of cigarettes cost in Vietnam before a new tax: a survey of 414 shops in Hanoi and Ho Chi Minh City, told in pictures and maps."),
    "asean": ("When people stop moving — Huy Le Vu", "What happened to the exports of ten Southeast Asian countries during the COVID-19 pandemic, and which government measures went with more trade, told in pictures and maps."),
    "vietnam": ("Vietnam in lines — Huy Le Vu", "Elevation, typhoons, dams, wind turbines, earthquakes, places of worship, four seasons of temperature and rain, and air quality since 1998 in Vietnam, drawn as lines."),
    "grid": ("Vietnam’s power grid in points — Huy Le Vu", "Hydropower, coal, gas, solar, wind, power lines and substations in Vietnam, one point for each."),
    "cubes": ("Vietnam in cubes — Huy Le Vu", "People, fires, rain, typhoons, rice, coffee, earthquakes, wind power and night lights in Vietnam, one column of cubes for every 10 kilometres, with an open data API."),
}
LINES = ("vietnam", "grid", "cubes")  # line maps: projects/lines.css with ridges.js (vietnam), lines.js (grid) or cubes.css + cubes.js (cubes); data from scripts/build_lines_data.py and scripts/build_vietnam_api.py


def build_projects() -> None:
    """One scroll story per project, text in scripts/pages/. Drafts that are not in the repo yet are skipped."""
    pages = ROOT / "scripts/pages"
    for name, (title, description) in STORIES.items():
        if not (pages / f"{name}.html").exists():
            continue
        body = (pages / f"{name}.html").read_text(encoding="utf-8")
        for part in (pages / name).iterdir() if (pages / name).is_dir() else ():
            body = body.replace("{" + part.name + "}", part.read_text(encoding="utf-8"))
        head = page_head(title=title, description=description, canonical=f"{BASE_URL}/projects/{name}/")
        head = "\n".join(line for line in head.split("\n") if 'rel="stylesheet"' not in line and "<script>" not in line)
        css, js = ("lines.css?v=8", {"vietnam": "ridges.js?v=8", "grid": "lines.js?v=6", "cubes": "cubes.js?v=6"}[name]) if name in LINES else ("story.css?v=5", "story.js?v=3")
        extra = '\n        <link rel="stylesheet" type="text/css" href="/projects/cubes.css?v=5">' if name == "cubes" else ""
        write_output(ROOT / f"projects/{name}/index.html", f"""<!DOCTYPE html>
<html lang="en">
    <head>
{head}
        <link rel="stylesheet" type="text/css" href="/projects/{css}">{extra}
    </head>
    <body class="{css.split(".")[0]}{" cubes" if extra else ""}">
{body}
        <script src="/projects/{js}"></script>
    </body>
</html>
""")


def strip_first_h1(rendered: str) -> str:
    without_title = re.sub(r"^\s*<h1>.*?</h1>\s*", "\n", rendered, count=1, flags=re.DOTALL)
    return without_title.replace("<h1>", "<h2>").replace("</h1>", "</h2>")


def build_blog() -> list[dict[str, object]]:
    posts = json.loads((ROOT / "blog/posts.json").read_text())
    for post in posts:
        source = ROOT / str(post["path"]).lstrip("/")
        body = strip_first_h1(markdown(source.read_text()))
        canonical = f"{BASE_URL}/blog/posts/{quote(str(post['slug']))}/"
        schema = {
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            "headline": post["title"],
            "description": post["summary"],
            "datePublished": post["date"],
            "dateModified": post["date"],
            "mainEntityOfPage": canonical,
            "author": {"@id": AUTHOR_ID, "@type": "Person", "name": "Huy Le Vu"},
        }
        output = f"""<!DOCTYPE html>
<html lang="en">
    <head>
{page_head(title=f"{post['title']} — Huy Le Vu", description=str(post['summary']), canonical=canonical, page_type='article')}
        <meta property="article:published_time" content="{esc(post['date'])}">
        <script type="application/ld+json">
{json_ld(schema)}
        </script>
    </head>
    <body class="site">
{mast("", "", 27, low=True, back="/blog/")}
        <main class="prose">
            <article>
                <h1 class="post-h1">{esc(post['title'])}</h1>
                <time class="post-date" datetime="{esc(post['date'])}">{nice_date(post['date'])}</time>
                <div class="post-content">{body}</div>
            </article>
            <nav class="post-nav" aria-label="Blog navigation"><a href="/blog/">All notes</a></nav>
        </main>
{END}
    </body>
</html>
"""
        target = ROOT / "blog/posts" / str(post["slug"]) / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        write_output(target, output)

    topics = [
        ("favourite-paper", "Favourite papers"),
        ("tool", "Tools"),
        ("economic", "Economics"),
        ("tip", "Tips"),
        ("econometric", "Econometrics"),
    ]
    entries = "\n".join(f"""            <article class="entry" data-topic="{esc(p['topic'])}">
                <time datetime="{esc(p['date'])}">{nice_date(p['date'])}</time>
                <div><h2><a href="/blog/posts/{esc(p['slug'])}/">{esc(p['title'])}</a></h2><p>{esc(p['summary'])}</p></div>
            </article>""" for p in sorted(posts, key=lambda p: str(p["date"]), reverse=True))
    description = "Notes by Huy Le Vu on applied economics, econometrics, research workflows, and writing tools."
    blog_schema = {
        "@context": "https://schema.org",
        "@type": "Blog",
        "name": "Huy Le Vu — Blog",
        "url": f"{BASE_URL}/blog/",
        "author": {"@id": AUTHOR_ID},
        "blogPost": [{"@type": "BlogPosting", "headline": p["title"], "url": f"{BASE_URL}/blog/posts/{p['slug']}/"} for p in posts],
    }
    blog_index = f"""<!DOCTYPE html>
<html lang="en">
    <head>
{page_head(title='Blog — Huy Le Vu', description=description, canonical=f'{BASE_URL}/blog/')}
        <script type="application/ld+json">
{json_ld(blog_schema)}
        </script>
    </head>
    <body class="site">
{mast("Notes", "On econometrics, research workflows and papers I like.", 27)}
        <main class="sheet">
            <div class="filters" role="group" aria-label="Filter notes by topic">
                <button class="filter-chip active" type="button" aria-pressed="true" data-topic="all">All</button>
                {''.join(f'<button class="filter-chip" type="button" aria-pressed="false" data-topic="{topic}">{label}</button>' for topic, label in topics)}
            </div>
{entries}
        </main>
{END}
    </body>
</html>
"""
    write_output(ROOT / "blog/index.html", blog_index)

    legacy = """<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta name="robots" content="noindex,follow">
        <title>Blog post moved — Huy Le Vu</title>
        <link rel="stylesheet" href="/style.css?v=20261223">
    </head>
    <body>
        <main class="main-wrapper"><div class="main-col"><h1>Blog post moved</h1><p id="message">Redirecting to the current post URL…</p></div></main>
        <script>
        (function() {
            var slug = new URLSearchParams(window.location.search).get('slug');
            if (slug && /^[a-z0-9_-]+$/i.test(slug)) {
                window.location.replace('/blog/posts/' + encodeURIComponent(slug) + '/');
            } else {
                document.getElementById('message').innerHTML = '<a href="/blog/">Browse all blog posts</a>';
            }
        })();
        </script>
    </body>
</html>
"""
    write_output(ROOT / "blog/post.html", legacy)
    return posts


def build_sitemap(posts: list[dict[str, object]]) -> None:
    paths = [
        "/",
        "/research/",
        "/cv/",
        "/blog/",
        *(f"/blog/posts/{post['slug']}/" for post in posts),
        "/projects/vietnam/",
        "/projects/tobacco/",
        "/projects/asean/",
        "/projects/cubes/",
        "/projects/grid/",
        "/other/ai-mind/",
        "/other/ai-mind/hub.html",
        "/other/ai-mind/studio/",
        "/other/ai-mind/studio/research-data/",
        "/other/map/",
        "/other/app/",
        "/other/prompt/",
        "/other/energy-checking/",
        "/other/research-experts/",
        "/other/bookshelf/",
        "/other/x-reposts/",
    ]
    urls = "\n".join(f"    <url><loc>{BASE_URL}{esc(path)}</loc></url>" for path in paths)
    sitemap = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
{urls}
</urlset>
"""
    write_output(ROOT / "sitemap.xml", sitemap)


if __name__ == "__main__":
    build_research()
    build_cv()
    build_galleries()
    build_projects()
    blog_posts = build_blog()
    build_sitemap(blog_posts)
