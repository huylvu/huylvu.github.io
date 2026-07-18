#!/usr/bin/env python3
"""Build crawlable research, blog, and sitemap pages for GitHub Pages."""

from __future__ import annotations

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


def json_ld(data: dict[str, object]) -> str:
    return json.dumps(data, ensure_ascii=False, indent=2).replace("</", "<\\/")


def write_output(path: Path, content: str) -> None:
    normalized = "\n".join(line.rstrip() for line in content.splitlines()) + "\n"
    path.write_text(normalized)


def page_head(*, title: str, description: str, canonical: str, page_type: str = "website") -> str:
    image = f"{BASE_URL}/avt.jpg"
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
        <title>{esc(title)}</title>
        <link rel="icon" type="image/jpeg" href="/avt.jpg">
        <link rel="stylesheet" type="text/css" href="/style.css?v=20260718">"""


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
        desc = ""
        if content:
            desc = f'<div class="project-desc-content"><p>{esc(content)}</p></div>'
        items.append(
            f'<div class="project-entry"><p class="project-item{toggle_class}">'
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
        f"""        <section class="papers-block">
            <h2 class="papers-title">{esc(heading)}</h2>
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
        <style>
            body {{ margin: 0; padding: 0; }}
            .main-wrapper {{ max-width: 900px; margin: 0 auto; padding: 2rem 1.5rem; }}
            .main-col {{ max-width: 100%; width: 100%; }}
            .project-entry {{ margin-bottom: 0.5rem; }}
            .project-item {{ margin-bottom: 0.2rem; }}
            .project-toggle {{ cursor: pointer; }}
            .toggle-indicator {{ display: inline-block; margin-left: 4px; font-size: 0.75em; color: #888; transition: transform 0.3s ease; }}
            .project-desc-content {{ max-height: 0; overflow: hidden; opacity: 0; transition: max-height 0.4s ease, opacity 0.4s ease; margin-left: 1.2rem; font-size: 0.95rem; color: var(--text-muted, #444); text-align: justify; }}
            .project-desc-content p {{ margin: 0.3rem 0 0.5rem; }}
        </style>
    </head>
    <body>
        <main class="main-wrapper">
            <div class="main-col">
                <p><a href="/">&larr; Back to homepage</a></p>
                <h1 class="papers-title">Research</h1>
{section_html}
            </div>
        </main>
        <script>
        (function() {{
            document.querySelectorAll('.abstract-toggle').forEach(function(toggle) {{
                toggle.addEventListener('click', function() {{
                    var content = this.closest('.abstract-row').querySelector('.abstract-content');
                    var expanded = this.getAttribute('aria-expanded') === 'true';
                    this.textContent = expanded ? '+ Abstract' : '\u2212 Abstract';
                    this.setAttribute('aria-expanded', String(!expanded));
                    content.classList.toggle('open', !expanded);
                    content.style.maxHeight = expanded ? null : content.scrollHeight + 'px';
                }});
            }});
            document.querySelectorAll('.project-toggle').forEach(function(toggle) {{
                toggle.addEventListener('click', function() {{
                    var content = this.nextElementSibling;
                    var indicator = this.querySelector('.toggle-indicator');
                    var open = content.classList.toggle('open');
                    content.style.maxHeight = open ? content.scrollHeight + 'px' : '0px';
                    content.style.opacity = open ? '1' : '0';
                    if (indicator) indicator.style.transform = open ? 'rotate(180deg)' : 'rotate(0deg)';
                }});
            }});
        }})();
        </script>
    </body>
</html>
"""
    write_output(ROOT / "research/index.html", output)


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
    <body>
        <main class="main-wrapper">
            <div class="main-col">
                <article class="papers-block">
                    <header class="post-header">
                        <h1 class="papers-title">{esc(post['title'])}</h1>
                        <div class="post-meta"><time datetime="{esc(post['date'])}">{esc(post['date'])}</time></div>
                    </header>
                    <div class="post-content">{body}</div>
                    <nav class="back-row" aria-label="Blog navigation">
                        <a class="back-link" href="/blog/">&larr; Back to blog</a>
                        <a class="back-link" href="/">Back to homepage</a>
                    </nav>
                </article>
            </div>
        </main>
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
    sections = []
    for topic, label in topics:
        cards = []
        for post in sorted((p for p in posts if p.get("topic") == topic), key=lambda p: str(p["date"]), reverse=True):
            cards.append(f"""                <article class="post-card">
                    <h3 class="post-title"><a href="/blog/posts/{esc(post['slug'])}/">{esc(post['title'])}</a></h3>
                    <div class="post-meta"><time datetime="{esc(post['date'])}">{esc(post['date'])}</time></div>
                    <p class="post-summary">{esc(post['summary'])}</p>
                </article>""")
        if cards:
            sections.append(f"""            <section class="papers-block blog-topic" data-topic="{topic}">
                <h2 class="papers-title">{label}</h2>
{chr(10).join(cards)}
            </section>""")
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
    <body>
        <main class="main-wrapper">
            <div class="main-col">
                <p><a href="/">&larr; Back to homepage</a></p>
                <h1 class="papers-title">Blog</h1>
                <p>Notes on applied economics, econometrics, research workflows, and writing tools.</p>
                <nav id="filter-bar" class="filter-bar" aria-label="Filter posts by topic">
                    <button class="filter-chip active" type="button" data-topic="all">All</button>
                    {''.join(f'<button class="filter-chip" type="button" data-topic="{topic}">{label}</button>' for topic, label in topics)}
                </nav>
{chr(10).join(sections)}
            </div>
        </main>
        <script>
        (function() {{
            var buttons = document.querySelectorAll('.filter-chip');
            var sections = document.querySelectorAll('.blog-topic');
            buttons.forEach(function(button) {{
                button.addEventListener('click', function() {{
                    var topic = this.getAttribute('data-topic');
                    buttons.forEach(function(item) {{ item.classList.toggle('active', item === button); }});
                    sections.forEach(function(section) {{
                        section.hidden = topic !== 'all' && section.getAttribute('data-topic') !== topic;
                    }});
                }});
            }});
        }})();
        </script>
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
        <link rel="stylesheet" href="/style.css?v=20260718">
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
        "/blog/",
        *(f"/blog/posts/{post['slug']}/" for post in posts),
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
    blog_posts = build_blog()
    build_sitemap(blog_posts)
