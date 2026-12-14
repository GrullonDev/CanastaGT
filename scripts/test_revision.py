import unittest
from revision import cents, review, valid_ean


def sample(**changes):
    return dict({
        "supermercado": "Paiz", "grupo_comparable": "uno", "fecha_observacion": "2026-01-01",
        "ean": "0036000291452", "precio_normal_gtq": "1.01", "precio_promocional_gtq": "",
        "marca": "Ficticia", "nombre_producto": "Muestra", "presentacion": "100 g",
        "base_precio": "paquete", "notas_revision": "", "condiciones_promocion": "",
    }, **changes)


class Revision(unittest.TestCase):
    def test_ean(self):
        self.assertTrue(valid_ean("0036000291452"))
        self.assertTrue(valid_ean("96385074"))
        for code in ["36000291452", "0036000291453", "3.60003E+10", "0000000000000", " 0036000291452"]:
            self.assertFalse(valid_ean(code))
        issues = review([sample(ean="3.60003E+10"), sample(ean="")])["revision_por_fila"]
        self.assertEqual(issues["ean_dañado_o_ambiguo"], [2])
        self.assertEqual(issues["sin_ean"], [3])

    def test_normal_and_promotional(self):
        self.assertEqual(cents("12,50"), 1250)
        self.assertEqual(cents("0.01"), 1)
        for value in ["", "0", "1.001", "1e2"]:
            self.assertIsNone(cents(value))
        summary = review([sample(), sample(), sample(precio_normal_gtq="1.02"),
                          sample(supermercado="La Torre", precio_normal_gtq="", precio_promocional_gtq="0.50")])
        self.assertEqual(summary["filas_promocionales"], [5])
        self.assertEqual(summary["revision_por_fila"]["duplicados"], [[2, 3]])
        self.assertEqual(summary["revision_por_fila"]["precio_discrepante"], [[2, 4]])
        self.assertEqual(summary["grupos_con_precio_normal_por_numero_exacto_de_tiendas"][2], 0)

    def test_coverage(self):
        stores = ["Paiz", "La Torre", "Walmart", "Maxi Despensa"]
        for n in (2, 3, 4):
            summary = review([sample(supermercado=s) for s in stores[:n]])
            self.assertEqual(summary["grupos_con_precio_normal_por_numero_exacto_de_tiendas"],
                             {k: int(k == n) for k in (2, 3, 4)})

    def test_package_and_brand_mismatches(self):
        for change in ({"presentacion": "500 g"}, {"marca": "Otra"}):
            with self.subTest(change=change):
                summary = review([sample(), sample(supermercado="La Torre", **change)])
                self.assertEqual(summary["grupos_con_variantes_discrepantes"], ["uno"])
                self.assertEqual(summary["grupos_con_precio_normal_por_numero_exacto_de_tiendas"][2], 0)

    def test_conflicting_eans_in_one_group(self):
        summary = review([sample(), sample(supermercado="La Torre", ean="96385074")])
        self.assertEqual(summary["grupos_con_ean_discrepantes"], ["uno"])
        self.assertEqual(summary["grupos_con_precio_normal_por_numero_exacto_de_tiendas"][2], 0)

    def test_shared_ean(self):
        summary = review([sample(grupo_comparable=g, supermercado=s)
                          for g in ("uno", "dos") for s in ("Paiz", "La Torre")])
        self.assertEqual(summary["observaciones"], 4)
        self.assertEqual(summary["grupos_con_ean_compartido"], [["dos", "uno"]])
        self.assertEqual(summary["grupos_con_precio_normal_por_numero_exacto_de_tiendas"][2], 0)

    def test_conflicting_prices_exclude_only_the_unresolved_observation(self):
        rows = [sample(), sample(precio_normal_gtq="2.00"), sample(supermercado="La Torre")]
        for order in (rows, rows[::-1]):
            summary = review(order)
            self.assertEqual(summary["observaciones"], 3)
            self.assertTrue(summary["revision_por_fila"]["precio_discrepante"])
            self.assertEqual(summary["grupos_con_precio_normal_por_numero_exacto_de_tiendas"][2], 0)
        summary = review(rows + [sample(supermercado="Walmart")])
        self.assertEqual(summary["grupos_con_precio_normal_por_numero_exacto_de_tiendas"], {2: 1, 3: 0, 4: 0})

    def test_price_pending_revalidation(self):
        for brand, name in (("Maggi", "Cubito"), ("Quaker", "Avena")):
            summary = review([sample(supermercado=s, marca=brand, nombre_producto=name)
                              for s in ("Paiz", "La Torre", "Walmart")])
            self.assertEqual(summary["grupos_con_precio_normal_por_numero_exacto_de_tiendas"][2], 1)

    def test_revalidation(self):
        summary = review([sample(marca="Maggi"), sample(supermercado="La Torre", marca="Quaker",
                          nombre_producto="Avena", presentacion="200 g", fecha_observacion="2026-02-30")])
        self.assertEqual(summary["revision_por_fila"]["revalidar_maggi_paiz"], [2])
        self.assertEqual(summary["revision_por_fila"]["revalidar_avena_quaker_la_torre"], [3])
        self.assertEqual(summary["revision_por_fila"]["fecha_invalida"], [3])
        self.assertEqual(summary["grupos_con_variantes_discrepantes"], ["uno"])
