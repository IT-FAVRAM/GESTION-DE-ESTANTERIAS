using Wms.Servidor.Fabrica;

namespace Wms.Servidor.Sql;

/// <summary>
/// Copia los huecos de fabrica.json a la tabla Ubicacion. Un hueco nuevo entra con su tipo inicial;
/// en uno existente solo se actualiza el dibujo (el tipo y la nota los cambia una persona).
/// Un hueco que sale del catálogo se desactiva solo si está vacío; con stock sigue visible y se avisa.
/// </summary>
public partial class InicioBaseDatos
{
    private const string Copiar = """
        INSERT INTO Ubicacion (Estanteria, Seccion, Codigo, Bloque, TituloBloque, Fila, Columna, Tipo, Activa)
        VALUES (@Estanteria, @Seccion, @Codigo, @Bloque, @TituloBloque, @Fila, @Columna, @Tipo, 1)
        ON CONFLICT (Estanteria, Codigo) DO UPDATE SET
            Seccion = excluded.Seccion, Bloque = excluded.Bloque, TituloBloque = excluded.TituloBloque,
            Fila = excluded.Fila, Columna = excluded.Columna, Activa = 1
        """;

    private const string FueraDelCatalogo = "Activa = 1 AND Estanteria || '|' || Codigo NOT IN @claves";

    private async Task CopiarCatalogo()
    {
        await bd.Ejecutar(Copiar, catalogo.Huecos.Select(h => new
        {
            h.Estanteria, Seccion = h.SeccionCodigo, h.Hueco.Codigo, h.Hueco.Bloque, h.Hueco.TituloBloque,
            h.Hueco.Fila, h.Hueco.Columna, Tipo = CatalogoFabrica.TipoInicial(h.Hueco),
        }));

        var claves = catalogo.Huecos.Select(h => h.Estanteria + "|" + h.Hueco.Codigo).ToList();
        var retirados = await bd.Ejecutar($"""
            UPDATE Ubicacion SET Activa = 0
            WHERE {FueraDelCatalogo} AND NOT EXISTS (SELECT 1 FROM Stock s WHERE s.UbicacionId = Ubicacion.Id)
            """, new { claves });
        var conStock = await bd.Lista<string>(
            $"SELECT Estanteria || ' ' || Codigo FROM Ubicacion WHERE {FueraDelCatalogo}", new { claves });

        if (conStock.Count > 0)
            registro.LogWarning("Huecos fuera del catálogo que siguen activos por tener stock: {Huecos}", string.Join(", ", conStock));
        registro.LogInformation("Base WMS lista: {Huecos} huecos del catálogo, {Retirados} desactivados.",
            claves.Count, retirados);
    }
}
