"""Builds public/templates/rooster-call-sheet-template.docx, the starter Word
template offered on Production -> Call sheets. Run once with python-docx:
    python3 scripts/make-call-sheet-template.py
The team restyles it in Word or Google Docs and uploads their own version."""
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor, Cm

INK = RGBColor(0x1C, 0x1B, 0x19)
STONE = RGBColor(0x6E, 0x68, 0x5E)

doc = Document()
for section in doc.sections:
    section.top_margin = section.bottom_margin = Cm(1.6)
    section.left_margin = section.right_margin = Cm(1.8)
style = doc.styles["Normal"]
style.font.name = "Arial"
style.font.size = Pt(10)
style.font.color.rgb = INK


def shade(cell, hex_fill):
    props = cell._tc.get_or_add_tcPr()
    fill = OxmlElement("w:shd")
    fill.set(qn("w:val"), "clear")
    fill.set(qn("w:color"), "auto")
    fill.set(qn("w:fill"), hex_fill)
    props.append(fill)


def heading(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(4)
    run = p.add_run(text.upper())
    run.bold = True
    run.font.size = Pt(9)
    run.font.color.rgb = STONE


def pairs(rows):
    table = doc.add_table(rows=0, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    for label, value in rows:
        cells = table.add_row().cells
        cells[0].width = Cm(4.2)
        cells[1].width = Cm(13)
        r = cells[0].paragraphs[0].add_run(label)
        r.bold = True
        cells[1].paragraphs[0].add_run(value)


# Header band
band = doc.add_table(rows=1, cols=1)
cell = band.rows[0].cells[0]
shade(cell, "1C1B19")
p = cell.paragraphs[0]
r = p.add_run("CALL SHEET  ")
r.bold = True
r.font.size = Pt(18)
r.font.color.rgb = RGBColor(0xEF, 0xE7, 0xD6)
r = p.add_run("v{{Version}}")
r.font.size = Pt(11)
r.font.color.rgb = RGBColor(0xA5, 0x9E, 0x90)
p2 = cell.add_paragraph()
r = p2.add_run("{{Project}} for {{Client}}")
r.bold = True
r.font.size = Pt(12)
r.font.color.rgb = RGBColor(0xEF, 0xE7, 0xD6)
p3 = cell.add_paragraph()
r = p3.add_run("Day {{Day}} · {{Date}}")
r.font.color.rgb = RGBColor(0xA5, 0x9E, 0x90)

heading("Times")
pairs([("Crew call", "{{Call time}}"), ("First shot", "{{First shot}}"), ("Lunch", "{{Lunch}}"), ("Estimated wrap", "{{Wrap}}")])

heading("Location")
pairs([
    ("Location", "{{Location}}"),
    ("Address", "{{Address}}"),
    ("Map", "{{Map link}}"),
    ("what3words", "{{what3words}}"),
    ("Parking", "{{Parking}}"),
    ("Report to", "{{Report to}}"),
    ("Site contact", "{{Site contact}}"),
    ("Site rules", "{{Site rules}}"),
    ("Nearest A&E", "{{Nearest A&E}}"),
])

heading("Weather")
pairs([("Forecast", "{{Weather}}"), ("Sunrise / sunset", "{{Sunrise}} / {{Sunset}}"), ("Golden hour", "{{Golden hour}}"), ("What to wear", "{{What to wear}}")])

heading("Running order")
sched = doc.add_table(rows=1, cols=2)
sched.style = "Table Grid"
hdr = sched.rows[0].cells
for i, text in enumerate(["Time", "What"]):
    shade(hdr[i], "EFE7D6")
    hdr[i].paragraphs[0].add_run(text).bold = True
row = sched.add_row().cells
row[0].paragraphs[0].add_run("{{#Schedule}}{{Time}}")
row[1].paragraphs[0].add_run("{{Item}}{{/Schedule}}")

heading("Crew")
crew = doc.add_table(rows=1, cols=3)
crew.style = "Table Grid"
hdr = crew.rows[0].cells
for i, text in enumerate(["Role", "Name", "Phone"]):
    shade(hdr[i], "EFE7D6")
    hdr[i].paragraphs[0].add_run(text).bold = True
row = crew.add_row().cells
row[0].paragraphs[0].add_run("{{#Crew table}}{{Role}}")
row[1].paragraphs[0].add_run("{{Name}}")
row[2].paragraphs[0].add_run("{{Phone}}{{/Crew table}}")
pairs([("Producer on the day", "{{Producer}}, {{Producer phone}}")])

heading("Notes and safety")
doc.add_paragraph("{{Notes}}")

foot = doc.add_paragraph()
foot.paragraph_format.space_before = Pt(14)
r = foot.add_run("Please confirm you've read this in your jobs on the hub. No rates or budgets appear on call sheets.")
r.font.size = Pt(8)
r.font.color.rgb = STONE

doc.save("public/templates/rooster-call-sheet-template.docx")
print("saved")
