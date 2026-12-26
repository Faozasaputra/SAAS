"""Mesin pembuat diagram: tata letak grid, konektor ortogonal, dan pemeriksaan otomatis.

Konektor dirutekan dengan A* pada grid 10 px. Rute menghindari semua simbol dan teks,
dan menghindari konektor lain bila memungkinkan.
"""
import heapq
import html
import math
from functools import lru_cache
from xml.etree import ElementTree as ET

from PIL import ImageFont

GRID = 10
INK, LINE, MUTED = "#26312E", "#4A5653", "#66736F"
FONT = "fontFamily=Helvetica;"
EMERALD = "#0B6B4F"
VERSION = "Versi 3.0, 26 Desember 2026"
PALETTE = {  # jenis: (isi, garis). Satu aksen emerald. Sisanya abu-abu agar tetap jelas saat dicetak hitam putih.
    "proc": ("#E6F2EC", EMERALD), "data": ("#FFFFFF", "#4A5653"), "infra": ("#F1F3F2", "#4A5653"), "ext": ("#FFFFFF", "#26312E"), "plain": ("#FFFFFF", "#4A5653"),
}
HEAD = 130  # Tinggi area judul.


@lru_cache(None)
def _font(size, bold):
    name = "LiberationSans-Bold" if bold else "LiberationSans-Regular"
    for path in (f"/usr/share/fonts/truetype/liberation/{name}.ttf", "C:/Windows/Fonts/" + ("arialbd.ttf" if bold else "arial.ttf")):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    raise OSError("Font Liberation Sans atau Arial tidak ditemukan.")


def text_width(text, size=12, bold=False):
    return _font(size, bold).getlength(text)


def wrap(text, width, size=12, bold=False):
    lines = []
    for part in text.split("\n"):
        line = ""
        for word in part.split():
            trial = f"{line} {word}".strip()
            if line and text_width(trial, size, bold) > width:
                lines.append(line)
                line = word
            else:
                line = trial
        lines.append(line)
    return lines


def snap(value, step=GRID):
    return int(round(value / step) * step)


class Diagram:
    def __init__(self, number, name, purpose, scope, sources, page=(1, 1), page_name=None, legend=(), cw=210, rh=100, left=40, top=150, offset=.5):
        self.number, self.name, self.purpose, self.scope, self.sources, self.page = number, name, purpose, scope, sources, page
        self.page_name, self.legend = page_name or name, legend
        self.cw, self.rh, self.left, self.top, self.offset = cw, rh, left, top, offset
        self.nodes, self.edges, self.frames, self.texts, self.tables, self.lines = {}, [], [], [], {}, []
        self.problems, self.crossings = [], 0
        self.raw, self.bounds, self.grids = [], [], {}

    # Elemen -----------------------------------------------------------------
    def n(self, key, col, row, text, kind="proc", shape=None, w=None, h=None, bold=False, span=False):
        fill, stroke = PALETTE[kind]
        w = w or {"dec": 170, "actor": 40, "usecase": 210, "merge": 40}.get(shape, 160)
        usable = w * {"dec": .58, "usecase": .74}.get(shape, 1) - 20
        if shape == "actor":
            h = 60
        if shape == "merge":
            h = 40
        lines = wrap(text, usable, 12, bold) if shape not in ("merge", "initial", "final") else [""]
        need = len(lines) * 15 + {"dec": 46, "usecase": 26, "store": 26, "end": 20}.get(shape, 20)
        h = h or max({"dec": 90, "usecase": 50, "store": 60, "end": 40}.get(shape, 50), need)
        w, h = snap(w, 20), snap(h + 9, 20)
        cx, cy = snap(self.left + self.cw * (col + self.offset)), snap(self.top + self.rh * (row + self.offset))
        x, y = int(cx - w / 2), int(cy - h / 2)
        for line in lines:
            if shape != "actor" and text_width(line, 12, bold) > usable + 2:
                self.problems.append(f"teks melebihi simbol: {line}")
        styles = {
            None: "rounded=0;", "dec": "rhombus;", "usecase": "ellipse;", "end": "ellipse;", "store": "shape=cylinder3;boundedLbl=1;backgroundOutline=1;size=8;",
            "flow_store": "shape=partialRectangle;right=0;", "round": "ellipse;", "note": "shape=note;size=12;align=left;spacingLeft=6;",
            "actor": "shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;labelPosition=center;align=center;",
            "initial": "ellipse;", "final": "shape=endState;", "component": "shape=module;jettyWidth=10;jettyHeight=6;spacingLeft=14;",
            "cube": "shape=cube;size=10;boundedLbl=1;align=left;spacingLeft=10;", "merge": "rhombus;", "entity": "", "process": "rounded=1;arcSize=12;absoluteArcSize=0;", "state": "rounded=1;arcSize=20;",
        }[shape]
        if shape in ("initial", "final"):
            w = h = 20
            x, y = cx - 10, cy - 10
            fill = INK
        style = f"{styles}whiteSpace=wrap;html=1;fillColor={fill};strokeColor={stroke};fontColor={INK};fontSize=12;{FONT}strokeWidth=1;" + ("fontStyle=1;" if bold else "")
        self.nodes[key] = {"x": x, "y": y, "w": w, "h": h, "text": "<br>".join(html.escape(line) for line in lines),
                           "style": style, "shape": shape, "label_h": len(lines) * 15 + 6 if shape == "actor" else 0,
                           "label_w": max(text_width(line) for line in lines) if shape == "actor" else 0, "span": span, "parts": []}
        return self

    def table(self, key, x, y, title, rows, kind="data", w=240):
        """Tabel ERD atau kelas UML. rows: teks, atau None sebagai garis pemisah."""
        height = 30 + sum(20 if row is not None else 10 for row in rows)
        for row in rows:
            if row and text_width(row, 11) > w - 14:
                self.problems.append(f"teks melebihi tabel {title}: {row}")
        self.nodes[key] = {"x": snap(x), "y": snap(y), "w": w, "h": height, "shape": "table", "label_h": 0, "label_w": 0}
        self.tables[key] = (title, rows, kind)
        return height

    def grid(self, key, x, y, title, widths, rows, height=20, header=False, center=()):
        """Tabel asli draw.io. Setiap sel bisa diedit langsung. rows: daftar tuple teks."""
        w, h = sum(widths), (30 if title else 0) + height * len(rows)
        for row in rows:
            for text, width in zip(row, widths):
                if text_width(text, 11) > width - 10:
                    self.problems.append(f"teks melebihi sel {title or key}: {text}")
        self.nodes[key] = {"x": snap(x), "y": snap(y), "w": w, "h": h, "shape": "table", "label_h": 0, "label_w": 0}
        self.grids[key] = (title, widths, rows, height, header, center)
        return h

    def _grid(self, cell, key, node):
        title, widths, rows, height, header, center = self.grids[key]
        top = 30 if title else 0
        matrix = "rowLines=1;columnLines=1;" if header else "rowLines=0;columnLines=0;"
        cell(html.escape(title or ""), f"shape=table;startSize={top};container=1;collapsible=0;childLayout=tableLayout;fixedRows=1;{matrix}fontStyle=1;align=center;resizeLast=1;html=1;fillColor={'#E6F2EC' if title else '#FFFFFF'};strokeColor={INK};fontColor={INK};fontSize=12;{FONT}",
             node["x"], node["y"], node["w"], node["h"], key=f"n-{key}")
        for index, row in enumerate(rows):
            head = header and index == 0
            fill = "#E6F2EC" if head else "none"
            line = cell("", f"shape=tableRow;horizontal=0;startSize=0;swimlaneHead=0;swimlaneBody=0;fillColor={fill};collapsible=0;dropTarget=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;top=0;left=0;right=0;bottom=0;strokeColor={INK};",
                        0, top + index * height, node["w"], height, f"n-{key}")
            x = 0
            for column, (text, width) in enumerate(zip(row, widths)):
                bold = head or (not header and row[0].startswith("PK") and column < 2)
                cell(html.escape(text), f"shape=partialRectangle;connectable=0;fillColor=none;top=0;left=0;bottom=0;right=0;align={'center' if column in center else 'left'};spacingLeft={0 if column in center else 5};overflow=hidden;whiteSpace=wrap;html=1;fontSize=11;fontColor={INK};{FONT}fontStyle={int(bold)};strokeColor={INK};",
                     x, 0, width, height, line)
                x += width

    def process(self, key, col, row, number, text, w=140, h=80):
        """Proses Gane-Sarson: nomor di pita atas, nama di bawahnya."""
        self.n(key, col, row, "", "proc", None, w=w, h=h - 9)
        node = self.nodes[key]
        node["text"], node["style"] = number, f"swimlane;rounded=1;arcSize=8;startSize=24;collapsible=0;html=1;fillColor=#E6F2EC;swimlaneFillColor=#FFFFFF;strokeColor={EMERALD};fontColor={INK};fontSize=12;fontStyle=1;{FONT}"
        lines = wrap(text, w - 16)
        node["parts"] = [("<br>".join(map(html.escape, lines)), 0, 24, node["w"], node["h"] - 24, f"text;html=1;align=center;verticalAlign=middle;fillColor=none;strokeColor=none;fontSize=12;fontColor={INK};{FONT}")]
        return self

    def store(self, key, col, row, number, text, w=200, h=50):
        """Penyimpanan data Gane-Sarson: terbuka di kanan dengan kotak kode di kiri."""
        self.n(key, col, row, "", "data", None, w=w, h=h - 9)
        node = self.nodes[key]
        node["style"] = f"shape=partialRectangle;right=0;html=1;fillColor=#FFFFFF;strokeColor={INK};"
        lines = wrap(text, w - 52)
        if len(lines) * 15 > node["h"] - 4:
            self.problems.append(f"teks melebihi penyimpanan {number}")
        node["parts"] = [(number, 0, 0, 36, node["h"], f"rounded=0;html=1;fillColor=#F1F3F2;strokeColor={INK};fontSize=12;fontStyle=1;fontColor={INK};{FONT}"),
                         ("<br>".join(map(html.escape, lines)), 40, 0, node["w"] - 44, node["h"], f"text;html=1;align=left;verticalAlign=middle;fillColor=none;strokeColor=none;fontSize=12;fontColor={INK};{FONT}")]
        return self

    def e(self, a, b, label="", dashed=False, end="block", start="none", color=LINE, end_fill=1, sides=None, straight=False, side=False):
        self.edges.append({"a": a, "b": b, "label": label, "dashed": dashed, "end": end, "start": start, "color": color, "fill": end_fill, "sides": sides, "straight": straight, "side": side})
        return self

    def chain(self, *keys):
        for a, b in zip(keys, keys[1:]):
            self.e(a, b)
        return self

    def frame(self, col, row, cols, rows, title, dashed=False, pad=0, cube=False, fill="none"):
        self.frames.append({"x": self.left + snap(col * self.cw) + pad, "y": self.top + snap(row * self.rh) + pad, "w": snap(cols * self.cw) - 2 * pad, "h": snap(rows * self.rh) - 2 * pad,
                            "title": title, "dashed": dashed, "cube": cube, "fill": fill})
        return self

    def lanes(self, titles, rows):
        """Swimlane tegak. Judul berada di atas baris 0."""
        for index, title in enumerate(titles):
            self.frames.append({"x": self.left + index * self.cw, "y": self.top - 40, "w": self.cw, "h": snap(rows * self.rh) + 50, "title": title, "dashed": False, "lane": True})
        return self

    def text(self, x, y, w, content, size=12, bold=False, color=INK, align="left"):
        h = len(wrap(content, w, size, bold)) * (size + 4)
        self.texts.append({"x": x, "y": y, "w": w, "h": h, "text": content, "size": size, "bold": bold, "color": color, "align": align})
        return h

    def line(self, x1, y1, x2, y2, label="", dashed=False, end="none", color=LINE, above=True):
        """Garis lurus untuk diagram urutan."""
        self.lines.append((x1, y1, x2, y2, label, dashed, end, color))

    # Rute konektor ----------------------------------------------------------
    def _ports(self, key, sides):
        node = self.nodes[key]
        x, y, w, h = node["x"], node["y"], node["w"], node["h"]
        fixed = node["shape"] in ("dec", "usecase", "end", "round", "actor", "initial", "final", "merge")
        offsets = lambda span: [0] if fixed else [o for k in range(0, int(span) // 20 + 1) for o in ({k * 10, -k * 10}) if abs(o) <= span / 2 - 15]
        result = []
        for side, (dx, dy) in {"n": (0, -1), "s": (0, 1), "w": (-1, 0), "e": (1, 0)}.items():
            if sides and side not in sides or node["shape"] == "actor" and side in "ns":
                continue
            for offset in offsets(w if dx == 0 else h):
                px = x + w / 2 + (offset if dx == 0 else dx * w / 2)
                py = y + h / 2 + (offset if dy == 0 else dy * h / 2)
                if px % GRID or py % GRID or offset % 20 and (w if dx == 0 else h) < 240:
                    continue
                cost = min(abs(offset) * .25, 6 if (w if dx == 0 else h) >= 240 else 99) + (600 if fixed else 70) * self.used.get((px, py), 0)
                result.append((int(px), int(py), dx, dy, cost))
        return result

    def route(self):
        self.used, busy, blocked = {}, {}, set()
        for node in self.nodes.values():
            for gx in range(node["x"] // GRID - 1, (node["x"] + node["w"]) // GRID + 2):
                for gy in range(node["y"] // GRID - 1, (node["y"] + node["h"] + node["label_h"]) // GRID + 2):
                    blocked.add((gx, gy))
        for item in self.frames:
            width = text_width(item["title"], 12, True) + 14
            for gx in range(item["x"] // GRID, int(item["x"] + width) // GRID + 1):
                for gy in range(item["y"] // GRID, item["y"] // GRID + 3):
                    blocked.add((gx, gy))
        rims = set()  # Garis bingkai: boleh dilintasi tegak lurus, tidak boleh diikuti.
        for item in self.frames:
            for gx in range(item["x"] // GRID, (item["x"] + item["w"]) // GRID + 1):
                rims |= {(gx, item["y"] // GRID, "h"), (gx, (item["y"] + item["h"]) // GRID, "h")}
            for gy in range(item["y"] // GRID, (item["y"] + item["h"]) // GRID + 1):
                rims |= {(item["x"] // GRID, gy, "v"), ((item["x"] + item["w"]) // GRID, gy, "v")}
        right, bottom = self._extent()
        limit = (right // GRID + 6, bottom // GRID + 6)

        def distance(edge):
            a, b = self.nodes[edge["a"]], self.nodes[edge["b"]]
            return abs(a["x"] + a["w"] / 2 - b["x"] - b["w"] / 2) + abs(a["y"] + a["h"] / 2 - b["y"] - b["h"] / 2)

        for edge in self.edges:
            if edge["straight"]:  # Asosiasi use case memakai garis lurus sesuai kebiasaan UML.
                a, b = self.nodes[edge["a"]], self.nodes[edge["b"]]
                if edge["side"]:  # Titik tetap di sisi kiri atau kanan agar garis tidak melewati elips lain.
                    forward = a["x"] < b["x"]
                    edge["path"] = [(a["x"] + a["w"] * forward, _center(a)[1]), (b["x"] + b["w"] * (not forward), _center(b)[1])]
                else:
                    edge["path"] = [_rim(a, b), _rim(b, a)]
        for edge in sorted((item for item in self.edges if not item["straight"]), key=distance):
            sides = edge["sides"] or (None, None)
            goals = {}
            for px, py, dx, dy, cost in self._ports(edge["b"], sides[1]):
                goals.setdefault((px // GRID + 2 * dx, py // GRID + 2 * dy, -dx, -dy), (cost, (px, py)))
            queue, best, parent, origin = [], {}, {}, {}
            for px, py, dx, dy, cost in self._ports(edge["a"], sides[0]):
                state = (px // GRID + 2 * dx, py // GRID + 2 * dy, dx, dy)
                if state[:2] not in blocked and cost < best.get(state, 1e9):
                    best[state], origin[state] = cost, (px, py)
                    heapq.heappush(queue, (cost, state))
            target = self.nodes[edge["b"]]
            tx, ty = (target["x"] + target["w"] / 2) / GRID, (target["y"] + target["h"] / 2) / GRID
            reach = (target["w"] + target["h"]) / GRID
            found, found_cost = None, 1e9
            while queue:
                estimate, state = heapq.heappop(queue)
                cost = best[state]
                if estimate >= found_cost:
                    break
                x, y, dx, dy = state
                if state in goals and cost + goals[state][0] < found_cost:
                    found, found_cost = state, cost + goals[state][0]
                for ndx, ndy in ((dx, dy), (dy, dx), (-dy, -dx)):
                    nx, ny = x + ndx, y + ndy
                    if (nx, ny) in blocked or not (1 <= nx <= limit[0] and HEAD // GRID <= ny <= limit[1]):
                        continue
                    way = "h" if ndx else "v"
                    step = 1 + (12 if (ndx, ndy) != (dx, dy) else 0)
                    here = busy.get((nx, ny))
                    if here:
                        step += 400 if way in here or (ndx, ndy) != (dx, dy) else 35
                    step += 3 * sum(way in busy.get((nx + sx, ny + sy), ()) for sx, sy in ((abs(ndy), abs(ndx)), (-abs(ndy), -abs(ndx))))
                    if (nx, ny, way) in rims:
                        step += 40
                    following, total = (nx, ny, ndx, ndy), cost + step
                    if total < best.get(following, 1e9):
                        best[following], parent[following] = total, state
                        heapq.heappush(queue, (total + max(0, abs(nx - tx) + abs(ny - ty) - reach), following))
            if found is None:
                self.problems.append(f"konektor tidak dapat dirutekan: {edge['a']} ke {edge['b']}")
                edge["path"] = [(0, 0), (0, 0)]
                continue
            states = [found]
            while states[-1] in parent:
                states.append(parent[states[-1]])
            states.reverse()
            first, last = origin[states[0]], goals[found][1]
            points = [first, *((s[0] * GRID, s[1] * GRID) for s in states), last]
            for a, b in zip(points, points[1:]):
                way = "h" if a[1] == b[1] else "v"
                for k in range(0, max(abs(a[0] - b[0]), abs(a[1] - b[1])) // GRID + 1):
                    cell = ((a[0] + (b[0] > a[0]) * k * GRID - (b[0] < a[0]) * k * GRID) // GRID, (a[1] + (b[1] > a[1]) * k * GRID - (b[1] < a[1]) * k * GRID) // GRID)
                    busy.setdefault(cell, set()).add(way)
            self.used[first] = self.used.get(first, 0) + 1
            self.used[last] = self.used.get(last, 0) + 1
            path = [points[0]]
            for before, here, after in zip(points, points[1:], points[2:]):
                if not (before[0] == here[0] == after[0] or before[1] == here[1] == after[1]):
                    path.append(here)
            edge["path"] = path + [points[-1]]
        self._labels()
        self._verify()

    def _labels(self):
        placed = []
        segments = [(a, b, edge) for edge in self.edges for a, b in zip(edge["path"], edge["path"][1:])]
        for edge in self.edges:
            if not edge["label"]:
                continue
            lines = edge["label"].split("\n")
            w, h = max(text_width(line, 11) for line in lines) + 8, len(lines) * 14 + 2
            total = sum(abs(a[0] - b[0]) + abs(a[1] - b[1]) for a, b in zip(edge["path"], edge["path"][1:]))
            options, walked = [], 0
            for a, b in zip(edge["path"], edge["path"][1:]):
                length = abs(a[0] - b[0]) + abs(a[1] - b[1])
                flat = a[1] == b[1]
                for step in range(1, 20):
                    part = step / 20
                    cx, cy = a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part
                    box = (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)
                    cost = abs(part - .5) * 20 + (40 if (length < w + 14 if flat else length < h + 14) else 0) - min(length, 200) / 20
                    cost += 4000 * sum(_overlap(box, _box(node, 1)) for node in self.nodes.values())
                    cost += 4000 * sum(_overlap(box, other) for other in placed)
                    cost += 4000 * sum(_overlap(box, (f["x"], f["y"], f["x"] + text_width(f["title"], 12, True) + 12, f["y"] + 26)) for f in self.frames)
                    cost += 60 * sum(_overlap(box, (min(p[0], q[0]), min(p[1], q[1]), max(p[0], q[0]) + 1, max(p[1], q[1]) + 1)) for p, q, other in segments if other is not edge)
                    cost += 25 * any(f["x"] < box[2] and box[0] < f["x"] + f["w"] and any(box[1] - 2 < edge_y < box[3] + 2 for edge_y in (f["y"], f["y"] + f["h"])) for f in self.frames)
                    options.append((cost, (walked + length * part) / total * 2 - 1, box))
                walked += length
            cost, position, box = min(options)
            if cost > 3000:
                self.problems.append(f"label tertutup: {edge['label']}")
            edge["label_at"] = position
            placed.append(box)

    def _verify(self):
        """Periksa ulang hasil akhir tanpa bergantung pada router."""
        keys = list(self.nodes)
        for i, a in enumerate(keys):
            for b in keys[i + 1:]:
                if _overlap(_box(self.nodes[a], 0), _box(self.nodes[b], 0)):
                    self.problems.append(f"simbol bertumpuk: {a} dan {b}")
        for key, node in self.nodes.items():
            for item in self.frames:
                inside = item["x"] <= node["x"] and item["y"] <= node["y"] and node["x"] + node["w"] <= item["x"] + item["w"] and node["y"] + node["h"] <= item["y"] + item["h"]
                if not inside and not node.get("span") and _overlap(_box(node, 0), (item["x"], item["y"], item["x"] + item["w"], item["y"] + item["h"])):
                    self.problems.append(f"{key} memotong bingkai {item['title']}")
        for item in self.frames:
            title = (item["x"], item["y"], item["x"] + text_width(item["title"], 12, True) + 12, item["y"] + (38 if item.get("cube") else 22))
            self.problems += [f"{key} menutup judul {item['title']}" for key, node in self.nodes.items() if _overlap(title, _box(node, 0))]
        for edge in self.edges:
            if edge["straight"]:
                (x1, y1), (x2, y2) = edge["path"]
                for step in range(4, 97):
                    x, y = x1 + (x2 - x1) * step / 100, y1 + (y2 - y1) * step / 100
                    for key, node in self.nodes.items():
                        if key not in (edge["a"], edge["b"]) and _inside(node, x, y):
                            self.problems.append(f"garis {edge['a']}-{edge['b']} menembus {key}")
                            break
        flat = [(p, q, edge) for edge in self.edges if not edge["straight"] for p, q in zip(edge["path"], edge["path"][1:])]
        for p, q, edge in flat:
            area = (min(p[0], q[0]), min(p[1], q[1]), max(p[0], q[0]) + .5, max(p[1], q[1]) + .5)
            for key, node in self.nodes.items():
                inner = (node["x"] + 2, node["y"] + 2, node["x"] + node["w"] - 2, node["y"] + node["h"] + node["label_h"] - 2)
                if _overlap(area, inner):
                    self.problems.append(f"konektor {edge['a']}-{edge['b']} menembus {key}")
        for edge in self.edges:
            for x, y in edge["path"][1:-1]:
                if any(other is not edge and min(p[0], q[0]) <= x <= max(p[0], q[0]) and min(p[1], q[1]) <= y <= max(p[1], q[1]) for p, q, other in flat):
                    self.problems.append(f"belokan {edge['a']}-{edge['b']} menyentuh konektor lain")
        for i, (p, q, first) in enumerate(flat):
            for r, s, second in flat[i + 1:]:
                if first is second:
                    continue
                if (p[1] == q[1]) == (r[1] == s[1]):
                    axis = 0 if p[1] == q[1] else 1
                    if p[1 - axis] == r[1 - axis] and min(max(p[axis], q[axis]), max(r[axis], s[axis])) - max(min(p[axis], q[axis]), min(r[axis], s[axis])) > 0:
                        self.problems.append(f"konektor berimpit: {first['a']}-{first['b']} dan {second['a']}-{second['b']}")
                else:
                    (h1, h2), (v1, v2) = ((p, q), (r, s)) if p[1] == q[1] else ((r, s), (p, q))
                    if min(h1[0], h2[0]) < v1[0] < max(h1[0], h2[0]) and min(v1[1], v2[1]) < h1[1] < max(v1[1], v2[1]):
                        self.crossings += 1

    def _extent(self):
        boxes = [(n["x"] + max(n["w"], n["w"] / 2 + n["label_w"] / 2), n["y"] + n["h"] + n["label_h"]) for n in self.nodes.values()]
        boxes += [(f["x"] + f["w"], f["y"] + f["h"]) for f in self.frames] + [(t["x"] + t["w"], t["y"] + t["h"]) for t in self.texts]
        boxes += [(max(l[0], l[2]), max(l[1], l[3])) for l in self.lines]
        boxes += self.bounds
        boxes += [point for edge in self.edges for point in edge.get("path", ())]
        return int(max(b[0] for b in boxes)), int(max(b[1] for b in boxes))

    # Keluaran XML -----------------------------------------------------------
    def model(self):
        right, bottom = self._extent()
        width = max(snap(right + 45), 900)
        legend_rows = self._legend_layout(width)
        height = snap(bottom + 40 + (34 + 30 * len(legend_rows) if legend_rows else 0) + 50)
        model = ET.Element("mxGraphModel", dx="0", dy="0", grid="1", gridSize="10", guides="1", tooltips="1", connect="1", arrows="1", fold="1", page="1",
                           pageScale="1", pageWidth=str(width), pageHeight=str(height), math="0", shadow="0", background="#FFFFFF")
        root = ET.SubElement(model, "root")
        ET.SubElement(root, "mxCell", id="0")
        ET.SubElement(root, "mxCell", id="1", parent="0")
        self.serial = 0

        def cell(value, style, x, y, w, h, parent="1", key=None):
            self.serial += 1
            item = ET.SubElement(root, "mxCell", id=key or f"c{self.serial}", value=value, style=style, vertex="1", parent=parent)
            geometry = ET.SubElement(item, "mxGeometry", x=str(x), y=str(y), width=str(w), height=str(h))
            geometry.set("as", "geometry")
            return item.get("id")

        def label(content, x, y, w, h, size=12, bold=False, color=INK, align="left"):
            cell(html.escape(content), f"text;html=1;strokeColor=none;fillColor=none;align={align};verticalAlign=top;whiteSpace=wrap;spacing=0;spacingTop=0;{FONT}fontSize={size};fontColor={color};fontStyle={int(bold)};", x, y, w, h)

        # Bingkai halaman menjaga ukuran ekspor sama dengan ukuran halaman.
        cell("", "rounded=0;fillColor=#FFFFFF;strokeColor=none;pointerEvents=0;", 0, 0, width, height)
        label(self.number, 40, 24, 200, 16, 12, True, EMERALD)
        label(self.page_name, 40, 42, width - 80, 26, 20, True)
        label(self.purpose, 40, 70, width - 80, 16, 12)
        label(f"Ruang lingkup: {self.scope}", 40, 88, width - 80, 16, 12, color=MUTED)
        for text in (self.purpose, f"Ruang lingkup: {self.scope}"):
            if text_width(text) > width - 84:
                self.problems.append(f"teks kepala terlalu panjang: {text[:40]}")
        rule = lambda y: cell("", f"line;strokeWidth=1;fillColor=none;strokeColor=#A9B3B0;pointerEvents=0;", 40, y - 5, width - 80, 10)
        rule(114)
        for item in self.frames:
            base = "shape=cube;size=10;boundedLbl=1;" if item.get("cube") else "rounded=0;"
            cell(html.escape(item["title"]), f"{base}whiteSpace=wrap;html=1;fillColor={item.get('fill', 'none')};strokeColor={INK if item.get('cube') else '#8A9592'};{'dashed=1;' if item['dashed'] else ''}align=left;verticalAlign=top;spacingLeft=6;spacingTop=2;fontStyle=1;fontSize=12;fontColor={MUTED};{FONT}pointerEvents=0;",
                 item["x"], item["y"], item["w"], item["h"])
        for key, node in self.nodes.items():
            if node["shape"] == "hidden":
                continue
            if key in self.grids:
                self._grid(cell, key, node)
            elif key in self.tables:
                title, rows, kind = self.tables[key]
                fill, stroke = PALETTE[kind]
                cell(html.escape(title), f"swimlane;fontStyle=1;childLayout=stackLayout;horizontal=1;startSize=30;horizontalStack=0;resizeParent=1;resizeLast=0;collapsible=0;marginBottom=0;rounded=0;whiteSpace=wrap;html=1;fillColor={fill};swimlaneFillColor=#FFFFFF;strokeColor={stroke};fontColor={INK};fontSize=12;{FONT}",
                     node["x"], node["y"], node["w"], node["h"], key=f"n-{key}")
                y = 30
                for row in rows:
                    if row is None:
                        cell("", f"line;strokeWidth=1;fillColor=none;strokeColor={stroke};align=left;verticalAlign=middle;", 0, y, node["w"], 10, f"n-{key}")
                        y += 10
                        continue
                    cell(html.escape(row), f"text;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;spacingLeft=6;spacingRight=4;whiteSpace=wrap;html=1;fontSize=11;fontColor={INK};{FONT}fontStyle={int(row.startswith('PK'))};", 0, y, node["w"], 20, f"n-{key}")
                    y += 20
            else:
                cell(node["text"], node["style"], node["x"], node["y"], node["w"], node["h"], key=f"n-{key}")
                for text, x, y, w, h, style in node.get("parts", ()):
                    cell(text, style, x, y, w, h, f"n-{key}")
        for edge in self.edges:
            self._edge(root, edge)
        for draw in self.raw:
            draw(root, cell)
        for x1, y1, x2, y2, content, dashed, end, color in self.lines:
            self.serial += 1
            item = ET.SubElement(root, "mxCell", id=f"c{self.serial}", value=html.escape(content), edge="1", parent="1",
                                 style=f"html=1;rounded=0;strokeColor={color};fontSize=11;fontColor={INK};{FONT}endArrow={end};endFill={int(end == 'block')};{'dashed=1;' if dashed else ''}verticalAlign=bottom;labelBackgroundColor=none;")
            geometry = ET.SubElement(item, "mxGeometry", relative="1")
            geometry.set("as", "geometry")
            for name, x, y in (("sourcePoint", x1, y1), ("targetPoint", x2, y2)):
                ET.SubElement(geometry, "mxPoint", x=str(x), y=str(y)).set("as", name)
        for item in self.texts:
            label(item["text"], item["x"], item["y"], item["w"], item["h"], item["size"], item["bold"], item["color"], item["align"])
        if legend_rows:
            y = height - 50 - 30 * len(legend_rows)
            label("Legenda", 40, y - 22, 120, 16, 12, True)
            for row in legend_rows:
                for x, kind, text in row:
                    self._legend_symbol(root, cell, kind, x, y)
                    label(text, x + (0 if kind == "note" else 48), y + 1, text_width(text, 11) + 12, 16, 11)
                y += 30
        rule(height - 40)
        tail = f"{self.number}, halaman {self.page[0]} dari {self.page[1]}"
        label(f"SAAS. {VERSION}. Sumber: {self.sources}", 40, height - 32, width - 300, 16, 11, color=MUTED)
        label(tail, width - 240, height - 32, 200, 16, 11, color=MUTED, align="right")
        if text_width(f"SAAS. {VERSION}. Sumber: {self.sources}", 11) > width - 300:
            self.problems.append("teks kaki terlalu panjang")
        self.size = (width, height)
        return model

    def _legend_layout(self, width):
        rows, x = [], 0
        for kind, text in self.legend:
            need = 48 + text_width(text, 11) + 34
            if not rows or x + need > width - 40:
                rows.append([])
                x = 40
            rows[-1].append((x, kind, text))
            x = snap(x + need)
        return rows

    def _legend_symbol(self, root, cell, kind, x, y):
        if kind.startswith("line"):  # line:gaya
            self.serial += 1
            item = ET.SubElement(root, "mxCell", id=f"c{self.serial}", edge="1", parent="1", style=f"html=1;rounded=0;strokeColor={LINE};endArrow=block;endFill=1;{kind[5:]}")
            geometry = ET.SubElement(item, "mxGeometry", relative="1")
            geometry.set("as", "geometry")
            for name, px in (("sourcePoint", x), ("targetPoint", x + 40)):
                ET.SubElement(geometry, "mxPoint", x=str(px), y=str(y + 10)).set("as", name)
            return
        if kind == "note":
            return
        kind, _, shape = kind.partition("/")
        fill, stroke = PALETTE[kind]
        style = {"": "rounded=0;", "dec": "rhombus;", "store": "shape=cylinder3;size=5;boundedLbl=1;", "usecase": "ellipse;", "end": "ellipse;", "process": "rounded=1;arcSize=12;", "flow_store": "shape=partialRectangle;right=0;", "cube": "shape=cube;size=5;",
                 "initial": "ellipse;", "final": "shape=endState;", "actor": "shape=umlActor;", "note": "shape=note;size=6;"}[shape]
        w = {"actor": 12, "initial": 14, "final": 14, "dec": 30}.get(shape, 36)
        fill = INK if shape in ("initial", "final") else fill
        cell("", f"{style}fillColor={fill};strokeColor={stroke};", x + (36 - w) / 2, y + (3 if w == 14 else 0), w, 14 if w == 14 else 20)

    def _edge(self, root, edge):
        a, b = self.nodes[edge["a"]], self.nodes[edge["b"]]
        (sx, sy), (tx, ty) = edge["path"][0], edge["path"][-1]
        share = lambda value, start, span: f"{(value - start) / span:.4f}".rstrip("0").rstrip(".")
        style = (f"{'' if edge['straight'] else 'edgeStyle=orthogonalEdgeStyle;'}rounded=0;orthogonalLoop=1;jettySize=auto;html=1;strokeColor={edge['color']};strokeWidth=1;fontSize=11;fontColor={INK};{FONT}labelBackgroundColor=#FFFFFF;"
                 f"startArrow={edge['start']};endArrow={edge['end']};endFill={edge['fill']};startFill={int(edge['start'] in ('block', 'diamondThin'))};{'dashed=1;' if edge['dashed'] else ''}"
                 + ("" if edge["straight"] and not edge["side"] else f"exitX={share(sx, a['x'], a['w'])};exitY={share(sy, a['y'], a['h'])};exitDx=0;exitDy=0;exitPerimeter=0;entryX={share(tx, b['x'], b['w'])};entryY={share(ty, b['y'], b['h'])};entryDx=0;entryDy=0;entryPerimeter=0;"))
        self.serial += 1
        key = f"e{self.serial}"
        item = ET.SubElement(root, "mxCell", id=key, style=style, edge="1", parent="1", source=f"n-{edge['a']}", target=f"n-{edge['b']}")
        geometry = ET.SubElement(item, "mxGeometry", relative="1")
        geometry.set("as", "geometry")
        if len(edge["path"]) > 2:
            array = ET.SubElement(geometry, "Array")
            array.set("as", "points")
            for x, y in edge["path"][1:-1]:
                ET.SubElement(array, "mxPoint", x=str(x), y=str(y))
        if edge["label"]:
            child = ET.SubElement(root, "mxCell", id=f"{key}-label", value=html.escape(edge["label"]).replace("\n", "<br>"), vertex="1", connectable="0", parent=key,
                                  style=f"edgeLabel;html=1;align=center;verticalAlign=middle;resizable=0;points=[];fontSize=11;fontColor={INK};{FONT}labelBackgroundColor=#FFFFFF;")
            place = ET.SubElement(child, "mxGeometry", x=f"{edge['label_at']:.4f}", relative="1")
            place.set("as", "geometry")
            ET.SubElement(place, "mxPoint").set("as", "offset")

    def xml(self):
        element = ET.Element("diagram", id=f"{self.number}-{self.page[0]}", name=self.page_name)
        element.append(self.model())
        return element


def _center(node):
    return node["x"] + node["w"] / 2, node["y"] + node["h"] / 2


def _rim(node, other):
    """Titik pada tepi simbol di arah pusat simbol lain, sama seperti perimeter bawaan draw.io."""
    (cx, cy), (ox, oy) = _center(node), _center(other)
    dx, dy = ox - cx, oy - cy
    if node["shape"] in ("usecase", "end"):
        k = 1 / math.hypot(dx / (node["w"] / 2), dy / (node["h"] / 2))
    else:
        k = min(node["w"] / 2 / abs(dx) if dx else 9, node["h"] / 2 / abs(dy) if dy else 9)
    return cx + dx * k, cy + dy * k


def _inside(node, x, y):
    if node["shape"] == "usecase":
        cx, cy = _center(node)
        return ((x - cx) / (node["w"] / 2 + 3)) ** 2 + ((y - cy) / (node["h"] / 2 + 3)) ** 2 < 1
    return _overlap((x, y, x + .1, y + .1), _box(node, 0))


def _box(node, pad):
    wide = max(0, node["label_w"] - node["w"]) / 2
    return node["x"] - pad - wide, node["y"] - pad, node["x"] + node["w"] + pad + wide, node["y"] + node["h"] + node["label_h"] + pad


def _overlap(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
