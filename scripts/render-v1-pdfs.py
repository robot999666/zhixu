from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

pdfmetrics.registerFont(UnicodeCIDFont("STSong-Light"))
pdfmetrics.registerFontFamily(
    "STSong-Light", normal="STSong-Light", bold="STSong-Light",
    italic="STSong-Light", boldItalic="STSong-Light",
)

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "artifacts" / "v1-demo-records"
OUTPUT = ROOT / "output" / "pdf"
INK = colors.HexColor("#27251F")
PAPER = colors.HexColor("#F4EFE4")
DEEP = colors.HexColor("#18251C")
PINE = colors.HexColor("#294033")
RUST = colors.HexColor("#97583D")
MUTED = colors.HexColor("#70695E")
LINE = colors.HexColor("#CFC1A8")


def styles():
    base = getSampleStyleSheet()
    result = {
        "cover_brand": ParagraphStyle(
            "cover_brand", parent=base["Normal"], fontName="STSong-Light", fontSize=17,
            leading=25, textColor=colors.HexColor("#D9BD86"),
        ),
        "cover_title": ParagraphStyle(
            "cover_title", parent=base["Title"], fontName="STSong-Light", fontSize=34,
            leading=48, textColor=PAPER, spaceAfter=12,
        ),
        "cover_meta": ParagraphStyle(
            "cover_meta", parent=base["Normal"], fontName="STSong-Light", fontSize=12,
            leading=23, textColor=colors.HexColor("#C7C0B0"),
        ),
        "h1": ParagraphStyle(
            "h1", parent=base["Heading1"], fontName="STSong-Light", fontSize=21,
            leading=30, textColor=INK, spaceAfter=8, borderPadding=(0, 0, 7, 0),
        ),
        "h2": ParagraphStyle(
            "h2", parent=base["Heading2"], fontName="STSong-Light", fontSize=15,
            leading=23, textColor=RUST, spaceBefore=10, spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "body", parent=base["BodyText"], fontName="STSong-Light", fontSize=10.5,
            leading=18.5, textColor=INK, alignment=TA_LEFT, spaceAfter=7,
        ),
        "small": ParagraphStyle(
            "small", parent=base["BodyText"], fontName="STSong-Light", fontSize=9,
            leading=15, textColor=MUTED, spaceAfter=5,
        ),
        "kicker": ParagraphStyle(
            "kicker", parent=base["Normal"], fontName="STSong-Light", fontSize=9,
            leading=14, textColor=RUST, spaceAfter=4,
        ),
        "action": ParagraphStyle(
            "action", parent=base["BodyText"], fontName="STSong-Light", fontSize=9.6,
            leading=16, textColor=INK, leftIndent=8, borderPadding=(5, 0, 5, 8),
        ),
    }
    return result


S = styles()


def escape(value: str) -> str:
    return (
        str(value)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def paragraphs(text: str) -> list[Paragraph]:
    return [Paragraph(escape(part).replace("\n", "<br/>"), S["body"])
            for part in re.split(r"\n{2,}", text) if part.strip()]


class Document(BaseDocTemplate):
    def __init__(self, target: Path, title: str):
        super().__init__(
            str(target),
            pagesize=A4,
            leftMargin=19 * mm,
            rightMargin=19 * mm,
            topMargin=19 * mm,
            bottomMargin=18 * mm,
            title=title,
            author="织叙",
            subject="个人对局档案",
        )
        cover = PageTemplate(id="cover", frames=[Frame(16 * mm, 16 * mm, A4[0] - 32 * mm, A4[1] - 32 * mm)])
        body = PageTemplate(id="body", frames=[Frame(19 * mm, 19 * mm, A4[0] - 38 * mm, A4[1] - 39 * mm)],
                            onPage=self.draw_body)
        self.addPageTemplates([cover, body])

    def draw_body(self, canvas, doc):
        width, height = A4
        canvas.saveState()
        canvas.setFillColor(PAPER)
        canvas.rect(0, 0, width, height, fill=1, stroke=0)
        canvas.setStrokeColor(LINE)
        canvas.setLineWidth(0.5)
        canvas.line(19 * mm, 15 * mm, width - 19 * mm, 15 * mm)
        canvas.setFont("STSong-Light", 8)
        canvas.setFillColor(MUTED)
        canvas.drawString(19 * mm, 10.5 * mm, "织叙 · 个人对局档案")
        canvas.drawRightString(width - 19 * mm, 10.5 * mm, f"{doc.page}")
        canvas.restoreState()


def cover(canvas, title: str, ending: str, count: int):
    width, height = A4
    canvas.saveState()
    canvas.setFillColor(DEEP)
    canvas.rect(0, 0, width, height, fill=1, stroke=0)
    canvas.setFillColor(PINE)
    canvas.roundRect(16 * mm, 16 * mm, width - 32 * mm, height - 32 * mm, 7 * mm, fill=1, stroke=0)
    canvas.setStrokeColor(colors.HexColor("#B89A68"))
    canvas.setLineWidth(0.8)
    canvas.roundRect(23 * mm, 23 * mm, width - 46 * mm, height - 46 * mm, 5 * mm, fill=0, stroke=1)
    canvas.setFillColor(colors.HexColor("#D9BD86"))
    canvas.setFont("STSong-Light", 17)
    canvas.drawString(34 * mm, height - 45 * mm, "织 叙")
    canvas.setFillColor(colors.HexColor("#C7C0B0"))
    canvas.setFont("STSong-Light", 10)
    canvas.drawString(34 * mm, height - 58 * mm, "个人对局档案")
    canvas.setFillColor(PAPER)
    canvas.setFont("STSong-Light", 32)
    canvas.drawString(34 * mm, height - 105 * mm, title)
    canvas.setFillColor(colors.HexColor("#C7C0B0"))
    canvas.setFont("STSong-Light", 11)
    canvas.drawString(34 * mm, height - 119 * mm, f"结局：{ending}　·　{count} 幕")
    canvas.setStrokeColor(RUST)
    canvas.setLineWidth(2)
    canvas.rect(width - 66 * mm, 48 * mm, 34 * mm, 34 * mm, fill=0, stroke=1)
    canvas.setFont("STSong-Light", 20)
    canvas.setFillColor(colors.HexColor("#D68B77"))
    canvas.drawCentredString(width - 49 * mm, 60 * mm, "已阅")
    canvas.restoreState()


def story(data: dict) -> list:
    story_items = [NextPageTemplate("body"), PageBreak(), Paragraph("结局", S["h1"])]
    story_items.append(Paragraph(escape(data["ending"]["title"]), S["h2"]))
    story_items.extend(paragraphs(data["ending"]["text"]))
    story_items.append(Spacer(1, 4 * mm))
    story_items.append(Paragraph("时间轴与全员行动", S["h1"]))
    for index, turn in enumerate(data["turns"]):
        group = [Paragraph(f"第 {turn['turn']} 幕 · {escape(turn['scene'])}", S["kicker"]), Spacer(1, 2 * mm)]
        group.extend(paragraphs(turn["text"]))
        actions = data.get("actions", [[]])[index]
        for action in actions:
            name = action.get("roleName") or action.get("userName") or "玩家"
            group.append(Paragraph(f"<b>{escape(name)}</b>　{escape(action['action'])}", S["action"]))
        group.append(Spacer(1, 5 * mm))
        story_items.append(KeepTogether(group))
    story_items.append(PageBreak())
    story_items.append(Paragraph("这一局的真相", S["h1"]))
    story_items.extend(paragraphs(data["truth"]["summary"]))
    story_items.append(Paragraph("事件时间线", S["h2"]))
    for item in data["truth"]["timeline"]:
        story_items.append(Paragraph(
            f"<b>{escape(item['time'])} · {escape(item['title'])}</b><br/>{escape(item['text'])}",
            S["body"],
        ))
    story_items.append(Paragraph("已经确认的事实", S["h2"]))
    for item in data["truth"]["facts"]:
        story_items.append(Paragraph(f"<b>{escape(item['title'])}</b><br/>{escape(item['text'])}", S["body"]))
    story_items.append(Paragraph("人物秘密", S["h2"]))
    for item in data["truth"]["secrets"]:
        story_items.append(Paragraph(
            f"<b>{escape(item['person'])} · {escape(item['title'])}</b><br/>{escape(item['text'])}",
            S["body"],
        ))
    story_items.append(Paragraph("结局为何发生", S["h2"]))
    story_items.extend(paragraphs(data["truth"]["endingReason"]))
    story_items.append(Paragraph("仍未解的问题", S["h2"]))
    for item in data["truth"]["unresolved"]:
        story_items.append(Paragraph(f"· {escape(item)}", S["body"]))
    story_items.append(PageBreak())
    story_items.append(Paragraph("我的档案与行动", S["h1"]))
    role = data.get("role")
    if role:
        story_items.append(Table(
            [[Paragraph(
                f"<b>我的完整档案</b><br/><br/>{escape(role['background'])}<br/><br/>"
                f"<b>你想守住的事</b><br/>{escape(role['goal'])}<br/><br/>"
                f"<b>只有你知道</b><br/>{escape(role['secret'])}",
                S["body"],
            )]],
            colWidths=[A4[0] - 38 * mm],
            style=TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FAF7EF")),
                ("BOX", (0, 0), (-1, -1), 0.6, LINE),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
            ]),
        ))
        story_items.append(Spacer(1, 5 * mm))
    for turn in data["turns"]:
        own = []
        if turn.get("ownAction"):
            own.append(f"<b>我的行动</b><br/>{escape(turn['ownAction'])}")
        result = turn.get("ownResult") or turn.get("ownFeedback")
        if result and result.get("text"):
            own.append(f"<b>行动结果</b><br/>{escape(result['text'])}")
        for clue in turn.get("ownClues", []):
            own.append(f"<b>{escape(clue['title'])}</b><br/>{escape(clue['text'])}")
        if own:
            story_items.append(Paragraph(f"第 {turn['turn']} 幕 · {escape(turn['scene'])}", S["kicker"]))
            story_items.extend(Paragraph(value, S["body"]) for value in own)
    if data.get("epilogue"):
        story_items.append(Paragraph("个人尾声", S["h2"]))
        story_items.extend(paragraphs(data["epilogue"]))
    return story_items


def render(json_path: Path):
    data = json.loads(json_path.read_text(encoding="utf-8"))
    title = data["displayTitle"]
    ending = data["ending"]["title"]
    suffix = re.sub(r'[\\/:*?"<>|]', "-", title.split(" · ")[-1])
    target = OUTPUT / f"{suffix}.pdf"
    doc = Document(target, title)

    def first_page(canvas, _doc):
        cover(canvas, title, ending, len(data["turns"]))

    doc.pageTemplates[0].onPage = first_page
    doc.build(story(data))
    print(target)


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    paths = sorted(SOURCE.glob("*.json"))
    if len(paths) != 3:
        raise SystemExit(f"Expected 3 demo records, found {len(paths)}")
    for path in paths:
        render(path)


if __name__ == "__main__":
    main()
