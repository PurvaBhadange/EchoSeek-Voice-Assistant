"""Turn alternate inputs into plain text before the existing chunker runs."""

import re
import subprocess
from html import unescape
from html.parser import HTMLParser
from time import monotonic

import httpx


class PageText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hidden = 0
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "template", "noscript"}:
            self.hidden += 1

    def handle_endtag(self, tag):
        if tag in {"script", "style", "template", "noscript"}:
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, data):
        if not self.hidden and data.strip():
            self.parts.append(data.strip())


def webpage(url, hosts):
    # Only explicitly trusted public sites, no redirects, cookies or proxy credentials.
    if (
        not url
        or url.scheme != "https"
        or url.host not in hosts
        or url.port != 443
        or url.username
        or url.password
    ):
        raise ValueError("Choose an approved HTTPS website or paste the page text.")
    try:
        with httpx.stream(
            "GET",
            str(url),
            headers={"Accept-Encoding": "identity"},
            timeout=6,
            trust_env=False,
            follow_redirects=False,
        ) as r:
            if (
                r.status_code != 200
                or r.headers.get("content-type", "").split(";")[0] != "text/html"
            ):
                raise ValueError("Provide a direct link to an HTML page.")
            raw = bytearray()
            start = monotonic()
            for block in r.iter_raw():
                raw.extend(block)
                if len(raw) > 2_000_000 or monotonic() - start > 12:
                    raise ValueError("Page exceeds the download limit.")
            parser = PageText()
            parser.feed(raw.decode(r.encoding or "utf-8", errors="replace"))
            parser.close()
            return " ".join(parser.parts)
    except (httpx.HTTPError, LookupError, AssertionError):
        raise ValueError("Could not read this page. Paste its text instead.") from None


def captions(text):
    lines = []
    for line in text.splitlines():
        line = line.strip()
        if (
            not line
            or line.isdecimal()
            or "-->" in line
            or line.startswith(("WEBVTT", "Kind:", "Language:", "NOTE "))
        ):
            continue
        line = unescape(re.sub(r"<[^>]+>", "", line)).strip()
        if line and (not lines or line != lines[-1]):
            lines.append(line)
    return "\n".join(lines)


def ocr(raw, page=None):
    # No user-controlled filenames or command arguments. Limit raster resolution and runtime.
    if page is not None:
        raw = subprocess.run(
            [
                "pdftoppm",
                "-f",
                str(page),
                "-l",
                str(page),
                "-scale-to",
                "1800",
                "-singlefile",
                "-png",
                "-",
            ],
            input=raw,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=5,
            check=True,
        ).stdout
    if not raw.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff")):
        raise ValueError("Expected a PNG or JPEG image")
    return (
        subprocess.run(
            ["tesseract", "stdin", "stdout", "-l", "eng+hin"],
            input=raw,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=8,
            check=True,
        )
        .stdout.decode()
        .strip()
    )
