# MOM Learn

A training site for reading *Plasmodium falciparum* blood-stage morphology and
drug-exposure patterns. Learners open the page and start answering — no login,
no uploads, no backend.

**The YOLO label files are the answer key.** Every box in `labels/*.txt` is one
expert-annotated cell, and its class id is the correct answer for that cell. The
same annotations you already use to train a detector become the exam, so there is
no second source of truth to maintain.

Educational use only. Not for clinical diagnosis.

> This is the **static build**: plain HTML, CSS and JavaScript. If you want to
> host it on shinyapps.io instead, use the `mom-learn-shiny/` folder, which has
> its own README.

---

## Running it

Double-click `index.html`. That is all — the page loads `data.js` with a script
tag, so there is no `fetch`, no CORS problem and no web server needed.

A server also works, and is closer to how it will be served in production:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

### Publishing to GitHub Pages

Commit the whole folder — including `images/`, `labels/` and `data.js` — and turn
on Pages in the repository settings, deploying from the branch root. Everything
runs client-side, so nothing else is needed. It is free, never sleeps, and has no
usage cap.

---

## The five classes

Ids come from `detect.yaml` and must match the ids in your label files.

| id | code | class | what gives it away |
|----|------|-------|--------------------|
| 0 | ATS | Artesunate-exposed | condensed, pyknotic parasite; chromatin balled up, pigment disrupted |
| 1 | QN | Quinine-exposed | vacuolised cytoplasm, pigment clumped together |
| 2 | Ring | Ring stage | thin ring of cytoplasm, one or two chromatin dots, no pigment |
| 3 | Schiz | Schizont | several merozoites in one red cell, usually a dark pigment mass |
| 4 | Troph | Trophozoite | bulkier than a ring, irregular outline, pigment appearing |

The wording learners see is the `classes` array at the top of `app.js` — the only
place it appears.

---

## The two quiz modes

### Normal — name the boxed cell

Ten questions a round. Each shows a crop of a field with a **red box** around one
annotated cell. Pick its class; submitting reveals the annotation and the
morphological reason. *Show whole field* puts the cell back in context.

The red box is there from the start, not after answering: a field holds dozens of
red cells, so the question has to say which one it means.

### Advanced — find the parasites yourself

Five slides a round, shown whole, with no boxes. You have to *find* the parasites:
box each one and name it. The marks are then matched against the annotation.

| verdict | meaning |
|---------|---------|
| correct | the box overlaps an annotated cell **and** the class is right |
| wrong class | you spotted the parasite but read it wrongly |
| missed | an annotated cell you never marked |
| false positive | a mark pointing at nothing annotated |

Matching is deliberately loose. A mark is credited with a cell if the IoU is at
least `IOU_HIT` (0.25), **or** if it merely contains the cell's centre without
being more than `MAX_SLOP` (8×) its area. What is tested is "did you spot it and
read it right", not box-drawing precision; the area cap only stops one giant box
claiming the whole field. False positives count against you, so carpet-bombing the
slide with boxes does not score well.

Afterwards the **answer key** shows every annotated cell on that slide: a crop of
it, its real class, what you called it, and why — including the ones you never saw,
which is the part worth learning from.

Both modes pick a **class first, then a cell**. Sampling boxes uniformly would let
a common class drown out a rare one.

### Touch on mobile

A finger on the slide is ambiguous: scroll the page, or draw a box? Advanced mode
asks outright, with a **Scroll / Draw** switch above the slide.

- **Scroll** (default) — the canvas is inert; your finger moves the page.
- **Draw** — the canvas takes the touch: drag to box a parasite, pinch to zoom.
  The slide is outlined while armed, so the mode is never a surprise.

It returns to Scroll on every new slide and as soon as a slide is checked.

---

## Using your own slides

The bundled `sample_*.jpg` are drawn, not photographed (see below). Replacing them
is the point.

### 1. Where the files go

Image and label must share a base name. Everything else is free.

```
images/ATS_570.jpg      the field
labels/ATS_570.txt      its boxes
```

Delete `images/sample_*` and `labels/sample_*` when you drop yours in.

### 2. The label format

Standard **YOLO** text, one line per annotated cell:

```
class_id  x_center  y_center  width  height
```

The four numbers are **fractions of the image size**, 0–1 — not pixels. A real line
from `labels/sample_01.txt`:

```
2 0.549701 0.427256 0.066422 0.106275
```

reads: class `2` (Ring), centred 54.97 % across and 42.73 % down the image, 6.64 %
of the image wide and 10.63 % tall. On a 1600 × 1000 field that is a box of about
106 × 106 px centred at (880, 427).

To convert to pixel corners:

```
x1 = (x_center - width  / 2) * image_width
y1 = (y_center - height / 2) * image_height
x2 = (x_center + width  / 2) * image_width
y2 = (y_center + height / 2) * image_height
```

Rules that actually bite:

- **One line per infected cell — label all of them.** A cell you leave out becomes a
  "missed" in Advanced mode, so a learner who correctly spots it is told they are
  wrong. A half-labelled field is worse than no field.
- **Box the whole infected red cell**, not just the parasite inside it, and be
  consistent: the crops learners see in Normal mode are cut from these boxes.
- **Class ids must match `detect.yaml`** (0 ATS, 1 QN, 2 Ring, 3 Schiz, 4 Troph). A
  wrong id quietly teaches the wrong answer — nothing will complain.
- An empty label file means "no parasites here". `make_data.py` skips the image and
  says so.

### 3. Tools for labelling

Anything that exports YOLO format works.

- **[LabelImg](https://github.com/HumanSignal/labelImg)** — desktop, offline, the
  least friction. Switch the format to YOLO in the sidebar, open `images/`, set the
  save directory to `labels/`, and it writes exactly the files this app expects.
- **[Label Studio](https://labelstud.io/)** — heavier, worth it when several people
  label together and the work needs reviewing.
- **[CVAT](https://www.cvat.ai/)** — the same, for larger teams.
- **An existing YOLO model** — if you already have one, run it over the fields and
  *correct* its output instead of labelling from scratch. Far faster, but the
  corrections matter: whatever survives becomes the answer key learners are graded
  against. Never ship raw model output as truth.

Whatever tool you use, make sure its class list is in the **same order as the ids in
`detect.yaml`** (ATS, QN, Ring, Schiz, Troph). Most tools map the position in the
list to the id it writes, so a reordered list silently produces wrong ids — and a
wrong id does not error, it just teaches the wrong answer.

### 4. Rebuild the data file

```bash
pip install pillow      # once
python make_data.py
```

`make_data.py` pairs each image with its label, converts the boxes to pixels and
writes `data.js`. Class names are read from `detect.yaml` — nothing is hard-coded, so
a class id cannot quietly drift out of sync. It reports how many cells you have per class and warns about images whose label
file is missing or empty.

**Rerun it every time you add or remove an image.** It is the only build step —
`data.js` is what the browser reads, so an image that is not in it does not exist as
far as the quiz is concerned. (Symptom of forgetting: you add slides and the quiz
keeps showing the old ones.)

### 5. How many, and how big

30–100 fields is a good first release, with at least ~10 cells per class. Below that
a round starts repeating the same cells, and `make_data.py` will warn you.

Shrink large fields before committing — the whole repository is served to every
visitor:

```bash
mogrify -resize 1920x1920\> -quality 82 images/*.jpg
```

Resizing is safe: the labels are fractions of the image, so they survive it
untouched. **Cropping is not** — it invalidates every box in the file.

---

## The sample slides are drawn, not photographed

`images/sample_*.jpg` are **synthetic**, generated by `make_sample_slides.py`: six
fields, 24 annotated cells, all five classes. Real patient slides carry consent and
copyright obligations that a public repository cannot honour, so the demo that ships
with the code is drawn. It exercises every part of the app and is obviously not
clinical material.

```bash
python make_sample_slides.py    # writes images/ + labels/
python make_data.py             # writes data.js
```

> If real slides were ever committed to this repository, deleting the files is not
> enough — they remain in the git history. Rewrite it (`git filter-repo`) or start a
> fresh repository.

Note also that `data.js` contains the answers in plain text, and on a static host
`labels/` is downloadable too. That is unavoidable when everything runs in the
browser, and fine for training — but do not use this for assessment that counts.

---

## Tuning

Everything worth changing sits at the top of its section in `app.js`:

| what | where |
|------|-------|
| class names, hints, explanations | `classes` |
| questions per round | `totalQuestions` (normal), `ADV_ROUND` (advanced) |
| red box colour and thickness | `BOX_COLOR`, `BOX_WIDTH` |
| how much field is shown around a cell | `CROP_PAD`, `MIN_CROP` |
| how forgiving the advanced matching is | `IOU_HIT`, `MAX_SLOP` |

Progress is stored in `localStorage`, per browser. There are no accounts.

## Files

```
index.html            markup for all four tabs
app.js                everything: quiz logic, canvas drawing, scoring
styles.css            one dark theme
data.js               generated — the answer key the browser reads
images/               the slides
labels/               their YOLO boxes
make_data.py          images/ + labels/  ->  data.js
make_sample_slides.py generates the synthetic demo slides
detect.yaml           class ids — the single source of truth
```

## Licence

MIT — see `LICENSE`.
