from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 900
img = Image.new("RGB", (W, H), "white")
draw = ImageDraw.Draw(img)

try:
    title_font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 44)
    head_font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 26)
    cell_font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 24)
except OSError:
    title_font = head_font = cell_font = ImageFont.load_default()

draw.text((W // 2, 40), "Emploi du temps - Licence 2 - Semestre 3", font=title_font, fill="black", anchor="mm")

rows = [
    ["Horaire", "Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi"],
    ["08:00 - 09:30", "Algorithmique avancee", "", "Bases de donnees", "Reseaux", ""],
    ["09:45 - 11:15", "", "Genie logiciel", "Bases de donnees", "", "Systemes d'exploitation"],
    ["11:30 - 13:00", "Mathematiques discretes", "Genie logiciel", "", "Anglais technique", ""],
]

x0, y0 = 40, 120
col_w = [220, 188, 188, 188, 188, 188]
row_h = 180

x = x0
for i, head in enumerate(rows[0]):
    draw.rectangle([x, y0, x + col_w[i], y0 + 60], outline="black", width=2)
    draw.text((x + col_w[i] // 2, y0 + 30), head, font=head_font, fill="black", anchor="mm")
    x += col_w[i]

for r, row in enumerate(rows[1:], start=1):
    y = y0 + 60 + (r - 1) * row_h
    x = x0
    for c, cell in enumerate(row):
        draw.rectangle([x, y, x + col_w[c], y + row_h], outline="black", width=2)
        if cell:
            words = cell.split()
            lines = []
            current = ""
            for word in words:
                test = (current + " " + word).strip()
                if draw.textlength(test, font=cell_font) > col_w[c] - 16 and current:
                    lines.append(current)
                    current = word
                else:
                    current = test
            if current:
                lines.append(current)
            start_y = y + row_h // 2 - (len(lines) - 1) * 15
            for li, line in enumerate(lines):
                draw.text((x + col_w[c] // 2, start_y + li * 30), line, font=cell_font, fill="black", anchor="mm")
        x += col_w[c]

img.save("/tmp/timetable-selftest.png")
print("image creee")
