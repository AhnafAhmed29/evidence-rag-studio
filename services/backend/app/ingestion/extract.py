"""Run parsers in a separate process. This module never reads credentials or databases."""

import argparse
import io
import json
import os
import re
import sys
import textwrap
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup
from PIL import Image, ImageDraw, ImageFont, ImageOps

Image.MAX_IMAGE_PIXELS = 25_000_000


def source_font() -> Any:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        "C:/Windows/Fonts/consola.ttf",
        "/System/Library/Fonts/Menlo.ttc",
    ]
    for filename in candidates:
        if Path(filename).exists():
            return ImageFont.truetype(filename, 17)
    return ImageFont.load_default(size=17)


def rotate_box(box: list[float], rotation: int) -> list[float]:
    x0, y0, x1, y1 = box
    if rotation == 90:
        return [1 - y1, x0, 1 - y0, x1]
    if rotation == 180:
        return [1 - x1, 1 - y1, 1 - x0, 1 - y0]
    if rotation == 270:
        return [y0, 1 - x1, y1, 1 - x0]
    return box


def rotate_image(image: Image.Image, rotation: int) -> Image.Image:
    transforms = {
        90: Image.Transpose.ROTATE_270,
        180: Image.Transpose.ROTATE_180,
        270: Image.Transpose.ROTATE_90,
    }
    return image.transpose(transforms[rotation]) if rotation in transforms else image


def ocr(image: Image.Image, language: str, command: str) -> tuple[str, list[dict[str, Any]]]:
    import pytesseract

    if command:
        pytesseract.pytesseract.tesseract_cmd = command
    try:
        data = pytesseract.image_to_data(
            image,
            lang=language,
            output_type=pytesseract.Output.DICT,
            timeout=20,
        )
    except pytesseract.TesseractNotFoundError as exc:
        raise ValueError(
            "OCR requires Tesseract. Install it and set ERS_TESSERACT_CMD, then retry."
        ) from exc
    words: list[str] = []
    spans: list[dict[str, Any]] = []
    offset = 0
    for i, value in enumerate(data["text"]):
        word = str(value).strip()
        if not word or float(data["conf"][i]) < 0:
            continue
        if words:
            offset += 1
        x, y, w, h = (float(data[k][i]) for k in ("left", "top", "width", "height"))
        spans.append(
            {
                "start": offset,
                "end": offset + len(word),
                "box": [
                    x / image.width,
                    y / image.height,
                    (x + w) / image.width,
                    (y + h) / image.height,
                ],
            }
        )
        words.append(word)
        offset += len(word)
    return " ".join(words), spans


def pdf_native(page: Any, rotation: int) -> tuple[str, list[dict[str, Any]]]:
    width, height = page.get_size()
    textpage = page.get_textpage()
    words: list[str] = []
    spans: list[dict[str, Any]] = []
    letters: list[str] = []
    boxes: list[list[float]] = []
    offset = 0

    def finish() -> None:
        nonlocal offset
        if not letters:
            return
        word = "".join(letters)
        if words:
            offset += 1
        if boxes:
            box = [
                min(b[0] for b in boxes),
                min(b[1] for b in boxes),
                max(b[2] for b in boxes),
                max(b[3] for b in boxes),
            ]
            spans.append(
                {"start": offset, "end": offset + len(word), "box": rotate_box(box, rotation)}
            )
        words.append(word)
        offset += len(word)
        letters.clear()
        boxes.clear()

    for index in range(textpage.count_chars()):
        char = textpage.get_text_range(index, 1)
        if not char or char.isspace():
            finish()
            continue
        letters.append(char)
        left, bottom, right, top = textpage.get_charbox(index)
        box = [left / width, 1 - top / height, right / width, 1 - bottom / height]
        boxes.append([max(0.0, min(1.0, float(v))) for v in box])
    finish()
    textpage.close()
    return " ".join(words), spans


def pdf_pages(data: bytes, maximum: int, language: str, command: str) -> list[dict[str, Any]]:
    import pypdfium2 as pdfium

    pages: list[dict[str, Any]] = []
    with pdfium.PdfDocument(data) as document:
        if len(document) > maximum:
            raise ValueError(f"This PDF exceeds the {maximum}-page limit.")
        for index in range(len(document)):
            page = document[index]
            rotation = page.get_rotation()
            page.set_rotation(0)
            width, height = page.get_size()
            text, spans = pdf_native(page, rotation)
            provenance = "NATIVE_TEXT"
            if len(text.strip()) < 24:
                scale = min(2, 1800 / max(width, height))
                bitmap = page.render(scale=scale)
                image = rotate_image(bitmap.to_pil().convert("RGB"), rotation)
                try:
                    text, spans = ocr(image, language, command)
                    provenance = "OCR" if text.strip() else "OCR_UNAVAILABLE"
                except (ValueError, RuntimeError):
                    # Preserve native words, if any. Another readable page can still be indexed.
                    provenance = "OCR_UNAVAILABLE"
                finally:
                    bitmap.close()
                    image.close()
            if rotation in (90, 270):
                width, height = height, width
            pages.append(
                {
                    "number": index + 1,
                    "width": width,
                    "height": height,
                    "rotation": rotation,
                    "text": text,
                    "spans": spans,
                    "provenance": provenance,
                }
            )
            page.close()
    return pages


def plain_pages(data: bytes, mime: str, maximum: int) -> list[dict[str, Any]]:
    text = data.decode("utf-8-sig")
    if mime == "text/html":
        soup = BeautifulSoup(text, "html.parser")
        for node in soup(["script", "style", "iframe", "svg", "noscript", "template"]):
            node.decompose()
        text = soup.get_text(separator="\n")
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text)
    lines: list[str] = []
    for line in text.splitlines():
        if line.strip():
            lines.extend(textwrap.wrap(line.strip(), width=88, break_long_words=True))
    pages: list[dict[str, Any]] = []
    font = source_font()
    for start in range(0, len(lines), 42):
        current = lines[start : start + 42]
        canonical = "\n".join(current)
        spans = []
        cursor = 0
        for i, line in enumerate(current):
            for word in re.finditer(r"\S+", line):
                x = 65 + font.getlength(line[: word.start()])
                left, top, right, bottom = font.getbbox(word.group())
                spans.append(
                    {
                        "start": cursor + word.start(),
                        "end": cursor + word.end(),
                        "box": [
                            (x + left) / 1000,
                            (80 + i * 28 + top) / 1400,
                            (x + right) / 1000,
                            (80 + i * 28 + bottom) / 1400,
                        ],
                    }
                )
            cursor += len(line) + 1
        pages.append(
            {
                "number": len(pages) + 1,
                "width": 1000,
                "height": 1400,
                "rotation": 0,
                "text": canonical,
                "spans": spans,
                "provenance": "NATIVE_TEXT",
            }
        )
    if len(pages) > maximum:
        raise ValueError(f"This document exceeds the {maximum}-page limit.")
    return pages


def extract(
    data: bytes, mime: str, maximum: int, characters: int, language: str = "eng", command: str = ""
) -> list[dict[str, Any]]:
    if mime == "application/pdf":
        pages = pdf_pages(data, maximum, language, command)
    elif mime.startswith("image/"):
        with Image.open(io.BytesIO(data)) as original:
            image = ImageOps.exif_transpose(original).convert("RGB")
            text, spans = ocr(image, language, command)
            pages = [
                {
                    "number": 1,
                    "width": image.width,
                    "height": image.height,
                    "rotation": 0,
                    "text": text,
                    "spans": spans,
                    "provenance": "OCR",
                }
            ]
    else:
        pages = plain_pages(data, mime, maximum)
    if sum(len(p["text"]) for p in pages) > characters:
        raise ValueError("Extracted text exceeds the configured character limit.")
    if not any(p["text"].strip() for p in pages):
        raise ValueError(
            "No readable text was found. Install Tesseract, check "
            "ERS_TESSERACT_CMD and the OCR language, then retry."
        )
    return pages


def render(data: bytes, mime: str, number: int, page_text: str = "") -> bytes:
    if mime == "application/pdf":
        import pypdfium2 as pdfium

        with pdfium.PdfDocument(data) as document:
            page = document[number - 1]
            rotation = page.get_rotation()
            page.set_rotation(0)
            width, height = page.get_size()
            bitmap = page.render(scale=min(2, 1800 / max(width, height)))
            image = rotate_image(bitmap.to_pil().convert("RGB"), rotation)
            bitmap.close()
            page.close()
    elif mime.startswith("image/"):
        with Image.open(io.BytesIO(data)) as original:
            image = ImageOps.exif_transpose(original).convert("RGB")
            image.thumbnail((1800, 1800))
    else:
        image = Image.new("RGB", (1000, 1400), "#fffefa")
        draw = ImageDraw.Draw(image)
        font = source_font()
        for i, line in enumerate(page_text.splitlines()):
            draw.text((65, 80 + i * 28), line, fill="#222222", font=font)
        draw.text((65, 1320), f"Text source · page {number}", fill="#777777", font=font)
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--mime", required=True)
    parser.add_argument("--max-pages", type=int, default=60)
    parser.add_argument("--characters", type=int, default=500000)
    parser.add_argument("--language", default="eng")
    parser.add_argument("--tesseract", default="")
    parser.add_argument("--render", type=int, default=0)
    parser.add_argument("--page-text", default="")
    parser.add_argument("--output", default="")
    args = parser.parse_args()
    # Linux worker processes get an address-space ceiling; Windows uses the timeout/size caps.
    if os.name == "posix":
        import resource

        resource.setrlimit(resource.RLIMIT_AS, (2_000_000_000, 2_000_000_000))
    try:
        data = Path(args.input).read_bytes()
        if args.render:
            text = Path(args.page_text).read_text("utf-8") if args.page_text else ""
            Path(args.output).write_bytes(render(data, args.mime, args.render, text))
        else:
            result = extract(
                data, args.mime, args.max_pages, args.characters, args.language, args.tesseract
            )
            # JSON escapes preserve Unicode across locale-encoded stdout pipes on Windows.
            print(json.dumps({"pages": result}, ensure_ascii=True))
    except Exception as exc:
        # No document text or parser tracebacks are returned as user-facing errors.
        message = (
            str(exc)
            if isinstance(exc, ValueError)
            else "The document parser could not read this file."
        )
        print(json.dumps({"error": message[:240]}))
        sys.exit(1)


if __name__ == "__main__":
    main()
