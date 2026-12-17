"""Builds public/templates/maverick-call-sheet-template.docx: Maverick Social's
call sheet (layout from the team's existing call sheet) with {{placeholders}}
the hub fills for each shoot day. Run: python3 scripts/make-maverick-call-sheet.py"""
from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

INK, INK_HEX = RGBColor(0x1C, 0x1B, 0x19), "1C1B19"
CREAM, CREAM_HEX = RGBColor(0xEF, 0xE7, 0xD6), "EFE7D6"
STONE = RGBColor(0x6E, 0x68, 0x5E)
SAND = RGBColor(0xA5, 0x9E, 0x90)
FONT = "Figtree"  # Maverick's typeface; Google Docs has it, Word falls back to its default sans.

doc = Document()
sec = doc.sections[0]
sec.orientation = WD_ORIENT.PORTRAIT
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.top_margin = sec.bottom_margin = Cm(0.9)
sec.left_margin = sec.right_margin = Cm(1.1)
normal = doc.styles["Normal"]
normal.font.name = FONT
normal.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
normal.font.size = Pt(8)
normal.font.color.rgb = INK
normal.paragraph_format.space_after = Pt(0)
normal.paragraph_format.space_before = Pt(0)
WIDTH = 18.8


def shade(cell, hex_fill):
    pr = cell._tc.get_or_add_tcPr()
    el = OxmlElement("w:shd")
    el.set(qn("w:val"), "clear"); el.set(qn("w:color"), "auto"); el.set(qn("w:fill"), hex_fill)
    pr.append(el)


def borders(table, color="A59E90", size=4, inside=True):
    tbl_pr = table._tbl.tblPr
    el = OxmlElement("w:tblBorders")
    edges = ["top", "left", "bottom", "right"] + (["insideH", "insideV"] if inside else [])
    for edge in edges:
        b = OxmlElement(f"w:{edge}")
        b.set(qn("w:val"), "single"); b.set(qn("w:sz"), str(size)); b.set(qn("w:color"), color)
        el.append(b)
    tbl_pr.append(el)


def no_borders(table):
    tbl_pr = table._tbl.tblPr
    el = OxmlElement("w:tblBorders")
    for edge in ["top", "left", "bottom", "right", "insideH", "insideV"]:
        b = OxmlElement(f"w:{edge}"); b.set(qn("w:val"), "nil"); el.append(b)
    tbl_pr.append(el)


def widths(table, cms):
    table.autofit = False
    for col, w in zip(table.columns, cms):
        col.width = Cm(w)
    for row in table.rows:
        for cell, w in zip(row.cells, cms):
            cell.width = Cm(w)


def write(cell, text, bold=False, size=None, color=None, align=None, new=False, italic=False):
    p = cell.add_paragraph() if new else cell.paragraphs[0]
    if align: p.alignment = align
    r = p.add_run(text)
    r.bold = bold; r.italic = italic
    if size: r.font.size = Pt(size)
    if color is not None: r.font.color.rgb = color
    return p


def label(cell, text, new=False, space=2):
    p = write(cell, text.upper(), bold=True, size=6.5, color=STONE, new=new)
    if new: p.paragraph_format.space_before = Pt(space)
    return p


def header_row(table, names):
    for c, t in zip(table.rows[0].cells, names):
        shade(c, CREAM_HEX); write(c, t.upper(), bold=True, size=6.5, color=STONE)


def bar(text, right=None):
    t = doc.add_table(rows=1, cols=1); no_borders(t); widths(t, [WIDTH])
    c = t.rows[0].cells[0]; shade(c, INK_HEX)
    write(c, text.upper(), bold=True, size=8, color=CREAM)
    return t


def gap(pt=4):
    p = doc.add_paragraph(); p.paragraph_format.space_after = Pt(0)
    p.add_run().font.size = Pt(pt)


# Header band -----------------------------------------------------------------
head = doc.add_table(rows=1, cols=3); no_borders(head); widths(head, [1.6, 12.2, 5.0])
logo, title, right = head.rows[0].cells
for c in (logo, title, right):
    shade(c, INK_HEX); c.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
logo.paragraphs[0].add_run().add_picture("scripts/maverick-monogram.png", width=Cm(1.15))
p = write(title, "MAVERICK SOCIAL", bold=True, size=7.5, color=CREAM)
r = p.add_run("   CALL SHEET"); r.bold = True; r.font.size = Pt(7.5); r.font.color.rgb = SAND
write(title, "{{Project}}", bold=True, size=14, color=CREAM, new=True)
write(title, "{{Client}}", size=8.5, color=SAND, new=True)
write(right, "{{Date}}", bold=True, size=13, color=CREAM, align=WD_ALIGN_PARAGRAPH.RIGHT)
write(right, "Day {{Day}}  ·  Version {{Version}}", bold=True, size=8, color=SAND, align=WD_ALIGN_PARAGRAPH.RIGHT, new=True)
gap(2)

# Key details: 4 columns ------------------------------------------------------
top = doc.add_table(rows=1, cols=4); borders(top); widths(top, [4.0, 4.6, 5.6, 4.6])
c1, c2, c3, c4 = top.rows[0].cells
shade(c1, CREAM_HEX)
label(c1, "Crew call")
write(c1, "{{Call time}}", bold=True, size=20, new=True)
label(c1, "First shot", new=True, space=6); write(c1, "{{First shot}}", bold=True, new=True)
label(c1, "Lunch", new=True, space=6); write(c1, "{{Lunch}}", bold=True, new=True)
label(c1, "Est. wrap", new=True, space=6); write(c1, "{{Wrap}}", bold=True, new=True)

label(c2, "Producer on the day")
write(c2, "{{Producer}}", bold=True, new=True); write(c2, "{{Producer phone}}", new=True)
label(c2, "Talent and contributors", new=True, space=6); write(c2, "{{Talent}}", new=True)
label(c2, "Client contacts on the day", new=True, space=6); write(c2, "{{Client contacts on the day}}", new=True)
label(c2, "Nearest A&E", new=True, space=6); write(c2, "{{Nearest A&E}}", bold=True, new=True)

label(c3, "Location")
write(c3, "{{Location}}", bold=True, new=True); write(c3, "{{Address}}", new=True)
write(c3, "{{what3words}}", size=7, color=STONE, new=True)
label(c3, "Parking", new=True, space=6); write(c3, "{{Parking}}", new=True)
label(c3, "Site contact", new=True, space=6); write(c3, "{{Site contact}}", new=True)

label(c4, "Weather")
write(c4, "{{Weather}}", bold=True, new=True)
label(c4, "Sunrise / sunset", new=True, space=6); write(c4, "{{Sunrise}}  /  {{Sunset}}", bold=True, new=True)
label(c4, "Golden hour", new=True, space=6); write(c4, "{{Golden hour}}", bold=True, new=True)
gap(2)

# Crew ------------------------------------------------------------------------
bar("Crew")
crew = doc.add_table(rows=2, cols=5); no_borders(crew); widths(crew, [3.6, 3.9, 3.6, 5.9, 1.8])
header_row(crew, ["Role", "Name", "Phone", "Email", "Call"])
row = crew.rows[1].cells
write(row[0], "{{#Crew table}}{{Role}}", bold=True)
write(row[1], "{{Name}}", bold=True); write(row[2], "{{Phone}}"); write(row[3], "{{Email}}")
write(row[4], "{{Call}}{{/Crew table}}", bold=True)
gap(2)

# Shot schedule with props ----------------------------------------------------
bar("Shot schedule")
sched = doc.add_table(rows=2, cols=3); no_borders(sched); widths(sched, [1.6, 10.6, 6.6])
header_row(sched, ["Time", "Shot / what happens", "Props needed"])
write(sched.rows[1].cells[0], "{{#Schedule}}{{Time}}", bold=True)
write(sched.rows[1].cells[1], "{{Item}}")
write(sched.rows[1].cells[2], "{{Props}}{{/Schedule}}", italic=True)
gap(2)

# Kit, then wardrobe ----------------------------------------------------------
bar("Kit")
kit = doc.add_table(rows=2, cols=3); no_borders(kit); widths(kit, [8.8, 3.6, 6.4])
header_row(kit, ["Kit", "Type", "Brought by"])
write(kit.rows[1].cells[0], "{{#Kit table}}{{Kit}}", bold=True)
write(kit.rows[1].cells[1], "{{Type}}")
write(kit.rows[1].cells[2], "{{Brought by}}{{/Kit table}}")
gap(2)

bar("Wardrobe")
ward = doc.add_table(rows=2, cols=2); no_borders(ward); widths(ward, [5.0, 13.8])
header_row(ward, ["Who", "Wardrobe"])
write(ward.rows[1].cells[0], "{{#Wardrobe table}}{{Who}}", bold=True)
write(ward.rows[1].cells[1], "{{Wardrobe}}{{/Wardrobe table}}")
gap(2)

# Safety and map, side by side ------------------------------------------------
last = doc.add_table(rows=2, cols=2); no_borders(last); widths(last, [9.4, 9.4])
for c, t in zip(last.rows[0].cells, ["Notes and safety", "Location map"]):
    shade(c, INK_HEX); write(c, t.upper(), bold=True, size=8, color=CREAM)
n, m = last.rows[1].cells
write(n, "{{Notes}}")
label(n, "Site rules", new=True); write(n, "{{Site rules}}", bold=True, new=True)
m.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
m.paragraphs[0].add_run().add_picture("scripts/map-placeholder.png", width=Cm(9.0), height=Cm(4.2))
m._tc.xpath(".//wp:docPr")[0].set("descr", "Location map")  # the hub swaps this picture for the real map
p = write(m, "Directions: ", bold=True, size=6.5, new=True)
r = p.add_run("{{Map link}}"); r.font.size = Pt(6.5)
p = write(m, "Map data © OpenStreetMap contributors or Google", size=5.5, color=STONE, new=True)

foot = doc.add_paragraph()
foot.paragraph_format.space_before = Pt(3)
r = foot.add_run("Please confirm you've read this in your jobs on the hub.  ·  Maverick Social  ·  mavericksocial.com")
r.bold = True; r.font.size = Pt(6.5); r.font.color.rgb = STONE

doc.save("public/templates/maverick-call-sheet-template.docx")
print("saved")
