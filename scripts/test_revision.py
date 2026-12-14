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
        summary = review([sample(supermercado=s, grupo_comparable=str(n)) for n in (2, 3, 4) for s in stores[:n]])
        self.assertEqual(summary["grupos_con_precio_normal_por_numero_exacto_de_tiendas"], {2: 1, 3: 1, 4: 1})
        self.assertEqual(summary["grupos_con_ean_compartido"], [["2", "3", "4"]])

    def test_revalidation(self):
        summary = review([sample(marca="Maggi"), sample(supermercado="La Torre", marca="Quaker",
                          nombre_producto="Avena", presentacion="200 g", fecha_observacion="2026-02-30")])
        self.assertEqual(summary["revision_por_fila"]["revalidar_maggi_paiz"], [2])
        self.assertEqual(summary["revision_por_fila"]["revalidar_avena_quaker_la_torre"], [3])
        self.assertEqual(summary["revision_por_fila"]["fecha_invalida"], [3])
        self.assertEqual(summary["grupos_con_variantes_discrepantes"], ["uno"])
