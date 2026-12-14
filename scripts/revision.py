import csv
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import date

STORES = {"La Torre", "Paiz", "Walmart", "Maxi Despensa"}


def cents(value):
    match = re.fullmatch(r"([0-9]+)(?:[.,]([0-9]{1,2}))?", value)
    if not match:
        return None
    amount = int(match[1]) * 100 + int((match[2] or "").ljust(2, "0"))
    return amount if amount > 0 else None


def valid_ean(code):
    if not re.fullmatch(r"[0-9]{8}|[0-9]{13}", code) or len(set(code)) == 1:
        return False
    return sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(reversed(code))) % 10 == 0


def review(rows):
    issues = defaultdict(list)
    dates = Counter()
    prices = defaultdict(set)
    eligible_observations = set()
    variants = defaultdict(set)
    codes = defaultdict(set)
    by_store = {}
    seen = {}
    promos = []
    count = 0
    for line, row in enumerate(rows, 2):
        count += 1
        store = row["supermercado"].strip()
        group = row["grupo_comparable"].strip()
        day = row["fecha_observacion"]
        code = row["ean"]
        normal = cents(row["precio_normal_gtq"])
        promo = row["precio_promocional_gtq"]
        name = (row["marca"] + " " + row["nombre_producto"] + " " + group).casefold()
        key = tuple(row.values())
        if key in seen:
            issues["duplicados"].append([seen[key], line])
            continue
        seen[key] = line
        eligible = normal is not None
        try:
            if date.fromisoformat(day).isoformat() != day:
                raise ValueError
            dates[day] += 1
        except ValueError:
            issues["fecha_invalida"].append(line)
            eligible = False
        if not code:
            issues["sin_ean"].append(line)
        elif not valid_ean(code):
            issues["ean_dañado_o_ambiguo"].append(line)
            eligible = False
        elif group:
            codes[code].add(group)
        if normal is None:
            issues["sin_precio_normal_valido"].append(line)
        if promo:
            promos.append(line)
            if cents(promo) is None or not row["condiciones_promocion"].strip():
                issues["revisar_promocion"].append(line)
        if store == "Paiz" and "maggi" in name:
            issues["revalidar_maggi_paiz"].append(line)
            eligible = False
        if store == "La Torre" and "quaker" in name and "avena" in name:
            issues["revalidar_avena_quaker_la_torre"].append(line)
            eligible = False
        if "discrep" in row["notas_revision"].casefold():
            issues["discrepancia_anotada"].append(line)
        if store not in STORES:
            issues["tienda_desconocida"].append(line)
            continue
        if not group:
            issues["sin_grupo"].append(line)
            continue
        variants[group].add(tuple(row[k].strip().casefold() for k in ("marca", "presentacion", "base_precio")))
        observation = (group, store, day)
        if observation in by_store:
            previous, price = by_store[observation]
            issues["precio_discrepante" if price != normal else "observacion_repetida"].append([previous, line])
        else:
            by_store[observation] = (line, normal)
        if normal is not None:
            prices[observation].add(normal)
        if eligible:
            eligible_observations.add(observation)

    group_codes = defaultdict(set)
    for code, labels in codes.items():
        for label in labels:
            group_codes[label].add(code)
    mismatched = sorted(g for g, v in variants.items() if len(v) > 1)
    conflicting_codes = sorted(g for g, v in group_codes.items() if len(v) > 1)
    shared = [sorted(v) for v in codes.values() if len(v) > 1]
    unresolved = set(mismatched + conflicting_codes).union(*shared)
    groups = defaultdict(set)
    for group, store, day in eligible_observations:
        if group not in unresolved and len(prices[group, store, day]) == 1:
            groups[group].add(store)
    return {
        "observaciones": count, "fechas": dates, "grupos_marcados": len(variants),
        "grupos_con_precio_normal_por_numero_exacto_de_tiendas": {
            n: sum(len(s) == n for s in groups.values()) for n in (2, 3, 4)
        },
        "filas_promocionales": promos, "revision_por_fila": issues,
        "grupos_con_variantes_discrepantes": mismatched,
        "grupos_con_ean_discrepantes": conflicting_codes,
        "grupos_con_ean_compartido": shared,
        "publicados": 0,
    }


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8-sig", newline="") as source:
        print(json.dumps(review(csv.DictReader(source, strict=True)), ensure_ascii=False))
