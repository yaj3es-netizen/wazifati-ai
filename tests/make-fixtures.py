"""Generate DOCX CV fixtures (EN + AR) from the text CVs with python-docx."""
import os
from docx import Document
from docx.shared import Pt
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures")
for lang in ("en", "ar"):
    doc = Document()
    for line in open(os.path.join(here, f"cv-{lang}.txt"), encoding="utf-8").read().split("\n"):
        p = doc.add_paragraph(line)
        if lang == "ar":
            p.paragraph_format.alignment = 2
    doc.save(os.path.join(here, f"cv-{lang}.docx"))
print("docx ok")
