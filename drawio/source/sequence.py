"""Diagram urutan UML dengan lifeline asli draw.io. Pesan tersambung ke lifeline sehingga ikut bergerak saat digeser."""
import html
from xml.etree import ElementTree as ET

from engine import EMERALD, FONT, INK, LINE, text_width

STEP, HEAD = 34, 40


class Section:
    def __init__(self, d, top, title, people, columns, gap):
        self.d, self.top, self.title, self.gap = d, top, title, gap
        self.people = people
        self.x = {key: 60 + 90 + columns[key] * gap for key, _, _ in people}
        self.y, self.events, self.fragments, self.stack = top + 40 + HEAD + 30, [], [], []
        self.active, self.bars = {}, []

    def call(self, a, b, text, reply=None):
        """Pesan sinkron. reply menutup aktivasi penerima dengan pesan balasan."""
        self._message(a, b, text, False)
        self.active.setdefault(b, self.y - STEP)
        if reply is not None:
            self.back(b, a, reply)
        return self

    def back(self, a, b, text):
        self._message(a, b, text, True)
        self.close(a)
        return self

    def close(self, key):
        if key in self.active:
            self.bars.append((key, self.active.pop(key), self.y - STEP))

    def query(self, a, b, text):
        """Pesan tanpa balasan yang perlu dibahas. Aktivasi pendek."""
        self._message(a, b, text, False)
        self.bars.append((b, self.y - STEP, self.y - STEP + 18))
        return self

    def own(self, a, text):
        self.events.append(("own", a, a, text, self.y))
        self.y += STEP + 8
        return self

    def _message(self, a, b, text, dashed):
        room = abs(self.x[a] - self.x[b]) - 18
        if text_width(text, 11) > room:
            self.d.problems.append(f"pesan terlalu panjang ({text_width(text, 11):.0f} dari {room}): {text}")
        self.events.append(("back" if dashed else "call", a, b, text, self.y))
        self.y += STEP

    def begin(self, kind, guard, first, last):
        depth = len(self.stack)
        self.stack.append({"kind": kind, "guard": guard, "y": self.y - 12, "x1": self.x[first] - 74 + depth * 10, "x2": self.x[last] + 78 - depth * 10, "splits": [], "alive": list(self.active)})
        self.y += 32
        return self

    def other(self, guard):
        self.stack[-1]["splits"].append((self.y - 10, guard))
        self.y += 24
        for key in self.stack[-1]["alive"]:  # Cabang baru dimulai dengan aktivasi yang sama seperti cabang pertama.
            self.active.setdefault(key, self.y - 6)
        return self

    def end(self):
        item = self.stack.pop()
        item["bottom"] = self.y - 8
        self.fragments.append(item)
        self.y += 16
        return self

    def finish(self):
        for key in list(self.active):
            self.close(key)
        bottom = self.y + 6
        right = max(self.x.values()) + 110
        self.d.bounds.append((right, bottom + 14))
        self.d.raw.append(lambda root, cell: self._draw(root, cell, right, bottom))
        self.d.nodes[f"sd{self.top}"] = {"x": 40, "y": self.top, "w": 10, "h": 10, "shape": "hidden", "label_h": 0, "label_w": 0}
        return bottom + 44

    def _draw(self, root, cell, right, bottom):
        cell(html.escape(self.title), f"shape=umlFrame;whiteSpace=wrap;html=1;width={int(text_width(self.title, 12, True)) + 30};height=26;fontStyle=1;fontSize=12;{FONT}fontColor={INK};strokeColor={INK};fillColor=#FFFFFF;pointerEvents=0;align=center;",
             40, self.top, right - 40, bottom + 14 - self.top)
        y0, h = self.top + 40, bottom - self.top - 40
        names = {}
        for key, label, kind in self.people:
            fill, stroke = ("#E6F2EC", EMERALD) if kind == "proc" else ("#FFFFFF", INK)
            names[key] = cell(html.escape(label).replace("\n", "<br>"), f"shape=umlLifeline;perimeter=lifelinePerimeter;whiteSpace=wrap;html=1;container=1;dropTarget=0;collapsible=0;recursiveResize=0;outlineConnect=0;portConstraint=eastwest;size={HEAD};fillColor={fill};strokeColor={stroke};fontColor={INK};fontSize=12;fontStyle=1;{FONT}",
                              self.x[key] - 70, y0, 140, h)
        for item in sorted(self.fragments, key=lambda f: f["x1"]):
            cell(item["kind"], f"shape=umlFrame;whiteSpace=wrap;html=1;width=44;height=20;fontSize=11;fontStyle=1;{FONT}fontColor={INK};strokeColor={LINE};fillColor=#FFFFFF;swimlaneFillColor=none;pointerEvents=0;",
                 item["x1"], item["y"], item["x2"] - item["x1"], item["bottom"] - item["y"])
            for y, guard in [(item["y"], item["guard"]), *item["splits"]]:
                if y != item["y"]:
                    self._line(root, item["x1"], y, item["x2"], y)
                offset = 50 if y == item["y"] else 8
                cell(html.escape(f"[{guard}]"), f"text;html=1;align=left;verticalAlign=middle;strokeColor=none;fillColor=#FFFFFF;fontSize=11;fontColor={INK};{FONT}spacing=0;spacingLeft=2;", item["x1"] + offset, y + 2, int(text_width(f"[{guard}]", 11)) + 8, 16)
        for key, start, stop in self.bars:
            cell("", f"rounded=0;html=1;fillColor=#FFFFFF;strokeColor={INK};points=[];perimeter=orthogonalPerimeter;", 65, start - y0, 10, max(stop - start, 16), names[key])
        busy = lambda key, y: any(k == key and a - 1 <= y <= b + 1 for k, a, b in self.bars)
        for kind, a, b, text, y in self.events:
            self._edge(root, names, kind, a, b, text, y, y0, h, busy)

    def _line(self, root, x1, y1, x2, y2):
        self.d.serial += 1
        item = ET.SubElement(root, "mxCell", id=f"c{self.d.serial}", edge="1", parent="1", style=f"html=1;endArrow=none;dashed=1;strokeColor={LINE};")
        geometry = ET.SubElement(item, "mxGeometry", relative="1")
        geometry.set("as", "geometry")
        for name, x, y in (("sourcePoint", x1, y1), ("targetPoint", x2, y2)):
            ET.SubElement(geometry, "mxPoint", x=str(x), y=str(y)).set("as", name)

    def _edge(self, root, names, kind, a, b, text, y, y0, h, busy):
        self.d.serial += 1
        forward = 1 if kind == "own" or self.x[b] > self.x[a] else -1
        out = 5 * forward if busy(a, y) else 0
        into = (5 if kind == "own" else -5 * forward) if busy(b, y) else 0
        at = lambda value: f"{(value - y0) / h:.5f}"
        y2 = y + 18 if kind == "own" else y
        look = "endArrow=open;endFill=0;dashed=1;" if kind == "back" else "endArrow=block;endFill=1;"
        place = "align=left;verticalAlign=middle;spacingLeft=6;labelPosition=right;" if kind == "own" else "align=center;verticalAlign=bottom;"
        item = ET.SubElement(root, "mxCell", id=f"c{self.d.serial}", value=html.escape(text), edge="1", parent="1", source=names[a], target=names[b],
                             style=f"html=1;rounded=0;{'edgeStyle=orthogonalEdgeStyle;' if kind == 'own' else ''}strokeColor={INK};fontSize=11;fontColor={INK};{FONT}{look}{place}labelBackgroundColor=#FFFFFF;"
                                   f"exitX=0.5;exitY={at(y)};exitDx={out};exitDy=0;exitPerimeter=0;entryX=0.5;entryY={at(y2)};entryDx={into};entryDy=0;entryPerimeter=0;")
        geometry = ET.SubElement(item, "mxGeometry", relative="1")
        geometry.set("as", "geometry")
        if kind == "own":
            geometry.set("x", "0")
            points = ET.SubElement(geometry, "Array")
            points.set("as", "points")
            for py in (y, y2):
                ET.SubElement(points, "mxPoint", x=str(self.x[a] + 26), y=str(py))
