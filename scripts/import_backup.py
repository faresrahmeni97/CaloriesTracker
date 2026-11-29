"""Convertit le backup SQL Server (Suivi_Calorique) en script Postgres pour app.daily_entries / app.weight_logs.

Usage : python -I import_backup.py <backup.sql> [sortie.sql]
Avec API_URL et API_TOKEN en variables d'environnement, importe via l'API (sortie.sql facultatif).
"""
import json
import os
import re
import sys
import urllib.request
from datetime import date

src = sys.argv[1]
dst = sys.argv[2] if len(sys.argv) > 2 else None
text = open(src, encoding="utf-8-sig", errors="replace").read()

TOKEN = re.compile(r"CAST\(N?'([^']*)' AS [A-Za-z]+(?:\(\d+, ?\d+\))?\)|CAST\((-?[\d.]+) AS [A-Za-z]+\(\d+, ?\d+\)\)|N'((?:[^']|'')*)'|(NULL)|(-?\d+)")


def parse_values(s):
    out = []
    for m in TOKEN.finditer(s):
        if m.group(1) is not None:
            out.append(m.group(1))
        elif m.group(2) is not None:
            out.append(m.group(2))
        elif m.group(3) is not None:
            out.append(m.group(3).replace("''", "'"))
        elif m.group(4):
            out.append(None)
        else:
            out.append(m.group(5))
    return out


def num(v):
    return None if v is None else v.replace(",", ".")


def q(s):
    return "'" + s.replace("'", "''") + "'"


today = date.today()
entries, weights = [], []
for stmt in re.split(r"\r?\nGO\r?\n", text):
    if not stmt.lstrip().startswith("INSERT [dbo].[Suivi_Calorique]"):
        continue
    vals = parse_values(stmt.split(" VALUES (", 1)[1])
    # Id, Date, Calories, Objectif, Proteines, Glucides, Lipides, Poids, TypeJour, Commentaire, CreatedAt
    _id, d, cal, _obj, prot, carb, fat, poids, _type, comment, _created = vals
    if date.fromisoformat(d) >= today:
        continue
    burned = re.search(r"(\d+)\s*kcal actives", comment or "", re.I)
    fiber = re.search(r"fibres?[^0-9~]{0,20}~?\s*(\d+(?:[.,]\d+)?)", comment or "", re.I)
    entries.append((
        d, int(cal), int(burned.group(1)) if burned else 0,
        num(prot) or "0", num(carb) or "0", num(fat) or "0",
        num(fiber.group(1)) if fiber else "0", comment,
    ))
    if poids is not None:
        weights.append((d, poids))

if dst:
    lines = [
        "-- Généré par scripts/import_backup.py : import de l'historique Suivi_Calorique",
        "-- Idempotent (ON CONFLICT DO NOTHING sur user_id + date). Exige un seul utilisateur dans app.users.",
        "DO $$",
        "DECLARE uid uuid;",
        "BEGIN",
        "  IF (SELECT count(*) FROM app.users) <> 1 THEN",
        "    RAISE EXCEPTION 'Attendu exactement 1 utilisateur dans app.users, trouvé %', (SELECT count(*) FROM app.users);",
        "  END IF;",
        "  SELECT id INTO uid FROM app.users;",
        "  INSERT INTO app.daily_entries (id, user_id, date, calories_eaten, calories_burned, protein_g, carbs_g, fat_g, fiber_g, description, created_at) VALUES",
    ]
    rows = [
        f"    (gen_random_uuid(), uid, '{d}', {c}, {b}, {p}, {g}, {f}, {fi}, {q(desc) if desc else 'NULL'}, now())"
        for d, c, b, p, g, f, fi, desc in entries
    ]
    lines.append(",\n".join(rows))
    lines.append("  ON CONFLICT (user_id, date) DO NOTHING;")
    if weights:
        lines.append("  INSERT INTO app.weight_logs (id, user_id, date, weight_kg, created_at) VALUES")
        lines.append(",\n".join(f"    (gen_random_uuid(), uid, '{d}', {w}, now())" for d, w in weights))
        lines.append("  ON CONFLICT (user_id, date) DO NOTHING;")
    lines += ["END $$;", ""]
    open(dst, "w", encoding="utf-8").write("\n".join(lines))
api, token = os.environ.get("API_URL"), os.environ.get("API_TOKEN")
if api and token:
    def put(path, body):
        req = urllib.request.Request(
            f"{api}{path}", data=json.dumps(body).encode(), method="PUT",
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
        with urllib.request.urlopen(req) as r:
            return r.status

    for d, c, b, p, g, f, fi, desc in entries:
        put(f"/api/entries/{d}", {"caloriesEaten": c, "caloriesBurned": b, "proteinG": float(p), "carbsG": float(g),
                                   "fatG": float(f), "fiberG": float(fi), "description": desc})
    for d, w in weights:
        put(f"/api/weights/{d}", {"weightKg": float(w)})
    print("Import API terminé")

print(f"{len(entries)} jours, {len(weights)} pesées, {sum(1 for e in entries if e[2])} avec kcal actives, {sum(1 for e in entries if e[6] != '0')} avec fibres")
