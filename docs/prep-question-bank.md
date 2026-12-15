# Test prep question bank: file format

The Prep tab practises from a question bank with solutions. The bank comes as a spreadsheet saved as **CSV**
(one question per row) or as a **JSON** file with the same fields. A ready-to-fill header row is in
[`prep-question-bank-template.csv`](prep-question-bank-template.csv); its two rows are made-up examples.

## Columns

Column names are not case sensitive, and their order doesn't matter. Only the four in bold are always needed.

| Column | What goes in it | Example |
|---|---|---|
| id | Your own id for the question. Leave empty and one is made from exam, year, paper, subject and qno. Must be unique. | `JEE-Main-2024-27Jan-S1-PHY-12` |
| exam | Where it comes from. Empty means `Original`. | `CBSE Class 12`, `JEE Main`, `NEET UG`, `CUET UG` |
| year | Year of the paper. | `2024` |
| paper | Paper code, shift or set. | `55/1/1`, `27 Jan Shift 1` |
| qno | Question number in that paper. | `12` |
| class | 11 or 12. | `12` |
| **subject** | Subject. Use one spelling throughout. | `Physics` |
| **chapter** | Chapter, as in the NCERT syllabus. Use one spelling throughout. | `Electrostatic Potential and Capacitance` |
| topic | Smaller topic inside the chapter. | `Capacitors in series` |
| type | `single` (one right option), `multi` (one or more right options), `numeric` (a number typed in) or `written` (board-style answer, marked by the student against the solution). Empty: worked out from the options and answer. | `single` |
| marks | Marks for a right answer. Empty means 1. | `4` |
| negative | Marks taken off for a wrong answer, as a positive number. Empty means 0. | `1` |
| **question** | The question text. Line breaks inside the cell are kept. | |
| option_a, option_b, option_c, option_d | The options, in order. Add option_e and more if needed. Leave empty for numeric and written questions. | |
| answer | `single`: the letter, e.g. `B` (also `(B)` or `2`). `multi`: letters, e.g. `A,C`. `numeric`: the value `2.5`, or a range `2.4-2.6`. `written`: leave empty. | `B` |
| **solution** | The worked solution or model answer. This is what the student sees after answering. | |
| difficulty | `easy`, `medium` or `hard`. | `medium` |
| exam_level | Which exam the question is like in difficulty: `Boards`, `CUET`, `JEE Main and NEET`, `JEE Main`, `NEET`, `CLAT and IPMAT` or `JEE Advanced`. Empty: worked out from difficulty and subject (easy is boards; medium is JEE Main, NEET or both; hard is JEE Advanced, or NEET for Biology; aptitude is CUET when easy, else CLAT and IPMAT). | `JEE Main` |
| image | Picture for the question: a web address starting `https://`. | |
| solution_image | Picture for the solution: a web address starting `https://`. | |
| source_url | Page of the official paper the question comes from. | |
| reviewed | `yes` once a teacher has checked the solution. | `yes` |

A few other names are also understood: `explanation` for solution, `correct_answer` for answer, `question_text` for
question, `negative_marks` for negative, `shift` or `set` for paper.

### JSON

Either a list of questions, or an object with a `questions` list. The same field names, with `options` allowed as a list:

```json
{
  "title": "CBSE Class 12 Physics",
  "chapters": { "Physics": ["Electric Charges and Fields", "Electrostatic Potential and Capacitance"] },
  "questions": [
    { "exam": "Original", "subject": "Physics", "chapter": "Electric Charges and Fields", "type": "single",
      "question": "...", "options": ["...", "...", "...", "..."], "answer": "B", "solution": "..." }
  ]
}
```

`chapters` (optional) gives the syllabus order of chapters per subject. Without it, chapters appear in the order
they first appear in the file.

### Formulas

Write formulas as plain text the student can read on a phone, e.g. `E = kq/r^2`, `x_1`, `sqrt(2)`, `10^-3`. Unicode
symbols are fine (`√`, `π`, `θ`, `Ω`, `≤`). Diagrams go in `image` or `solution_image` as https links. If the bank
uses LaTeX, say so: showing LaTeX properly needs a small addition to the app.

## Checking and loading a bank

- **On one phone, to try it out:** Profile > Admin panel > Question bank > Choose file. It checks every row and lists any
  problem with its spreadsheet row number. Packs loaded this way stay on that phone only.
- **In the app for students:** `node scripts/prep-import.mjs bank.csv --id cbse12-physics --title "CBSE Class 12 Physics"`
  (Node 23.6 or later). Add `--check` to only check it. A pack starts as `testers`, so it shows only on phones where
  the admin PIN was entered. Run it again with `--audience everyone` once the questions may go to all students.
  `--remove --id cbse12-physics` takes a pack out. The pack reaches students with the next app update.

## Before a bank goes to all students

Past exam papers are copyrighted by the board or agency that set them. Keep a note of where each pack's questions and
solutions come from and what permission covers them, and get that confirmed before switching a pack to `everyone`.
