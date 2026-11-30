import csv
import uuid
import tkinter as tk

from pathlib import Path
from tkinter import messagebox

from afpm.predict import load_model

MODEL = load_model()
LABELS = list(MODEL["labels"])

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "validation"
DATA.mkdir(exist_ok=True)

FILE = DATA / "human_validation.csv"

FIELDS = [
    "sample_id",
    "prompt",
    "source",
    "annotator",
    "annotation_notes"
] + LABELS

BG = "#17131e"
PANEL = "#211a2e"
ACCENT = "#bd9aff"
TEXT = "#f5f5f0"

root = tk.Tk()
root.title("AUTOPSY - Human Annotation Studio")
root.geometry("820x850")
root.minsize(700, 750)
root.configure(bg=BG)

container = tk.Frame(root, bg=BG)
container.pack(fill="both", expand=True)

canvas = tk.Canvas(container, bg=BG, highlightthickness=0)
scrollbar = tk.Scrollbar(container, orient="vertical", command=canvas.yview)

scrollbar.pack(side="right", fill="y")
canvas.pack(side="left", fill="both", expand=True)
canvas.configure(yscrollcommand=scrollbar.set)

frame = tk.Frame(canvas, bg=BG, padx=28, pady=22)
window = canvas.create_window((0, 0), window=frame, anchor="nw")

frame.bind("<Configure>", lambda e: canvas.configure(scrollregion=canvas.bbox("all")))
canvas.bind("<Configure>", lambda e: canvas.itemconfigure(window, width=e.width))

root.bind_all("<MouseWheel>", lambda e: canvas.yview_scroll(int(-e.delta / 120), "units"))


def label(text):
    tk.Label(
        frame,
        text=text,
        bg=BG,
        fg=ACCENT,
        font=("Consolas", 10, "bold")
    ).pack(anchor="w", pady=(12, 5))


def entry():
    field = tk.Entry(
        frame,
        bg=PANEL,
        fg=TEXT,
        insertbackground=TEXT,
        relief="flat",
        font=("Segoe UI", 12)
    )

    field.pack(fill="x", ipady=8)
    return field


tk.Label(
    frame,
    text="AFPM / HUMAN EVIDENCE",
    bg=BG,
    fg=ACCENT,
    font=("Consolas", 12, "bold")
).pack(anchor="w")

tk.Label(
    frame,
    text="Beyond synthetic intelligence.",
    bg=BG,
    fg=TEXT,
    font=("Georgia", 25)
).pack(anchor="w", pady=10)

label("ANNOTATOR ID")

annotator = entry()

label("PROMPT SOURCE / COLLECTION REFERENCE")

source = entry()

label("ORIGINAL HUMAN-WRITTEN PROMPT")

prompt = tk.Text(
    frame,
    height=6,
    bg=PANEL,
    fg=TEXT,
    insertbackground=TEXT,
    font=("Segoe UI", 11),
    wrap="word",
    relief="flat"
)

prompt.pack(fill="x")

label("SELECT ALL APPLICABLE STRUCTURAL RISKS")

definitions = {
    "conflicting_instructions":
        "Requirements contradict each other.",
    "ambiguous_requirements":
        "Important instructions have multiple interpretations.",
    "missing_context":
        "Essential information is absent.",
    "unspecified_output_format":
        "A necessary output format is unspecified.",
    "redundant_instructions":
        "The same instruction is unnecessarily repeated.",
    "constraint_overload":
        "Constraints create substantial completion difficulty."
}

checks = {}

for item in LABELS:

    value = tk.IntVar(value=0)
    checks[item] = value

    row = tk.Frame(frame, bg=BG)
    row.pack(fill="x")

    tk.Checkbutton(
        row,
        text=item.replace("_", " ").title(),
        variable=value,
        bg=BG,
        fg=TEXT,
        activebackground=BG,
        activeforeground=ACCENT,
        selectcolor=PANEL,
        font=("Segoe UI", 11, "bold")
    ).pack(anchor="w")

    tk.Label(
        row,
        text=definitions.get(item, ""),
        bg=BG,
        fg="#a9a0b5",
        font=("Segoe UI", 9)
    ).pack(anchor="w", padx=25)

label("ANNOTATION NOTES")

notes = entry()

confirmed = tk.IntVar(value=0)

tk.Checkbutton(
    frame,
    text="Reviewed all six labels independently.",
    variable=confirmed,
    bg=BG,
    fg=TEXT,
    activebackground=BG,
    activeforeground=TEXT,
    selectcolor=PANEL
).pack(anchor="w", pady=8)

status = tk.StringVar()


def count():

    if not FILE.exists():
        return 0

    with FILE.open(
        encoding="utf-8-sig", newline=""
    ) as f:

        return sum(1 for _ in csv.DictReader(f))


def save():

    content = prompt.get("1.0", "end").strip()

    if not content or not annotator.get().strip():
        messagebox.showerror(
            "Missing information",
            "Provide the prompt and annotator ID."
        )
        return

    if not source.get().strip():
        messagebox.showerror(
            "Missing source",
            "Record the original prompt source."
        )
        return

    if not confirmed.get():
        messagebox.showerror(
            "Review required",
            "Confirm that you reviewed all six labels."
        )
        return

    if FILE.exists():

        with FILE.open(
            encoding="utf-8-sig", newline=""
        ) as f:

            for row in csv.DictReader(f):

                if row["prompt"].strip().casefold() == content.casefold():

                    messagebox.showerror(
                        "Duplicate",
                        "This prompt is already in this dataset."
                    )
                    return

    record = {
        "sample_id": str(uuid.uuid4()),
        "prompt": content,
        "source": source.get().strip(),
        "annotator": annotator.get().strip(),
        "annotation_notes": notes.get().strip()
    }

    for item in LABELS:
        record[item] = checks[item].get()

    exists = FILE.exists() and FILE.stat().st_size > 0

    with FILE.open(
        "a", encoding="utf-8", newline=""
    ) as f:

        writer = csv.DictWriter(
            f, fieldnames=FIELDS
        )

        if not exists:
            writer.writeheader()

        writer.writerow(record)

    prompt.delete("1.0", "end")
    notes.delete(0, "end")

    for value in checks.values():
        value.set(0)

    confirmed.set(0)

    status.set(
        f"ANNOTATION SAVED / {count()} SAMPLES"
    )


tk.Button(
    frame,
    text="SAVE HUMAN ANNOTATION",
    command=save,
    bg=ACCENT,
    fg=BG,
    activebackground="#d7c4ff",
    relief="flat",
    font=("Consolas", 11, "bold"),
    pady=12
).pack(fill="x", pady=10)

status.set(f"COLLECTED SAMPLES: {count()}")

tk.Label(
    frame,
    textvariable=status,
    bg=BG,
    fg=ACCENT,
    font=("Consolas", 10)
).pack(anchor="w")

root.bind("<Control-s>", lambda e: save())
root.mainloop()
