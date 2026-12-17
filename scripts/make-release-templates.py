"""Builds the generic talent and location release forms in Maverick Social's
brand (Figtree, ink/cream/stone, M monogram):

    public/templates/maverick-talent-release.docx    Word, with {{placeholders}}
    public/templates/maverick-location-release.docx  Word, with {{placeholders}}
    public/templates/maverick-talent-release.pdf     blank, to print
    public/templates/maverick-location-release.pdf   blank, to print

The hub fills the Word placeholders ({{Project}}, {{Client}}, {{Shoot date}},
{{Location}}, {{Address}}) when someone downloads a form from a project or
shoot day, and writes blank lines in their place from Knowledge & templates
(lib/production/release-forms.ts). Run with python-docx and Pillow; the PDFs
need LibreOffice and the Figtree font installed:

    python3 scripts/make-release-templates.py

The wording is a starting point for Ireland/EU and must be checked by
Maverick Social's solicitor before it's used. It is not legal advice.
"""
import io
import os
import shutil
import subprocess
import tempfile

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from PIL import Image, ImageDraw

OUT = "public/templates"
FONT = "Figtree"
INK = RGBColor(0x1C, 0x1B, 0x19)
CREAM = RGBColor(0xEF, 0xE7, 0xD6)
STONE = RGBColor(0x6E, 0x68, 0x5E)
STONE_LIGHT = RGBColor(0xA5, 0x9E, 0x90)
LINE = "_" * 34
BOX = "\u2610"


def monogram() -> io.BytesIO:
    """The Maverick "M" (app/icon.svg) as a PNG, drawn at 8x and scaled down."""
    s = 8
    img = Image.new("RGBA", (64 * s, 64 * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, 64 * s - 1, 64 * s - 1], radius=12 * s, fill="#1c1b19")
    pts = [(14, 46), (14, 18), (21.2, 18), (32, 35.4), (42.8, 18), (50, 18), (50, 46), (43.4, 46), (43.4, 29.6), (34.2, 44), (29.8, 44), (20.6, 29.6), (20.6, 46)]
    d.polygon([(x * s, y * s) for x, y in pts], fill="#efe7d6")
    out = io.BytesIO()
    img.resize((256, 256), Image.LANCZOS).save(out, "PNG")
    out.seek(0)
    return out


def shade(cell, hex_fill):
    props = cell._tc.get_or_add_tcPr()
    fill = OxmlElement("w:shd")
    fill.set(qn("w:val"), "clear")
    fill.set(qn("w:color"), "auto")
    fill.set(qn("w:fill"), hex_fill)
    props.append(fill)


def no_borders(table):
    props = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "nil")
        borders.append(el)
    props.append(borders)


def widths(table, cms):
    """Fixed column widths that Word and LibreOffice both respect."""
    table.autofit = False
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    table._tbl.tblPr.append(layout)
    for col, cm in zip(table._tbl.tblGrid.findall(qn("w:gridCol")), cms):
        col.set(qn("w:w"), str(int(cm * 567)))
    for row in table.rows:
        tr = row._tr.get_or_add_trPr()
        cant = OxmlElement("w:cantSplit")
        tr.append(cant)
        for cell, cm in zip(row.cells, cms):
            cell.width = Cm(cm)


def cell_margins(cell, cm=0.35):
    props = cell._tc.get_or_add_tcPr()
    mar = OxmlElement("w:tcMar")
    for edge in ("top", "left", "bottom", "right"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:w"), str(int(cm * 567)))
        el.set(qn("w:type"), "dxa")
        mar.append(el)
    props.append(mar)


class Form:
    def __init__(self, title: str, subtitle: str):
        self.doc = Document()
        for section in self.doc.sections:
            section.top_margin = section.bottom_margin = Cm(1.5)
            section.left_margin = section.right_margin = Cm(1.8)
        for name in ("Normal", "List Number"):
            style = self.doc.styles[name]
            style.font.name = FONT
            style.font.size = Pt(9.5)
            style.font.color.rgb = INK
            rpr = style.element.get_or_add_rPr()
            fonts = rpr.find(qn("w:rFonts"))
            if fonts is None:
                fonts = OxmlElement("w:rFonts")
                rpr.append(fonts)
            for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
                fonts.set(qn(attr), FONT)
        self.clause_no = 0
        self.header(title, subtitle)
        self.footer(title)

    def header(self, title, subtitle):
        band = self.doc.add_table(rows=1, cols=2)
        no_borders(band)
        logo, text = band.rows[0].cells
        for cell in (logo, text):
            shade(cell, "1C1B19")
            cell_margins(cell)
        logo.paragraphs[0].add_run().add_picture(monogram(), width=Cm(1.6))
        widths(band, [2.6, 14.8])
        p = text.paragraphs[0]
        r = p.add_run("MAVERICK SOCIAL")
        r.bold = True
        r.font.size = Pt(8)
        r.font.color.rgb = STONE_LIGHT
        p2 = text.add_paragraph()
        r = p2.add_run(title.upper())
        r.bold = True
        r.font.size = Pt(20)
        r.font.color.rgb = CREAM
        p3 = text.add_paragraph()
        r = p3.add_run(subtitle)
        r.font.size = Pt(9)
        r.font.color.rgb = STONE_LIGHT

    def footer(self, title):
        p = self.doc.sections[0].footer.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(f"Maverick Social · {title} · Project: {{{{Project}}}}")
        r.font.size = Pt(7.5)
        r.font.color.rgb = STONE

    def notice(self, lines):
        """The 'check with the solicitor' box, to delete once approved."""
        box = self.doc.add_table(rows=1, cols=1)
        no_borders(box)
        cell = box.rows[0].cells[0]
        shade(cell, "EFE7D6")
        cell_margins(cell, 0.3)
        widths(box, [17.4])
        p = cell.paragraphs[0]
        r = p.add_run("TEMPLATE: CHECK BEFORE USE")
        r.bold = True
        r.font.size = Pt(8)
        for line in lines:
            q = cell.add_paragraph()
            q.paragraph_format.space_after = Pt(1)
            run = q.add_run(line)
            run.font.size = Pt(8)
            run.font.color.rgb = STONE
        self.doc.add_paragraph().paragraph_format.space_after = Pt(0)

    def heading(self, text):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(10)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.keep_with_next = True
        r = p.add_run(text.upper())
        r.bold = True
        r.font.size = Pt(8.5)
        r.font.color.rgb = STONE

    def pairs(self, rows):
        table = self.doc.add_table(rows=0, cols=2)
        table.alignment = WD_TABLE_ALIGNMENT.LEFT
        no_borders(table)
        for label, value in rows:
            cells = table.add_row().cells
            cells[0].paragraphs[0].add_run(label).bold = True
            cells[1].paragraphs[0].add_run(value)
        widths(table, [5, 12.4])

    def para(self, text, size=None, italic=False):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(4)
        r = p.add_run(text)
        r.italic = italic
        if size:
            r.font.size = Pt(size)
        return p

    def clause(self, title, *paragraphs):
        self.clause_no += 1
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.keep_with_next = True
        r = p.add_run(f"{self.clause_no}. {title}")
        r.bold = True
        for text in paragraphs:
            q = self.doc.add_paragraph()
            q.paragraph_format.left_indent = Cm(0.5)
            q.paragraph_format.space_after = Pt(3)
            q.add_run(text)

    def ticks(self, label, options):
        p = self.doc.add_paragraph()
        p.paragraph_format.left_indent = Cm(0.5)
        p.paragraph_format.space_after = Pt(3)
        p.add_run(f"{label}  ").bold = True
        p.add_run("    ".join(f"{BOX} {option}" for option in options))

    def signatures(self, blocks, agreement):
        self.heading("Signatures")
        self.para(agreement)
        table = self.doc.add_table(rows=1, cols=len(blocks))
        table.style = "Table Grid"
        for cell, (title, lines) in zip(table.rows[0].cells, blocks):
            cell_margins(cell, 0.25)
            cell.paragraphs[0].add_run(title).bold = True
            for line in lines:
                q = cell.add_paragraph()
                q.paragraph_format.space_before = Pt(10)
                run = q.add_run(f"{line}: ")
                run.font.size = Pt(8.5)
                run.font.color.rgb = STONE
                q.add_run("_" * 22)
        widths(table, [17.4 / len(blocks)] * len(blocks))

    def save(self, name):
        path = os.path.join(OUT, name)
        self.doc.save(path)
        return path


NOTICE = [
    "This is a generic starting point for Ireland and the EU, drafted by the hub's AI assistant. It is not legal advice.",
    "Have Maverick Social's solicitor check and approve it before first use, including the company's full legal name, CRO number and registered address, the privacy contact, and whether image use should rest on consent or on the agreement itself (this changes what happens if someone withdraws).",
    "Delete this box once the wording is approved.",
]


def talent():
    form = Form("Talent release", "Consent to film and use a contributor's image, voice and performance")
    form.notice(NOTICE)
    form.heading("The production")
    form.pairs([("Project", "{{Project}}"), ("Client", "{{Client}}"), ("Shoot date(s)", "{{Shoot date}}"), ("Location", "{{Location}}")])
    form.heading("The contributor")
    form.pairs([
        ("Full name", LINE),
        ("Address", LINE),
        ("Email", LINE),
        ("Phone", LINE),
        ("Role or description", LINE),
        ("Agent (if any)", LINE),
        ("Date of birth (if under 18)", LINE),
    ])
    form.heading("What you're agreeing to")
    form.para(
        'In this form, "we" and "us" means Maverick Social, the production company making the project above (the "Production"), and "you" means the contributor named above.'
    )
    form.clause(
        "Filming you",
        'You agree that we, and people working with us, may film, photograph and record you, including your image, likeness, voice, words and performance (together, the "Recordings"), for the Production.',
    )
    form.clause(
        "How the Recordings can be used",
        "We, our client named above and anyone they authorise may edit, reproduce, publish, broadcast, stream and otherwise use the Recordings, in whole or in part, in the Production, in other versions and cut-downs of it, and in material that promotes the Production or our client's brand, within the media, territory and period ticked below. The period starts when the Recordings are first published.",
    )
    form.ticks("Media:", ["Organic social", "Paid social and online ads", "Websites", "TV and cinema", "Outdoor and print", "Internal only", "All media"])
    form.ticks("Territory:", ["Ireland", "UK", "Europe", "Worldwide"])
    form.ticks("Period:", ["12 months", "2 years", "_____ years", "In perpetuity"])
    form.clause(
        "Editing",
        "We may cut, edit, caption, grade and combine the Recordings with other material. We won't edit them in a way that presents you in a false or defamatory light.",
    )
    form.clause(
        "No AI likeness without your say",
        "Beyond normal editing, we won't use the Recordings to create an AI-generated or synthetic version of your face, body or voice without your separate written consent.",
    )
    form.clause(
        "Fee",
        f"In return for this release you will receive: {BOX} a fee of €________ (paid within 30 days of invoice)    {BOX} no fee, you're taking part voluntarily.",
        "No further payment is due for any use within the media, territory and period ticked above.",
    )
    form.clause(
        "Rights",
        "Copyright in the Recordings and the Production belongs to us or our client. You give every consent needed under the Copyright and Related Rights Act 2000 for these uses of your performance and, as far as the law allows, agree not to assert any moral rights you may have in it.",
        "We don't have to use the Recordings at all.",
    )
    form.clause(
        "Your confirmations",
        "You confirm that you're 18 or over (or that your parent or guardian has signed below), that you're free to sign this release, and that taking part doesn't break any agreement you have with anyone else, such as an exclusive brand deal.",
    )
    form.clause(
        "Your personal data",
        "Maverick Social is the controller of your personal data in the Recordings and on this form. We use it to make, deliver and promote the Production and to keep a record of your agreement. Our lawful bases under the GDPR are your consent (Article 6(1)(a)) for the use of your image and voice, the performance of this agreement (Article 6(1)(b)), and our legitimate interest in keeping records (Article 6(1)(f)).",
        "We share it with our client, their agencies and the platforms where the Production is published, some of which may be outside the EEA; where that happens we rely on appropriate safeguards such as the European Commission's standard contractual clauses or adequacy decisions. We keep this form for as long as the Recordings are in use and for six years afterwards.",
        "You have the right to access, correct or erase your data, to restrict or object to its use, to data portability, and to withdraw your consent at any time by contacting us at: ______________________________. Withdrawing doesn't affect use before you withdrew. We will stop new uses where we reasonably can, but material already published or booked may not be possible to recall straight away. You can also complain to the Data Protection Commission (www.dataprotection.ie).",
    )
    form.clause("Law", "This release is governed by the laws of Ireland, and the Irish courts have jurisdiction.")
    form.signatures([
        ("Contributor", ["Signature", "Print name", "Date"]),
        ("Parent or guardian (if under 18)", ["Signature", "Print name", "Relationship", "Date"]),
        ("For Maverick Social", ["Signature", "Print name", "Role", "Date"]),
    ], "By signing, you confirm you've read this release, had the chance to ask questions, and agree to it.")
    return form.save("maverick-talent-release.docx")


def location():
    form = Form("Location release", "Permission to film at a property and use the footage")
    form.notice(NOTICE[:1] + [
        "Have Maverick Social's solicitor check and approve it before first use, including the company's full legal name, CRO number and registered address, the privacy contact, the insurance cover and the cancellation terms.",
        NOTICE[2],
    ])
    form.heading("The production")
    form.pairs([("Project", "{{Project}}"), ("Client", "{{Client}}"), ("Shoot date(s)", "{{Shoot date}}"), ("Access times", "From ________  to ________  (including set-up and get-out)")])
    form.heading("The property")
    form.pairs([("Location", "{{Location}}"), ("Address", "{{Address}}"), ("Areas we may use", LINE), ("Parking, power and facilities", LINE)])
    form.heading("The owner or authorised person")
    form.pairs([("Full name", LINE), ("Company (if any)", LINE), ("Address", LINE), ("Email", LINE), ("Phone", LINE)])
    form.ticks("You are the:", ["Owner", "Tenant", "Manager or authorised agent"])
    form.heading("What you're agreeing to")
    form.para(
        'In this form, "we" and "us" means Maverick Social, the production company making the project above (the "Production"), and "you" means the person signing for the property.'
    )
    form.clause(
        "Access",
        "You allow us, our crew, cast, client representatives, vehicles and equipment to enter the areas of the property listed above on the dates and times above, to prepare, film and photograph, and to remove our equipment afterwards. We'll agree any change of date (for example for weather) with you in advance.",
    )
    form.clause(
        "Using the footage",
        "We, our client named above and anyone they authorise may use footage and photographs of the property, its interior and exterior, in the Production, in other versions of it and in material promoting it or our client's brand, in all media, worldwide and without time limit. We may give the property a fictional name or present it as somewhere else. We don't have to use the footage at all.",
        f"{BOX} Tick if the property's name, signage or street number must not be shown or must be blurred.",
    )
    form.clause(
        "Fee",
        f"In return we'll pay you €________ ({BOX} including  {BOX} excluding VAT), within 30 days of your invoice, or {BOX} no fee. This covers every use allowed above.",
    )
    form.clause(
        "Looking after the property",
        "We'll take reasonable care of the property, follow any site rules you give us, protect floors and surfaces, put back anything we move and leave it as we found it, removing our equipment and rubbish.",
        "Please tell us in writing within 7 days after the shoot about any damage we caused. We'll repair it or pay the reasonable cost of repair, apart from fair wear and tear.",
    )
    form.clause(
        "Insurance",
        "We hold public liability insurance with cover of at least €________ and will show you the certificate on request.",
    )
    form.clause(
        "Your confirmations",
        "You confirm that you have the authority to give this permission, and the consent of anyone else whose consent is needed (for example a landlord, management company or other occupants).",
        "You'll tell us before the shoot about any hazards, restricted areas or rules on site: ______________________________________________",
        "You'll let us know about any artwork, logos or other third-party material on site that shouldn't be filmed. Anyone identifiable who appears on camera will sign a separate talent release.",
    )
    form.clause(
        "Cancellation",
        "We may cancel or postpone the shoot. If we cancel less than 48 hours before the access time, we'll pay ______ % of the fee.",
    )
    form.clause(
        "Your personal data",
        "Maverick Social is the controller of the personal data on this form. We use it to organise the shoot, pay any fee and keep a record of this agreement (GDPR Article 6(1)(b) and (f)), and keep it for six years after the Production is finished. You have the right to access, correct or erase your data and to object to its use by contacting us at: ______________________________. You can also complain to the Data Protection Commission (www.dataprotection.ie).",
    )
    form.clause("Law", "This agreement is governed by the laws of Ireland, and the Irish courts have jurisdiction.")
    form.signatures([
        ("Owner or authorised person", ["Signature", "Print name", "Date"]),
        ("For Maverick Social", ["Signature", "Print name", "Role", "Date"]),
    ], "By signing, you confirm you've read this agreement and agree to it.")
    return form.save("maverick-location-release.docx")


def blank_pdf(docx_path):
    """A printable blank: placeholders become write-in lines, then LibreOffice converts it."""
    if not shutil.which("soffice"):
        print("LibreOffice not found; skipped the PDF for", docx_path)
        return
    doc = Document(docx_path)
    blanks = {"{{Project}}": LINE, "{{Client}}": LINE, "{{Shoot date}}": LINE, "{{Location}}": LINE, "{{Address}}": LINE}

    def fix(paragraphs):
        for p in paragraphs:
            for run in p.runs:
                text = run.text.replace(" · Project: {{Project}}", "")
                for tag, value in blanks.items():
                    text = text.replace(tag, value)
                if text != run.text:
                    run.text = text

    fix(doc.paragraphs)
    fix(doc.sections[0].footer.paragraphs)
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                fix(cell.paragraphs)
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, os.path.basename(docx_path))
        doc.save(src)
        subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", OUT, src], check=True, capture_output=True)
    print("saved", docx_path.replace(".docx", ".pdf"))


if __name__ == "__main__":
    for path in (talent(), location()):
        print("saved", path)
        blank_pdf(path)
