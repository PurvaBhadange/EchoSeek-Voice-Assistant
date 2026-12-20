"""Bound supported formats, archive expansion and extracted text."""

import csv
import json
import zipfile
from io import BytesIO, StringIO
from pathlib import Path

from app.core.imports import captions, ocr

MAX_CHARS = 100_000
FORMATS = {
    ".vtt",
    ".srt",
    ".png",
    ".jpg",
    ".jpeg",
    ".txt",
    ".md",
    ".pdf",
    ".docx",
    ".csv",
    ".tsv",
    ".json",
    ".xlsx",
}


def _join(lines):
    parts = []
    length = 0
    for line in lines:
        length += len(line) + 1
        if length > MAX_CHARS:
            raise ValueError("Extracted text is too large")
        parts.append(line)
    return "\n".join(parts)


def _rows(rows):
    for row in rows:
        yield " | ".join(str(cell) if cell is not None else "" for cell in row)


def _extract(ext, raw):
    if ext in {".docx", ".xlsx"}:
        with zipfile.ZipFile(BytesIO(raw)) as archive:
            entries = archive.infolist()
            if len(entries) > 1000 or sum(item.file_size for item in entries) > 16 * 1024**2:
                raise ValueError("Office archive exceeds the extraction limit")
    if ext in {".png", ".jpg", ".jpeg"}:
        return ocr(raw)
    if ext == ".pdf":
        from pypdf import PdfReader

        reader = PdfReader(BytesIO(raw))
        if reader.is_encrypted or len(reader.pages) > 100:
            raise ValueError("Provide an unencrypted PDF with at most 100 pages")
        pages = []
        scans = 0
        for page_no, p in enumerate(reader.pages, 1):
            value = p.extract_text() or ""
            if not value.strip() and p.get("/Resources") and p["/Resources"].get("/XObject"):
                scans += 1
                if scans > 3:
                    raise ValueError("Split scanned PDFs into up to three scanned pages per upload")
                value = ocr(raw, page_no)
            pages.append(value)
        return _join(pages)
    if ext == ".docx":
        from docx import Document

        doc = Document(BytesIO(raw))
        return _join(
            [p.text for p in doc.paragraphs]
            + [cell.text for table in doc.tables for row in table.rows for cell in row.cells]
        )
    if ext == ".xlsx":
        from openpyxl import load_workbook

        book = load_workbook(BytesIO(raw), read_only=True, data_only=True, keep_links=False)
        try:
            return _join(line for sheet in book for line in _rows(sheet.values))
        finally:
            book.close()
    text = raw.decode("utf-8-sig")
    if ext in {".srt", ".vtt"}:
        return captions(text)
    if ext == ".json":
        return json.dumps(json.loads(text), ensure_ascii=False)
    if ext in {".csv", ".tsv"}:
        return _join(_rows(csv.reader(StringIO(text), delimiter="," if ext == ".csv" else "\t")))
    return text


def extract_text_from_file_bytes(filename, raw):
    ext = Path(filename or "").suffix.lower()
    if ext not in FORMATS:
        raise ValueError("Unsupported file format")
    try:
        text = _extract(ext, raw).strip()
    except FileNotFoundError:
        raise ValueError("OCR requires Tesseract and Poppler on the server.") from None
    except Exception as exc:
        raise ValueError(
            "Could not read this document. Check its format, size and encoding."
        ) from exc
    if not text or "\x00" in text or len(text) > MAX_CHARS:
        raise ValueError("Provide readable text up to 100,000 characters. Scans require OCR.")
    return text
